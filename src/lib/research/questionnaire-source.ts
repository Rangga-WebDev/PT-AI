/** @format */
import { z } from "zod";

export const questionnaireAudienceSchema = z.enum(["student", "lecturer"]);
export type QuestionnaireAudience = z.infer<typeof questionnaireAudienceSchema>;
export const questionnaireSourceSchema = z.object({
  document: z.string().min(1).max(300),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  appendix: z.enum(["8", "9", "11"]),
  table: z.enum(["T033", "T034", "T035"]),
  paragraphRange: z.string().min(1).max(60),
  purpose: z.enum(["student_needs", "student_response", "lecturer_response"]),
  phase: z.enum(["analysis", "implementation"]),
  ratedItems: z.number().int().min(1).max(100),
  ratingMax: z.literal(5),
  validationStatus: z.literal("transcribed_from_proposal_not_empirical_validation"),
});
export type QuestionnaireSource = z.infer<typeof questionnaireSourceSchema>;

export const LIKERT_FIVE_LABELS = [
  "Sangat tidak setuju", "Tidak setuju", "Ragu-ragu", "Setuju", "Sangat setuju",
] as const;

export function ratingMaximum(question: { ratingMax?: 4 | 5 | undefined }): 4 | 5 {
  return question.ratingMax ?? 4;
}

export function ratingLabels(question: { ratingMax?: 4 | 5 | undefined }): readonly string[] {
  return ratingMaximum(question) === 5 ? LIKERT_FIVE_LABELS : ["Sangat tidak setuju", "Tidak setuju", "Setuju", "Sangat setuju"];
}