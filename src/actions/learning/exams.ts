/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/actions/administration/accounts";
import { toActionError } from "@/lib/errors";
import {
  EXAM_KINDS,
  examStateSchema,
  shuffle,
  suggestDuration,
  VIOLATION_KINDS,
  type ExamState,
} from "@/lib/exams/exams";
import { requireLecturerOfClass, requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import { EXAM_QUESTION_MESSAGE, generateExamQuestions } from "@/server/ai/exam-questions";
import { autoGradeExam } from "@/server/exams/auto-grade";
import { recordDeletedAgentQuestion } from "@/server/exams/self-agent";

const lecturerBase = (classId: string) => `/app/lecturer/classes/${classId}/exams`;
const studentBase = (classId: string) => `/app/student/classes/${classId}/exams`;

function fail(error: unknown): FormState {
  const result = toActionError(error);
  return result.ok ? {} : { error: result.error };
}

function refresh(classId: string, examId?: string) {
  revalidatePath(lecturerBase(classId));
  revalidatePath(studentBase(classId));
  if (examId) {
    revalidatePath(`${lecturerBase(classId)}/${examId}`);
    revalidatePath(`${studentBase(classId)}/${examId}`);
  }
}

const isoDate = z.string().refine((v) => !Number.isNaN(Date.parse(v)), "Tanggal dan jam tidak valid.");

const settingsSchema = z
  .object({
    title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(200),
    kind: z.enum(EXAM_KINDS, { message: "Pilih tugas atau ujian." }),
    instructions: z.string().trim().max(4000),
    opensAt: isoDate,
    closesAt: isoDate,
    durationMinutes: z.coerce.number().int().min(1, "Durasi minimal 1 menit.").max(600),
    penaltyMinutes: z.coerce.number().int().min(0).max(60),
  })
  .refine((v) => Date.parse(v.closesAt) > Date.parse(v.opensAt), {
    message: "Sesi harus ditutup setelah dibuka.",
    path: ["closesAt"],
  });

function readSettings(formData: FormData) {
  return settingsSchema.safeParse({
    title: formData.get("title"),
    kind: formData.get("kind"),
    instructions: formData.get("instructions") ?? "",
    opensAt: formData.get("opensAt"),
    closesAt: formData.get("closesAt"),
    durationMinutes: formData.get("durationMinutes"),
    penaltyMinutes: formData.get("penaltyMinutes") ?? 2,
  });
}

export async function createExamAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const classId = z.string().uuid().parse(formData.get("classId"));
    const lecturer = await requireLecturerOfClass(classId);
    const parsed = readSettings(formData);
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

    const supabase = await createClient();
    const { data, error } = await supabase
      .from("exams")
      .insert({
        class_id: classId,
        title: parsed.data.title,
        kind: parsed.data.kind,
        instructions: parsed.data.instructions,
        opens_at: new Date(parsed.data.opensAt).toISOString(),
        closes_at: new Date(parsed.data.closesAt).toISOString(),
        duration_minutes: parsed.data.durationMinutes,
        penalty_minutes: parsed.data.penaltyMinutes,
        created_by: lecturer.id,
      })
      .select("id")
      .single();
    if (error) return fail(error);

    const target = `${lecturerBase(classId)}/${data.id}`;
    if (formData.get("resourceId")) {
      const gen = readGeneration(formData);
      if (!gen.success) {
        refresh(classId);
        return { ok: true, message: "Sesi dibuat, tetapi jumlah soal tidak valid. Buat soal dari halaman sesi.", redirectTo: target };
      }
      const r = await generateInto(supabase, { id: data.id, class_id: classId }, gen.data);
      refresh(classId, data.id);
      return {
        ok: true,
        message: r.ok ? `Sesi dibuat dengan ${r.count} soal dari "${r.title}" (${r.engine === "mandiri" ? "agen mandiri" : "Gemini"}). ${r.note}`.trim() : `Sesi dibuat, tetapi soal gagal dibuat: ${r.error}`,
        redirectTo: target,
      };
    }

    refresh(classId);
    return { ok: true, message: "Sesi dibuat sebagai draf.", redirectTo: target };
  } catch (error) {
    return fail(error);
  }
}

async function loadOwnedExam(formData: FormData) {
  const examId = z.string().uuid().parse(formData.get("examId"));
  const supabase = await createClient();
  const { data: exam } = await supabase.from("exams").select("id, class_id, status").eq("id", examId).maybeSingle();
  if (!exam) throw new Error("Sesi tidak ditemukan.");
  const lecturer = await requireLecturerOfClass(exam.class_id);
  return { exam, lecturer, supabase };
}

export async function updateExamSettingsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { exam, supabase } = await loadOwnedExam(formData);
    const parsed = readSettings(formData);
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
    const { error } = await supabase
      .from("exams")
      .update({
        title: parsed.data.title,
        kind: parsed.data.kind,
        instructions: parsed.data.instructions,
        opens_at: new Date(parsed.data.opensAt).toISOString(),
        closes_at: new Date(parsed.data.closesAt).toISOString(),
        duration_minutes: parsed.data.durationMinutes,
        penalty_minutes: parsed.data.penaltyMinutes,
        updated_at: new Date().toISOString(),
      })
      .eq("id", exam.id);
    if (error) return fail(error);
    refresh(exam.class_id, exam.id);
    return { ok: true, message: "Pengaturan sesi disimpan." };
  } catch (error) {
    return fail(error);
  }
}

export async function setExamStatusAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { exam, supabase } = await loadOwnedExam(formData);
    const status = z.enum(["draft", "published", "archived"]).parse(formData.get("status"));
    if (status === "published") {
      const { count } = await supabase
        .from("exam_questions")
        .select("id", { count: "exact", head: true })
        .eq("exam_id", exam.id);
      if (!count) return { error: "Belum ada soal. Buat soal otomatis dari modul (bagian di bawah) sebelum menerbitkan." };
    }
    const { error } = await supabase
      .from("exams")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", exam.id);
    if (error) return fail(error);
    refresh(exam.class_id, exam.id);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

async function nextPosition(supabase: Awaited<ReturnType<typeof createClient>>, examId: string) {
  const { data } = await supabase
    .from("exam_questions")
    .select("position")
    .eq("exam_id", examId)
    .order("position", { ascending: false })
    .limit(1)
    .maybeSingle();
  return (data?.position ?? 0) + 1;
}

const questionSchema = z
  .object({
    kind: z.enum(["pilihan_ganda", "uraian"]),
    prompt: z.string().trim().min(3, "Pertanyaan minimal 3 karakter.").max(4000),
    options: z.string().default(""),
    correctOption: z.coerce.number().int().min(1).max(6).optional(),
    guidance: z.string().trim().max(4000).default(""),
    points: z.coerce.number().positive("Bobot harus lebih dari 0.").max(100),
  })
  .superRefine((v, ctx) => {
    if (v.kind === "pilihan_ganda") {
      const opts = v.options.split("\n").map((o) => o.trim()).filter(Boolean);
      if (opts.length < 2 || opts.length > 6)
        ctx.addIssue({ code: "custom", path: ["options"], message: "Tulis 2–6 pilihan, satu per baris." });
      if (!v.correctOption || v.correctOption > opts.length)
        ctx.addIssue({ code: "custom", path: ["correctOption"], message: "Pilih nomor jawaban benar." });
    }
  });

export async function addQuestionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { exam, supabase } = await loadOwnedExam(formData);
    const parsed = questionSchema.safeParse({
      kind: formData.get("kind"),
      prompt: formData.get("prompt"),
      options: formData.get("options") ?? "",
      correctOption: formData.get("correctOption") || undefined,
      guidance: formData.get("guidance") ?? "",
      points: formData.get("points"),
    });
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
    const opts =
      parsed.data.kind === "pilihan_ganda"
        ? parsed.data.options.split("\n").map((o) => o.trim()).filter(Boolean)
        : [];
    const { data: q, error } = await supabase
      .from("exam_questions")
      .insert({
        exam_id: exam.id,
        position: await nextPosition(supabase, exam.id),
        kind: parsed.data.kind,
        prompt: parsed.data.prompt,
        options: opts,
        points: parsed.data.points,
      })
      .select("id")
      .single();
    if (error) return fail(error);
    const { error: keyError } = await supabase.from("exam_answer_keys").insert({
      question_id: q.id,
      correct_option: parsed.data.kind === "pilihan_ganda" ? (parsed.data.correctOption ?? 1) - 1 : null,
      guidance: parsed.data.guidance,
    });
    if (keyError) return fail(keyError);
    refresh(exam.class_id, exam.id);
    return { ok: true, message: "Soal ditambahkan." };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteQuestionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { exam, supabase } = await loadOwnedExam(formData);
    const questionId = z.string().uuid().parse(formData.get("questionId"));
    await recordDeletedAgentQuestion(supabase, exam.class_id, questionId);
    const { error } = await supabase.from("exam_questions").delete().eq("id", questionId).eq("exam_id", exam.id);
    if (error) return fail(error);
    refresh(exam.class_id, exam.id);
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

const generationSchema = z
  .object({
    resourceId: z.string().uuid("Pilih modul sumber."),
    multipleChoice: z.coerce.number().int().min(0).max(30),
    essay: z.coerce.number().int().min(0).max(10),
    instruction: z.string().trim().max(1000),
    adjustDuration: z.boolean(),
    points: z.coerce.number().positive().max(100),
    essayPoints: z.coerce.number().positive().max(100),
    engine: z.enum(["auto", "mandiri"]),
  })
  .refine((v) => v.multipleChoice + v.essay > 0, { message: "Minimal satu soal.", path: ["multipleChoice"] });

function readGeneration(formData: FormData) {
  return generationSchema.safeParse({
    resourceId: formData.get("resourceId"),
    multipleChoice: formData.get("multipleChoice") ?? 0,
    essay: formData.get("essay") ?? 0,
    instruction: formData.get("instruction") ?? "",
    adjustDuration: formData.get("adjustDuration") === "on",
    points: formData.get("points") || 1,
    essayPoints: formData.get("essayPoints") || 10,
    engine: formData.get("engine") === "mandiri" ? "mandiri" : "auto",
  });
}

/**
 * Menjalankan agen soal lalu menyimpan hasilnya. Pilihan ganda dan uraian
 * dicampur dalam urutan acak; urutan per mahasiswa diacak lagi saat ujian.
 */
async function generateInto(
  supabase: Awaited<ReturnType<typeof createClient>>,
  exam: { id: string; class_id: string },
  input: z.infer<typeof generationSchema>,
): Promise<{ ok: true; count: number; title: string; engine: "gemini" | "mandiri"; note: string } | { ok: false; error: string }> {
  const result = await generateExamQuestions({
    classId: exam.class_id,
    resourceId: input.resourceId,
    multipleChoice: input.multipleChoice,
    essay: input.essay,
    instruction: input.instruction,
    engine: input.engine,
    examId: exam.id,
  });
  if (!result.ok)
    return { ok: false, error: `${EXAM_QUESTION_MESSAGE[result.reason]}${result.detail ? ` (${result.detail})` : ""}` };

  const mixed = shuffle(result.questions, `${exam.id}:${Date.now()}`);
  let position = await nextPosition(supabase, exam.id);
  for (const q of mixed) {
    const { data: row, error } = await supabase
      .from("exam_questions")
      .insert({
        exam_id: exam.id,
        position: position++,
        kind: q.kind,
        prompt: q.prompt,
        options: q.kind === "pilihan_ganda" ? q.options : [],
        points: q.kind === "pilihan_ganda" ? input.points : input.essayPoints,
      })
      .select("id")
      .single();
    if (error) return { ok: false, error: "Soal gagal disimpan." };
    const { error: keyError } = await supabase.from("exam_answer_keys").insert({
      question_id: row.id,
      correct_option: q.kind === "pilihan_ganda" ? q.correctOption : null,
      guidance: q.kind === "pilihan_ganda" ? q.explanation : q.guidance,
      generator: result.model,
      generator_meta: q.meta ?? null,
    });
    if (keyError) return { ok: false, error: "Kunci jawaban gagal disimpan." };
  }

  const update: { source_resource_id: string; duration_minutes?: number; updated_at: string } = {
    source_resource_id: input.resourceId,
    updated_at: new Date().toISOString(),
  };
  if (input.adjustDuration) {
    const { data: all } = await supabase.from("exam_questions").select("kind").eq("exam_id", exam.id);
    const counts = { pilihan_ganda: 0, uraian: 0 };
    for (const r of all ?? []) counts[r.kind as keyof typeof counts] += 1;
    update.duration_minutes = suggestDuration(counts);
  }
  await supabase.from("exams").update(update).eq("id", exam.id);
  return { ok: true, count: mixed.length, title: result.resourceTitle, engine: result.engine, note: result.note ?? "" };
}

export async function generateQuestionsAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { exam, supabase } = await loadOwnedExam(formData);
    const input = readGeneration(formData);
    if (!input.success) return { fieldErrors: input.error.flatten().fieldErrors };
    const r = await generateInto(supabase, exam, input.data);
    if (!r.ok) return { error: r.error };
    refresh(exam.class_id, exam.id);
    return {
      ok: true,
      message: `${r.count} soal dibuat ${r.engine === "mandiri" ? "agen mandiri" : "Gemini"} dari "${r.title}", pilihan ganda dan uraian dicampur acak. ${r.note} Periksa sebelum menerbitkan; soal yang Anda hapus menjadi bahan belajar agen.`.replace(/\s+/g, " "),
    };
  } catch (error) {
    return fail(error);
  }
}

export async function gradeEssayAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { exam, supabase } = await loadOwnedExam(formData);
    const attemptId = z.string().uuid().parse(formData.get("attemptId"));
    const { data: questions } = await supabase
      .from("exam_questions")
      .select("id, points")
      .eq("exam_id", exam.id)
      .eq("kind", "uraian");
    const scores: Record<string, number> = {};
    for (const q of questions ?? []) {
      const raw = formData.get(`score_${q.id}`);
      if (raw === null || raw === "") continue;
      const v = Number(raw);
      if (!Number.isFinite(v) || v < 0 || v > Number(q.points)) {
        return { error: `Skor uraian harus 0–${q.points}.` };
      }
      scores[q.id] = v;
    }
    const { error } = await supabase
      .from("exam_attempts")
      .update({
        essay_scores: scores as unknown as Json,
        graded_by: "dosen",
        graded_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("id", attemptId)
      .eq("exam_id", exam.id);
    if (error) return fail(error);
    refresh(exam.class_id, exam.id);
    return { ok: true, message: "Skor uraian disimpan." };
  } catch (error) {
    return fail(error);
  }
}

export async function closeExpiredAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const { exam, supabase } = await loadOwnedExam(formData);
    const { data, error } = await supabase.rpc("exam_close_expired", { p_exam_id: exam.id });
    if (error) return fail(error);
    refresh(exam.class_id, exam.id);
    return { ok: true, message: `${data ?? 0} lembar yang lewat waktu dikumpulkan otomatis.` };
  } catch (error) {
    return fail(error);
  }
}

// ---------------------------------------------------------------------------
// Mahasiswa — dipanggil langsung dari komponen pengerjaan
// ---------------------------------------------------------------------------

export type ExamCallResult = { ok: true; state: ExamState } | { ok: false; error: string };

const ERROR_TEXT: Record<string, string> = {
  not_open: "Sesi belum dibuka.",
  closed: "Sesi sudah ditutup.",
  forbidden: "Anda tidak terdaftar pada sesi ini.",
};

async function callExamRpc(
  fn: "exam_start" | "exam_save" | "exam_violation" | "exam_submit",
  args: Record<string, unknown>,
): Promise<ExamCallResult> {
  try {
    await requireRoleOrThrow("student");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc(fn, args as never);
    if (error) {
      const key = Object.keys(ERROR_TEXT).find((k) => error.message.includes(k));
      return { ok: false, error: key ? ERROR_TEXT[key]! : "Gagal menghubungi server. Jawaban tetap di perangkat Anda." };
    }
    return { ok: true, state: examStateSchema.parse(data) };
  } catch {
    return { ok: false, error: "Gagal menghubungi server. Jawaban tetap di perangkat Anda." };
  }
}

const answersSchema = z.record(z.string().uuid(), z.string().max(20000));

export async function startExam(examId: string): Promise<ExamCallResult> {
  return callExamRpc("exam_start", { p_exam_id: z.string().uuid().parse(examId) });
}

export async function saveExam(attemptId: string, answers: Record<string, string>): Promise<ExamCallResult> {
  const parsed = answersSchema.safeParse(answers);
  if (!parsed.success) return { ok: false, error: "Jawaban tidak valid." };
  return callExamRpc("exam_save", { p_attempt_id: attemptId, p_answers: parsed.data });
}

export async function reportViolation(attemptId: string, kind: string): Promise<ExamCallResult> {
  const k = z.enum(VIOLATION_KINDS).safeParse(kind);
  if (!k.success) return { ok: false, error: "Jenis pelanggaran tidak dikenal." };
  return callExamRpc("exam_violation", { p_attempt_id: attemptId, p_kind: k.data });
}

export async function submitExam(attemptId: string, answers: Record<string, string>): Promise<ExamCallResult> {
  const parsed = answersSchema.safeParse(answers);
  if (!parsed.success) return { ok: false, error: "Jawaban tidak valid." };
  const result = await callExamRpc("exam_submit", { p_attempt_id: attemptId, p_answers: parsed.data });
  if (result.ok && result.state.submittedAt) await gradeOwnAttempt(attemptId);
  return result;
}

/** Agen pemeriksa menilai lembar milik mahasiswa yang sedang masuk segera setelah dikumpulkan. */
export async function gradeOwnAttempt(attemptId: string): Promise<void> {
  const user = await requireRoleOrThrow("student");
  const supabase = await createClient();
  const { data } = await supabase
    .from("exam_attempts")
    .select("exam_id, submitted_at")
    .eq("id", attemptId)
    .eq("student_id", user.id)
    .maybeSingle();
  if (!data?.submitted_at) return;
  await autoGradeExam(data.exam_id, user.id, attemptId);
  revalidatePath("/app/student", "layout");
}
