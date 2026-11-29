/** @format */

import { z } from "zod";

export const EXAM_KINDS = ["tugas", "ujian"] as const;
export type ExamKind = (typeof EXAM_KINDS)[number];

export const QUESTION_KINDS = ["pilihan_ganda", "uraian"] as const;
export type QuestionKind = (typeof QUESTION_KINDS)[number];

export const QUESTION_KIND_LABEL: Record<QuestionKind, string> = {
  pilihan_ganda: "Pilihan ganda",
  uraian: "Uraian",
};

export const VIOLATION_KINDS = ["keluar_halaman", "salin", "tempel", "potong", "klik_kanan"] as const;
export type ViolationKind = (typeof VIOLATION_KINDS)[number];

export const VIOLATION_LABEL: Record<ViolationKind, string> = {
  keluar_halaman: "Keluar halaman",
  salin: "Mencoba menyalin",
  tempel: "Mencoba menempel",
  potong: "Mencoba memotong",
  klik_kanan: "Klik kanan",
};

/** Menit per jenis soal untuk usulan durasi; dosen tetap boleh mengubahnya. */
export const MINUTES_PER_QUESTION: Record<QuestionKind, number> = {
  pilihan_ganda: 1.5,
  uraian: 6,
};

export function suggestDuration(counts: Record<QuestionKind, number>): number {
  const raw =
    counts.pilihan_ganda * MINUTES_PER_QUESTION.pilihan_ganda + counts.uraian * MINUTES_PER_QUESTION.uraian;
  return Math.max(5, Math.ceil(raw / 5) * 5);
}

/** Acak deterministik (Fisher–Yates dengan benih string): urutan sama untuk benih yang sama. */
export function shuffle<T>(items: readonly T[], seed: string): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

export type ExamPhase = "draft" | "belum_dibuka" | "berlangsung" | "ditutup" | "diarsipkan";

export function examPhase(exam: { status: string; opensAt: string; closesAt: string }, now = new Date()): ExamPhase {
  if (exam.status === "draft") return "draft";
  if (exam.status === "archived") return "diarsipkan";
  if (now < new Date(exam.opensAt)) return "belum_dibuka";
  if (now >= new Date(exam.closesAt)) return "ditutup";
  return "berlangsung";
}

export const PHASE_LABEL: Record<ExamPhase, string> = {
  draft: "Draf",
  belum_dibuka: "Belum dibuka",
  berlangsung: "Sedang berlangsung",
  ditutup: "Ditutup",
  diarsipkan: "Diarsipkan",
};

export interface ExamState {
  attemptId: string;
  deadlineAt: string;
  submittedAt: string | null;
  autoSubmitted: boolean;
  violations: number;
  serverNow: string;
}

export const examStateSchema = z.object({
  attemptId: z.string().uuid(),
  deadlineAt: z.string(),
  submittedAt: z.string().nullable(),
  autoSubmitted: z.boolean(),
  violations: z.number(),
  serverNow: z.string(),
});

export type Answers = Record<string, string>;

// ---------------------------------------------------------------------------
// Keluaran agen pembuat soal
// ---------------------------------------------------------------------------

export const generatedQuestionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("pilihan_ganda"),
    prompt: z.string().trim().min(10).max(2000),
    options: z.array(z.string().trim().min(1).max(500)).min(3).max(5),
    correctOption: z.number().int().min(0).max(4),
    explanation: z.string().trim().max(1500).default(""),
    sourceExcerpt: z.string().trim().max(800).default(""),
  }),
  z.object({
    kind: z.literal("uraian"),
    prompt: z.string().trim().min(10).max(2000),
    guidance: z.string().trim().min(10).max(2000),
    sourceExcerpt: z.string().trim().max(800).default(""),
  }),
]);

export const generatedQuestionsSchema = z.object({
  questions: z.array(generatedQuestionSchema).min(1).max(40),
});

export type GeneratedQuestion = z.infer<typeof generatedQuestionSchema>;

export const generatedQuestionsProviderSchema = {
  type: "OBJECT",
  properties: {
    questions: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          kind: { type: "STRING", enum: ["pilihan_ganda", "uraian"] },
          prompt: { type: "STRING" },
          options: { type: "ARRAY", items: { type: "STRING" } },
          correctOption: { type: "INTEGER" },
          explanation: { type: "STRING" },
          guidance: { type: "STRING" },
          sourceExcerpt: { type: "STRING" },
        },
        required: ["kind", "prompt"],
      },
    },
  },
  required: ["questions"],
} as const;
