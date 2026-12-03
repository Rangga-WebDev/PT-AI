/** @format */
import { PROPOSAL_QUESTIONNAIRES } from "./proposal-questionnaires";
import { ratingMaximum, type QuestionnaireSource } from "./questionnaire-source";
import type { StudentResearchResponse } from "@/server/repositories/student-research-forms";

export interface QuestionnaireScorePart {
  label: string; answered: number; items: number; total: number;
  maximum: number; percentage: number | null;
}
export interface ProposalQuestionnaireScore extends QuestionnaireScorePart {
  purpose: QuestionnaireSource["purpose"];
  complete: boolean;
  category: string | null;
  meetsResponseThreshold: boolean | null;
  dimensions: QuestionnaireScorePart[];
  interpretation: string;
}

/** Use raw percentages; never round a value upward across the proposal's 61% criterion.
 * The printed integer bands leave decimals unspecified. Decimal values use the
 * corresponding half-open interval (e.g. >=61 and <81) and this is disclosed in UI.
 */
export function practicalityCategory(percentage: number): string {
  if (!Number.isFinite(percentage) || percentage < 0 || percentage > 100) throw new Error("Persentase tidak valid.");
  if (percentage >= 81) return "Sangat praktis";
  if (percentage >= 61) return "Praktis";
  if (percentage >= 41) return "Cukup praktis";
  if (percentage >= 21) return "Kurang praktis";
  return "Tidak praktis";
}

/** Score only the actual source-matched proposal forms. No generic form, stale
 * four-point response, open comment, or merely enrolled account is a score.
 */
export function scoreProposalQuestionnaire(response: StudentResearchResponse): ProposalQuestionnaireScore | null {
  if (response.status !== "submitted" || !response.submitted_at || response.withdrawn_at) return null;
  const form = response.form_snapshot;
  const canonical = PROPOSAL_QUESTIONNAIRES.find((entry) => entry.systemKey === form.system_key);
  const source = form.source_metadata;
  if (!canonical || !source || form.audience !== canonical.audience ||
    !Object.entries(canonical.sourceMetadata).every(([key, value]) => source[key as keyof QuestionnaireSource] === value) ||
    form.questions.length !== canonical.questions.length ||
    !canonical.questions.every((item, index) => {
      const actual = form.questions[index];
      return actual && item.id === actual.id && item.text === actual.text && item.type === actual.type &&
        item.required === actual.required && item.ratingMax === actual.ratingMax && item.indicator === actual.indicator &&
        item.sourceParagraph === actual.sourceParagraph && item.sourceItem === actual.sourceItem;
    })) return null;
  const rated = form.questions.filter((q) => q.type === "rating");
  function part(label: string, questions: typeof rated): QuestionnaireScorePart {
    let total = 0, answered = 0;
    for (const question of questions) {
      const value = response.answers[question.id];
      if (typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= ratingMaximum(question)) {
        total += value; answered += 1;
      }
    }
    const maximum = questions.reduce((sum, question) => sum + ratingMaximum(question), 0);
    return { label, answered, items: questions.length, total, maximum, percentage: answered === questions.length && maximum > 0 ? total / maximum * 100 : null };
  }
  const overall = part(source.purpose === "student_needs" ? "Deskripsi kebutuhan" : "Respons kepraktisan", rated);
  const responsePurpose = source.purpose !== "student_needs";
  const complete = overall.answered === overall.items;
  const labels = [...new Set(rated.flatMap((q) => q.indicator ? [q.indicator] : []))];
  return {
    ...overall, purpose: source.purpose, complete,
    category: responsePurpose && overall.percentage !== null ? practicalityCategory(overall.percentage) : null,
    meetsResponseThreshold: responsePurpose && overall.percentage !== null ? overall.percentage >= 61 : null,
    dimensions: labels.map((label) => part(label, rated.filter((q) => q.indicator === label))),
    interpretation: source.purpose === "student_needs"
      ? "Ringkasan deskriptif kebutuhan, bukan kategori kepraktisan atau nilai kemampuan berpikir kritis."
      : "Kategori ini hanya menggambarkan kiriman respons pengguna. Simpulan kepraktisan model masih memerlukan respons dosen dan data observasi keterlaksanaan; angket bukan bukti efektivitas.",
  };
}