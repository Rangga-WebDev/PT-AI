/** @format */
import { z } from "zod";
import { ValidationError } from "@/lib/errors";

export const IDENTIFIED_CONSENT_VERSION = "identified-export-v1";
export const IDENTIFIED_CONSENT_STATEMENT =
  "Saya menyatakan jawaban ini milik saya dan menyetujui admin institusi akun melihat serta mengunduh nama, identitas akun, afiliasi yang saya laporkan, dan seluruh jawaban untuk penelitian. Jawaban final tidak dapat diubah.";

export const researchQuestionSchema = z.object({
  id: z.string().regex(/^q[1-9][0-9]{0,2}$/),
  text: z.string().trim().min(1).max(2000),
  type: z.enum(["rating", "text"]),
  required: z.boolean(),
});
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
export const researchAnswersSchema = z.record(z.string(), z.union([z.string().max(5000), z.number().int().min(1).max(4)]));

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
    if (submit && q.required && (answer === undefined || (typeof answer === "string" && !answer.trim()))) {
      throw new ValidationError(`Jawab pertanyaan wajib: ${q.text}`);
    }
  }
  if (submit && (!affiliation.university || !affiliation.faculty || !affiliation.program)) {
    throw new ValidationError("Universitas, fakultas, dan program studi wajib diisi saat kirim final.");
  }
  return { answers, affiliation };
}