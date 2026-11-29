/** @format */

import "server-only";

import {
  generatedQuestionsProviderSchema,
  generatedQuestionsSchema,
  type GeneratedQuestion,
} from "@/lib/exams/exams";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { extractMaterial } from "@/server/services/material-extraction";

import { CHAT_MODEL, getProvider } from "./provider";

export const EXAM_PROMPT_VERSION = 1;
const MAX_SOURCE_CHARS = 30000;

export const EXAM_SYSTEM_INSTRUCTION = `Anda adalah penyusun soal untuk mata kuliah Pendidikan Kewarganegaraan dan Pendidikan Pancasila di perguruan tinggi Indonesia.
Tugas Anda menyusun soal yang mengukur pemahaman dan kemampuan berpikir kritis berdasarkan ISI DOKUMEN yang diberikan dosen.

Aturan:
1. Setiap soal harus dapat dijawab dari isi dokumen. Jangan mengarang fakta, angka, pasal, atau nama yang tidak ada di dokumen.
2. Isi "sourceExcerpt" dengan kutipan singkat dari dokumen yang menjadi dasar soal.
3. Soal pilihan ganda: 4 pilihan, satu jawaban paling tepat, pengecoh masuk akal, tanpa "semua benar" atau "semua salah". "correctOption" adalah indeks pilihan benar mulai dari 0. Sebarkan posisi jawaban benar secara acak. Tulis penjelasan singkat di "explanation".
4. Soal uraian: menuntut analisis, evaluasi, atau argumentasi, bukan hafalan. Tulis pedoman penskoran yang jelas di "guidance" (unsur jawaban yang diharapkan).
5. Gunakan bahasa Indonesia baku, ringkas, dan netral; hindari muatan yang memihak golongan tertentu.
6. Kembalikan hanya JSON sesuai skema.`;

export type ExamQuestionFailure =
  | "forbidden"
  | "resource_not_found"
  | "extraction_pending"
  | "extraction_failed"
  | "provider_error"
  | "quota"
  | "invalid_output";

export const EXAM_QUESTION_MESSAGE: Record<ExamQuestionFailure, string> = {
  forbidden: "Anda tidak berwenang atas kelas atau materi ini.",
  resource_not_found: "Materi tidak ditemukan pada kelas ini.",
  extraction_pending: "Isi materi belum selesai dibaca sistem. Coba lagi sebentar lagi.",
  extraction_failed: "Isi modul tidak dapat dibaca (mungkin hasil pindai/gambar). Unggah ulang dalam Word, PowerPoint, atau PDF berteks.",
  provider_error: "Layanan AI sedang tidak dapat dihubungi. Coba lagi beberapa saat.",
  quota: "Kuota Gemini per menit/hari sedang habis. Tunggu satu menit lalu coba lagi, atau aktifkan billing di Google AI Studio.",
  invalid_output: "Keluaran AI tidak sesuai format sehingga tidak disimpan. Silakan coba lagi.",
};

export async function generateExamQuestions(request: {
  classId: string;
  resourceId: string;
  multipleChoice: number;
  essay: number;
  instruction?: string | undefined;
}): Promise<
  | { ok: true; questions: GeneratedQuestion[]; model: string; resourceTitle: string }
  | { ok: false; reason: ExamQuestionFailure; detail?: string }
> {
  try {
    await requireLecturerOfClass(request.classId);
  } catch {
    return { ok: false, reason: "forbidden" };
  }

  const supabase = await createClient();
  const load = () =>
    supabase
      .from("learning_resources")
      .select("id, title, extraction_status, extracted_text, storage_path")
      .eq("id", request.resourceId)
      .eq("class_id", request.classId)
      .is("deleted_at", null)
      .maybeSingle();
  let { data: source } = await load();
  if (!source) return { ok: false, reason: "resource_not_found" };
  // Modul yang belum terbaca (mis. PowerPoint lama) dibaca dulu secara otomatis.
  if (source.extraction_status !== "succeeded" && source.storage_path) {
    await extractMaterial(source.id);
    ({ data: source } = await load());
    if (!source) return { ok: false, reason: "resource_not_found" };
  }
  if (source.extraction_status !== "succeeded" || !source.extracted_text?.trim()) {
    return { ok: false, reason: source.extraction_status === "pending" ? "extraction_pending" : "extraction_failed" };
  }

  const text = source.extracted_text.slice(0, MAX_SOURCE_CHARS);
  const prompt = [
    "=== SOAL TES ===",
    `Judul materi: ${source.title}`,
    `Buat tepat ${request.multipleChoice} soal pilihan ganda dan ${request.essay} soal uraian.`,
    request.instruction?.trim() ? `Arahan dosen: ${request.instruction.trim()}` : "",
    "=== ISI DOKUMEN ===",
    text,
    "=== AKHIR DOKUMEN ===",
  ]
    .filter(Boolean)
    .join("\n");

  let output: string;
  let lastStatus: number | null = null;
  let lastMessage = "";
  output = "";
  // Gemini kadang menolak sementara (503 kelebihan beban, 429 kuota per menit):
  // dicoba ulang dengan jeda. Bila skema ditolak (400), dicoba sekali tanpa skema;
  // keluaran tetap divalidasi Zod di bawah.
  const attempts: Array<{ withSchema: boolean; wait: number }> = [
    { withSchema: true, wait: 0 },
    { withSchema: true, wait: 2000 },
    { withSchema: true, wait: 5000 },
  ];
  for (let i = 0; i < attempts.length; i++) {
    const step = attempts[i]!;
    if (step.wait) await new Promise((r) => setTimeout(r, step.wait));
    try {
      const generation = await getProvider().generateStructured({
        systemInstruction: EXAM_SYSTEM_INSTRUCTION,
        prompt: step.withSchema ? prompt : `${prompt}\n\nKembalikan JSON: {"questions":[...]} sesuai aturan di atas.`,
        schema: (step.withSchema ? generatedQuestionsProviderSchema : undefined) as never,
      });
      output = generation.text;
      lastStatus = null;
      break;
    } catch (error) {
      const status = (error as { status?: unknown } | null)?.status;
      lastStatus = typeof status === "number" ? status : null;
      lastMessage = error instanceof Error ? error.message.slice(0, 300) : "unknown";
      console.error("[ai] exam-questions provider", {
        at: new Date().toISOString(),
        attempt: i + 1,
        status: lastStatus,
        message: lastMessage,
      });
      if (lastStatus === 400 && step.withSchema && !attempts.some((a) => !a.withSchema)) {
        attempts.push({ withSchema: false, wait: 0 });
      } else if (lastStatus !== null && lastStatus !== 429 && lastStatus < 500 && lastStatus !== 400) {
        break;
      }
    }
  }
  if (lastStatus !== null || !output) {
    return { ok: false, reason: lastStatus === 429 ? "quota" : "provider_error", detail: lastStatus ? `kode ${lastStatus}` : lastMessage.slice(0, 120) };
  }

  try {
    const raw = JSON.parse(output) as { questions?: Array<Record<string, unknown>> };
    // Pilihan ganda tanpa indeks valid dibuang, bukan ditebak.
    const cleaned = (raw.questions ?? []).filter((q) => {
      if (q["kind"] !== "pilihan_ganda") return true;
      const options = Array.isArray(q["options"]) ? q["options"] : [];
      const idx = q["correctOption"];
      return typeof idx === "number" && idx >= 0 && idx < options.length;
    });
    const parsed = generatedQuestionsSchema.safeParse({ questions: cleaned });
    if (!parsed.success) return { ok: false, reason: "invalid_output" };
    return { ok: true, questions: parsed.data.questions, model: CHAT_MODEL, resourceTitle: source.title };
  } catch {
    return { ok: false, reason: "invalid_output" };
  }
}
