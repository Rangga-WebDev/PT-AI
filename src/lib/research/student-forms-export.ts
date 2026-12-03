/** @format */
import { SUPPORTED_CONSENT_VERSIONS } from "@/lib/research/student-forms";
import { ratingMaximum } from "@/lib/research/questionnaire-source";
import { scoreProposalQuestionnaire } from "@/lib/research/questionnaire-scoring";
import type { StudentResearchResponse } from "@/server/repositories/student-research-forms";

/** Immutable membership prevents concurrent submissions or a page-size cap changing the export. */
export async function readResearchManifest<T extends { id: string }>(ids: string[], fetchBatch: (ids: string[]) => Promise<T[]>): Promise<T[]> {
  if (new Set(ids).size !== ids.length) throw new Error("Manifest ekspor berisi ID duplikat.");
  const all: T[] = [];
  for (let offset = 0; offset < ids.length; offset += 100) {
    const batch = ids.slice(offset, offset + 100);
    const rows = await fetchBatch(batch);
    const indexed = new Map(rows.map((row) => [row.id, row]));
    if (rows.length !== batch.length || indexed.size !== batch.length || batch.some((id) => !indexed.has(id))) {
      throw new Error("Ekspor tidak lengkap. Akses atau data berubah; ulangi unduhan.");
    }
    all.push(...batch.map((id) => indexed.get(id)!));
  }
  return all;
}
export function assertSubmittedResearchResponse(row: StudentResearchResponse) {
  if (row.status !== "submitted" || !row.submitted_at || !row.attested_at || !row.identity_snapshot ||
    row.withdrawn_at || !SUPPORTED_CONSENT_VERSIONS.some((version) => version === row.consent_version) || !row.consent_statement) {
    throw new Error("Hanya kiriman final dengan persetujuan beridentitas yang dapat diekspor.");
  }
}
export function researchCsvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  // Spreadsheet applications can trim whitespace/control characters before evaluating formulas.
  if (/^[\s\u0000-\u001f\u007f]*[=+@-]/u.test(text) || /^[\t\r\n]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}
export const STUDENT_RESEARCH_CSV_HEADERS = [
  "response_id", "form_id", "form_version", "form_title", "form_instructions", "submitted_at", "profile_id",
  "full_name", "identifier", "account_institution_id", "account_institution_name", "identity_provenance",
  "reported_university", "reported_faculty", "reported_program", "affiliation_provenance",
  "consent_version", "consent_statement", "attested_at", "question_id", "question_type", "question_required", "question_text", "answer",
  "audience", "system_key", "source_document", "source_sha256", "source_appendix", "source_purpose", "source_phase",
  "question_indicator", "question_source_paragraph", "question_source_item", "rating_maximum",
  "questionnaire_score", "questionnaire_maximum", "questionnaire_percentage", "response_category", "interpretation",
];
/** One uniform long-format row per question, including unanswered optional items. */
export function studentResearchCsv(rows: StudentResearchResponse[]): string {
  const lines = [STUDENT_RESEARCH_CSV_HEADERS.map(researchCsvCell).join(",")];
  for (const row of rows) {
    assertSubmittedResearchResponse(row);
    const identity = row.identity_snapshot!;
    const form = row.form_snapshot;
    const source = form.source_metadata;
    const score = scoreProposalQuestionnaire(row);
    for (const question of form.questions) {
      lines.push([
        row.id, row.form_id, form.version, form.title, form.instructions, row.submitted_at, identity.profile_id,
        identity.full_name, identity.identifier, identity.account_institution_id, identity.account_institution_name, identity.provenance,
        row.affiliation.university, row.affiliation.faculty, row.affiliation.program, row.affiliation.provenance,
        row.consent_version, row.consent_statement, row.attested_at, question.id, question.type, question.required, question.text,
        row.answers[question.id] ?? "",
        form.audience ?? "student", form.system_key ?? "", source?.document ?? "", source?.sha256 ?? "", source?.appendix ?? "", source?.purpose ?? "", source?.phase ?? "",
        question.indicator ?? "", question.sourceParagraph ?? "", question.sourceItem ?? "", question.type === "rating" ? ratingMaximum(question) : "",
        score?.total ?? "", score?.maximum ?? "", score?.percentage ?? "", score?.category ?? "", score?.interpretation ?? "",
      ].map(researchCsvCell).join(","));
    }
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}

/** Pseudonymization, not anonymity: free-text answers may still identify their author.
 * Codes identify a submission, not a verified unique person across instruments.
 */
export function researchAnalysisRecords(rows: StudentResearchResponse[]) {
  return rows.map((row) => {
    assertSubmittedResearchResponse(row);
    return {
      submission_code: `R-${row.id}`, submitted_at: row.submitted_at,
      form: row.form_snapshot,
      affiliation: row.affiliation,
      answers: row.answers,
      score: scoreProposalQuestionnaire(row),
      disclosure: "Kode kiriman, bukan identitas pribadi. Teks bebas dan kombinasi afiliasi perlu diperiksa kembali sebelum publikasi; ini bukan jaminan anonimitas.",
    };
  });
}

export function researchAnalysisCsv(rows: StudentResearchResponse[]): string {
  const headers = ["submission_code", "submitted_at", "form_title", "form_version", "audience", "system_key",
    "reported_university", "reported_faculty", "reported_program", "affiliation_provenance",
    "source_document", "source_sha256", "source_appendix", "source_purpose", "source_phase",
    "question_id", "question_text", "question_type", "question_required", "question_indicator", "question_source_paragraph", "question_source_item", "rating_maximum", "answer",
    "questionnaire_score", "questionnaire_maximum", "questionnaire_percentage", "response_category", "interpretation"];
  const lines = [headers.map(researchCsvCell).join(",")];
  for (const row of researchAnalysisRecords(rows)) {
    for (const question of row.form.questions) lines.push([
      row.submission_code, row.submitted_at, row.form.title, row.form.version, row.form.audience ?? "student", row.form.system_key ?? "",
      row.affiliation.university, row.affiliation.faculty, row.affiliation.program, row.affiliation.provenance,
      row.form.source_metadata?.document ?? "", row.form.source_metadata?.sha256 ?? "", row.form.source_metadata?.appendix ?? "", row.form.source_metadata?.purpose ?? "", row.form.source_metadata?.phase ?? "",
      question.id, question.text, question.type, question.required, question.indicator ?? "", question.sourceParagraph ?? "", question.sourceItem ?? "", question.type === "rating" ? ratingMaximum(question) : "", row.answers[question.id] ?? "",
      row.score?.total ?? "", row.score?.maximum ?? "", row.score?.percentage ?? "", row.score?.category ?? "", row.score?.interpretation ?? "",
    ].map(researchCsvCell).join(","));
  }
  return `\uFEFF${lines.join("\r\n")}\r\n`;
}