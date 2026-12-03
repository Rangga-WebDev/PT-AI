/** @format */
import { z } from "zod";
import { ValidationError } from "@/lib/errors";
import { questionnaireAudienceSchema, questionnaireSourceSchema, ratingMaximum } from "./questionnaire-source";

export const IDENTIFIED_CONSENT_VERSION = "identified-export-v2-proposal";
export const SUPPORTED_CONSENT_VERSIONS = ["identified-export-v1", IDENTIFIED_CONSENT_VERSION] as const;
export const IDENTIFIED_CONSENT_STATEMENT =
  "Saya telah memperoleh penjelasan penelitian dan mengisi secara sukarela. Saya menyetujui admin institusi melihat identitas akun, afiliasi yang saya laporkan, dan jawaban untuk administrasi penelitian; berkas analisis menggunakan kode, bukan nama atau NIM. Saya dapat menolak atau menarik persetujuan tanpa akibat terhadap nilai atau kedudukan akademik. Jawaban final tidak dapat diedit; penarikan persetujuan menghentikan penyertaannya dalam rekap dan ekspor berikutnya.";

export const researchQuestionSchema = z.object({
  id: z.string().regex(/^q[1-9][0-9]{0,2}$/),
  text: z.string().trim().min(1).max(2000),
  type: z.enum(["rating", "text"]),
  required: z.boolean(),
  ratingMax: z.union([z.literal(4), z.literal(5)]).optional(),
  indicator: z.string().trim().min(1).max(120).optional(),
  sourceParagraph: z.string().regex(/^P\d{4}$/).optional(),
  sourceItem: z.number().int().min(1).max(100).optional(),
}).refine((question) => question.type === "rating" || question.ratingMax === undefined, "Skala hanya berlaku pada butir penilaian.");
export const researchQuestionsSchema = z.array(researchQuestionSchema).min(1).max(100)
  .refine((questions) => new Set(questions.map((q) => q.id)).size === questions.length, "ID pertanyaan harus unik.");
export type ResearchQuestion = z.infer<typeof researchQuestionSchema>;
export const researchDefinitionSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(200),
  instructions: z.string().trim().min(1, "Petunjuk wajib diisi.").max(10000),
  questions: researchQuestionsSchema,
});
export const researchSnapshotSchema = researchDefinitionSchema.extend({
  form_id: z.string().uuid(), version: z.number().int().positive(),
  // Optional for immutable historical snapshots created before migration 0055.
  audience: questionnaireAudienceSchema.optional(),
  system_key: z.string().max(100).nullable().optional(),
  source_metadata: questionnaireSourceSchema.nullable().optional(),
});
export const researchIdentitySchema = z.object({
  profile_id: z.string().uuid(), full_name: z.string().min(1), identifier: z.string().min(1),
  account_institution_id: z.string().uuid(), account_institution_name: z.string().min(1),
  provenance: z.literal("authenticated_profile"),
});
export const researchAffiliationSchema = z.object({
  university: z.string().trim().max(300), faculty: z.string().trim().max(300), program: z.string().trim().max(300),
  provenance: z.literal("respondent_reported"),
});
export const researchAnswersSchema = z.record(z.string(), z.union([z.string().max(5000), z.number().int().min(1).max(5)]));

/** A student questionnaire builder, never a copy of expert A–E. */
export function parseQuestionLines(value: string): ResearchQuestion[] {
  const lines = value.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  return researchQuestionsSchema.parse(lines.map((line, index) => {
    const match = /^(rating|text)\s*\|\s*(wajib|opsional)\s*\|\s*(.+)$/.exec(line);
    if (!match) throw new ValidationError(`Baris ${index + 1}: gunakan rating atau text | wajib atau opsional | pertanyaan.`);
    return { id: `q${index + 1}`, type: match[1], required: match[2] === "wajib", text: match[3] };
  }));
}
export function questionLines(questions: ResearchQuestion[]): string {
  return questions.map((q) => `${q.type} | ${q.required ? "wajib" : "opsional"} | ${q.text}`).join("\n");
}

export function validateResearchResponse(
  questions: ResearchQuestion[], rawAnswers: unknown, rawAffiliation: unknown, submit: boolean, attested: boolean,
) {
  const answers = researchAnswersSchema.parse(rawAnswers);
  const affiliation = researchAffiliationSchema.parse(rawAffiliation);
  if (submit && !attested) throw new ValidationError("Persetujuan ekspor beridentitas wajib diberikan saat kirim final.");
  if (Object.keys(answers).some((id) => !questions.some((q) => q.id === id))) throw new ValidationError("Pertanyaan tidak dikenal.");
  for (const q of questions) {
    const answer = answers[q.id];
    if (answer !== undefined && ((q.type === "rating" && typeof answer !== "number") || (q.type === "text" && typeof answer !== "string"))) {
      throw new ValidationError(`Jenis jawaban ${q.id} tidak sesuai.`);
    }
    if (q.type === "rating" && typeof answer === "number" && answer > ratingMaximum(q)) {
      throw new ValidationError(`Skor ${q.id} harus berada pada skala 1–${ratingMaximum(q)}.`);
    }
    if (submit && q.required && (answer === undefined || (typeof answer === "string" && !answer.trim()))) {
      throw new ValidationError(`Jawab pertanyaan wajib: ${q.text}`);
    }
  }
  if (submit && (!affiliation.university || !affiliation.faculty || !affiliation.program)) {
    throw new ValidationError("Universitas, fakultas, dan program studi wajib diisi saat kirim final.");
  }
  return { answers, affiliation };
}