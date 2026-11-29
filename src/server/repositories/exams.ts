/** @format */

import "server-only";

import type { Answers, ExamKind, QuestionKind } from "@/lib/exams/exams";
import { createClient } from "@/lib/supabase/server";
import { unwrap } from "@/server/repositories/shared";

export interface ExamSummary {
  id: string;
  classId: string;
  title: string;
  kind: ExamKind;
  instructions: string;
  opensAt: string;
  closesAt: string;
  durationMinutes: number;
  penaltyMinutes: number;
  status: string;
  questionCount: number;
}

export interface ExamQuestion {
  id: string;
  position: number;
  kind: QuestionKind;
  prompt: string;
  options: string[];
  points: number;
}

export interface ExamQuestionWithKey extends ExamQuestion {
  correctOption: number | null;
  guidance: string;
}

export interface ExamAttemptRow {
  id: string;
  studentId: string;
  studentName: string;
  studentIdentifier: string;
  startedAt: string;
  deadlineAt: string;
  submittedAt: string | null;
  autoSubmitted: boolean;
  violations: number;
  answers: Answers;
  objectiveScore: number | null;
  essayScores: Record<string, number>;
  essayFeedback: Record<string, string>;
  gradedBy: "agen" | "dosen" | null;
}

const EXAM_COLUMNS =
  "id, class_id, title, kind, instructions, opens_at, closes_at, duration_minutes, penalty_minutes, status, exam_questions(count)";

type ExamRow = {
  id: string;
  class_id: string;
  title: string;
  kind: string;
  instructions: string;
  opens_at: string;
  closes_at: string;
  duration_minutes: number;
  penalty_minutes: number;
  status: string;
  exam_questions: { count: number }[] | null;
};

function toSummary(row: ExamRow): ExamSummary {
  return {
    id: row.id,
    classId: row.class_id,
    title: row.title,
    kind: row.kind as ExamKind,
    instructions: row.instructions,
    opensAt: row.opens_at,
    closesAt: row.closes_at,
    durationMinutes: row.duration_minutes,
    penaltyMinutes: row.penalty_minutes,
    status: row.status,
    questionCount: row.exam_questions?.[0]?.count ?? 0,
  };
}

/** RLS menentukan isi: dosen melihat semua, mahasiswa hanya yang terbit. */
export async function listClassExams(classId: string): Promise<ExamSummary[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase.from("exams").select(EXAM_COLUMNS).eq("class_id", classId).order("opens_at", { ascending: false }),
    "listClassExams",
  );
  return (rows as unknown as ExamRow[]).map(toSummary);
}

export async function getExam(examId: string): Promise<ExamSummary | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("exams").select(EXAM_COLUMNS).eq("id", examId).maybeSingle();
  return data ? toSummary(data as unknown as ExamRow) : null;
}

function toQuestion(row: {
  id: string;
  position: number;
  kind: string;
  prompt: string;
  options: unknown;
  points: number;
}): ExamQuestion {
  return {
    id: row.id,
    position: row.position,
    kind: row.kind as QuestionKind,
    prompt: row.prompt,
    options: Array.isArray(row.options) ? (row.options as string[]) : [],
    points: Number(row.points),
  };
}

/** Untuk mahasiswa: RLS hanya membuka soal setelah ia memulai. Kunci tidak ikut. */
export async function listExamQuestions(examId: string): Promise<ExamQuestion[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("exam_questions")
      .select("id, position, kind, prompt, options, points")
      .eq("exam_id", examId)
      .order("position"),
    "listExamQuestions",
  );
  return rows.map(toQuestion);
}

export async function listExamQuestionsWithKeys(examId: string): Promise<ExamQuestionWithKey[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("exam_questions")
      .select("id, position, kind, prompt, options, points, exam_answer_keys(correct_option, guidance)")
      .eq("exam_id", examId)
      .order("position"),
    "listExamQuestionsWithKeys",
  );
  return rows.map((row) => {
    const key = (row as unknown as { exam_answer_keys: { correct_option: number | null; guidance: string } | null })
      .exam_answer_keys;
    return {
      ...toQuestion(row),
      correctOption: key?.correct_option ?? null,
      guidance: key?.guidance ?? "",
    };
  });
}

type AttemptDbRow = {
  id: string;
  student_id: string;
  started_at: string;
  deadline_at: string;
  submitted_at: string | null;
  auto_submitted: boolean;
  violations: number;
  answers: unknown;
  objective_score: number | null;
  essay_scores: unknown;
  essay_feedback?: unknown;
  graded_by?: string | null;
  profiles?: { full_name: string; identifier: string } | null;
};

function toAttempt(row: AttemptDbRow): ExamAttemptRow {
  return {
    id: row.id,
    studentId: row.student_id,
    studentName: row.profiles?.full_name ?? "—",
    studentIdentifier: row.profiles?.identifier ?? "",
    startedAt: row.started_at,
    deadlineAt: row.deadline_at,
    submittedAt: row.submitted_at,
    autoSubmitted: row.auto_submitted,
    violations: row.violations,
    answers: (row.answers ?? {}) as Answers,
    objectiveScore: row.objective_score === null ? null : Number(row.objective_score),
    essayScores: (row.essay_scores ?? {}) as Record<string, number>,
    essayFeedback: (row.essay_feedback ?? {}) as Record<string, string>,
    gradedBy: (row.graded_by ?? null) as ExamAttemptRow["gradedBy"],
  };
}

export async function listExamAttempts(examId: string): Promise<ExamAttemptRow[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("exam_attempts")
      .select(
        "id, student_id, started_at, deadline_at, submitted_at, auto_submitted, violations, answers, objective_score, essay_scores, essay_feedback, graded_by, profiles!exam_attempts_student_id_fkey(full_name, identifier)",
      )
      .eq("exam_id", examId)
      .order("started_at"),
    "listExamAttempts",
  );
  return (rows as unknown as AttemptDbRow[]).map(toAttempt);
}

export async function getOwnAttempt(examId: string, studentId: string): Promise<ExamAttemptRow | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("exam_attempts")
    .select(
      "id, student_id, started_at, deadline_at, submitted_at, auto_submitted, violations, answers, objective_score, essay_scores, essay_feedback, graded_by",
    )
    .eq("exam_id", examId)
    .eq("student_id", studentId)
    .maybeSingle();
  return data ? toAttempt(data as unknown as AttemptDbRow) : null;
}

export async function listOwnAttempts(studentId: string, examIds: string[]): Promise<Map<string, ExamAttemptRow>> {
  if (examIds.length === 0) return new Map();
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("exam_attempts")
      .select(
        "id, exam_id, student_id, started_at, deadline_at, submitted_at, auto_submitted, violations, answers, objective_score, essay_scores, essay_feedback, graded_by",
      )
      .eq("student_id", studentId)
      .in("exam_id", examIds),
    "listOwnAttempts",
  );
  return new Map(
    (rows as unknown as (AttemptDbRow & { exam_id: string })[]).map((r) => [r.exam_id, toAttempt(r)]),
  );
}

export async function countViolationsByKind(examId: string): Promise<Map<string, Record<string, number>>> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase.from("exam_events").select("attempt_id, kind, exam_attempts!inner(exam_id)").eq("exam_attempts.exam_id", examId),
    "countViolationsByKind",
  );
  const out = new Map<string, Record<string, number>>();
  for (const r of rows as unknown as { attempt_id: string; kind: string }[]) {
    const m = out.get(r.attempt_id) ?? {};
    m[r.kind] = (m[r.kind] ?? 0) + 1;
    out.set(r.attempt_id, m);
  }
  return out;
}

const UNREADABLE_REASON: Record<string, string> = {
  pending: "akan dibaca otomatis",
  failed: "akan dicoba dibaca ulang",
  unsupported: "akan dibaca otomatis",
};

/** Semua berkas materi kelas; yang belum terbaca dibaca otomatis saat dipilih. */
export async function listExtractedMaterials(
  classId: string,
): Promise<{ id: string; title: string; readable: boolean; reason?: string }[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("learning_resources")
      .select("id, title, resource_type, extraction_status")
      .eq("class_id", classId)
      .is("deleted_at", null)
      .order("title"),
    "listExtractedMaterials",
  );
  return rows
    .filter((r) => r.resource_type === "file" || r.extraction_status === "succeeded")
    .map((r) =>
      r.extraction_status === "succeeded"
        ? { id: r.id, title: r.title, readable: true }
        : { id: r.id, title: r.title, readable: true, reason: UNREADABLE_REASON[r.extraction_status] ?? "akan dibaca otomatis" },
    );
}

/** Total bobot soal per sesi (hanya terbaca mahasiswa yang sudah memulai sesi). */
export async function examMaxScores(examIds: string[]): Promise<Map<string, number>> {
  if (examIds.length === 0) return new Map();
  const supabase = await createClient();
  const { data } = await supabase.from("exam_questions").select("exam_id, points").in("exam_id", examIds);
  const out = new Map<string, number>();
  for (const q of data ?? []) out.set(q.exam_id, (out.get(q.exam_id) ?? 0) + Number(q.points));
  return out;
}

export function attemptTotal(a: Pick<ExamAttemptRow, "objectiveScore" | "essayScores">): number {
  return (a.objectiveScore ?? 0) + Object.values(a.essayScores).reduce((n, v) => n + Number(v || 0), 0);
}

export interface AdminExamRow extends ExamSummary {
  className: string;
  classCode: string;
  attemptCount: number;
  submittedCount: number;
  averagePercent: number | null;
  violations: number;
}

/** Ringkasan seluruh sesi di organisasi untuk admin (RLS: admin_read_all, hanya baca). */
export async function listAllExamsForAdmin(): Promise<AdminExamRow[]> {
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("exams")
      .select(`${EXAM_COLUMNS}, classes(name, code)`)
      .order("opens_at", { ascending: false })
      .limit(500),
    "listAllExamsForAdmin",
  );
  const exams = rows as unknown as (ExamRow & { classes: { name: string; code: string } | null })[];
  const ids = exams.map((e) => e.id);
  if (ids.length === 0) return [];
  const [{ data: attempts }, max] = await Promise.all([
    supabase.from("exam_attempts").select("exam_id, submitted_at, violations, objective_score, essay_scores").in("exam_id", ids),
    examMaxScores(ids),
  ]);
  const agg = new Map<string, { n: number; done: number; sum: number; graded: number; v: number }>();
  for (const a of attempts ?? []) {
    const g = agg.get(a.exam_id) ?? { n: 0, done: 0, sum: 0, graded: 0, v: 0 };
    g.n++;
    g.v += a.violations;
    if (a.submitted_at) {
      g.done++;
      const total = attemptTotal({
        objectiveScore: a.objective_score === null ? null : Number(a.objective_score),
        essayScores: (a.essay_scores ?? {}) as Record<string, number>,
      });
      const m = max.get(a.exam_id) ?? 0;
      if (m > 0) {
        g.sum += (total / m) * 100;
        g.graded++;
      }
    }
    agg.set(a.exam_id, g);
  }
  return exams.map((e) => {
    const g = agg.get(e.id);
    return {
      ...toSummary(e),
      className: e.classes?.name ?? "—",
      classCode: e.classes?.code ?? "",
      attemptCount: g?.n ?? 0,
      submittedCount: g?.done ?? 0,
      averagePercent: g && g.graded ? g.sum / g.graded : null,
      violations: g?.v ?? 0,
    };
  });
}
