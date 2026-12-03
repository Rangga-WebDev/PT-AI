/** @format */
// @vitest-environment node
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { PROPOSAL_QUESTIONNAIRES, PROPOSAL_SHA256 } from "@/lib/research/proposal-questionnaires";
import { LIKERT_FIVE_LABELS, ratingLabels } from "@/lib/research/questionnaire-source";
import { practicalityCategory, scoreProposalQuestionnaire } from "@/lib/research/questionnaire-scoring";
import { researchQuestionsSchema, researchSnapshotSchema, validateResearchResponse } from "@/lib/research/student-forms";
import { researchAnalysisCsv, researchAnalysisRecords, studentResearchCsv } from "@/lib/research/student-forms-export";
import { researchTestForm, researchTestResponse } from "./student-research-forms-fixtures";

function proposalResponse(index = 1, value = 5) {
  const definition = PROPOSAL_QUESTIONNAIRES[index]!;
  const response = researchTestResponse();
  response.form_snapshot = {
    form_id: response.form_id, version: 1, title: definition.title, instructions: definition.instructions,
    questions: definition.questions, audience: definition.audience, system_key: definition.systemKey, source_metadata: definition.sourceMetadata,
  };
  response.answers = Object.fromEntries(definition.questions.filter((q) => q.type === "rating").map((q) => [q.id, value]));
  return response;
}

describe("proposal transcription contract", () => {
  it("keeps database and application definitions byte-for-byte equal in content", () => {
    const sql = readFileSync("supabase/migrations/20261203100055_proposal_aligned_questionnaires.sql", "utf8");
    const payload = sql.match(/\$proposal\$([\s\S]+?)\$proposal\$/)?.[1];
    expect(payload).toBeDefined();
    expect(JSON.parse(payload!)).toEqual(PROPOSAL_QUESTIONNAIRES.map(({ systemKey, sourceMetadata, ...definition }) => ({ ...definition, system_key: systemKey, source_metadata: sourceMetadata })));
  });
  it("contains two different student purposes and a separate lecturer instrument", () => {
    expect(PROPOSAL_QUESTIONNAIRES.map((q) => [q.audience, q.sourceMetadata.appendix, q.sourceMetadata.ratedItems])).toEqual([
      ["student", "11", 10], ["student", "9", 10], ["lecturer", "8", 11],
    ]);
    expect(PROPOSAL_QUESTIONNAIRES.every((q) => q.sourceMetadata.sha256 === PROPOSAL_SHA256)).toBe(true);
    expect(PROPOSAL_QUESTIONNAIRES.every((q) => q.sourceMetadata.validationStatus === "transcribed_from_proposal_not_empirical_validation")).toBe(true);
  });
  it("preserves every source paragraph, indicator, item number and scale in the snapshot", () => {
    for (let index = 0; index < 3; index++) {
      const response = proposalResponse(index);
      expect(researchSnapshotSchema.parse(response.form_snapshot)).toEqual(response.form_snapshot);
      expect(response.form_snapshot.questions.filter((q) => q.type === "rating").every((q) => q.required && q.ratingMax === 5 && q.sourceParagraph && q.sourceItem)).toBe(true);
    }
    expect(PROPOSAL_QUESTIONNAIRES[1]!.questions.filter((q) => q.type === "rating").map((q) => q.indicator)).toEqual([
      "Kognitif", "Kognitif", "Kognitif", "Kognitif", "Afektif", "Afektif", "Afektif", "Konatif", "Konatif", "Konatif",
    ]);
  });
  it("uses the proposal's neutral midpoint only for five-point items", () => {
    expect(LIKERT_FIVE_LABELS[2]).toBe("Ragu-ragu");
    expect(ratingLabels({ ratingMax: 5 })).toHaveLength(5);
    expect(ratingLabels({})).toEqual(["Sangat tidak setuju", "Tidak setuju", "Setuju", "Sangat setuju"]);
    expect(researchQuestionsSchema.safeParse([{ ...researchTestForm.questions[0], ratingMax: 6 }]).success).toBe(false);
    expect(researchQuestionsSchema.safeParse([{ ...researchTestForm.questions[1], ratingMax: 5 }]).success).toBe(false);
  });
  it("accepts 5 on new instruments but rejects it on historical four-point questions", () => {
    const row = proposalResponse();
    expect(() => validateResearchResponse(row.form_snapshot.questions, row.answers, row.affiliation, true, true)).not.toThrow();
    expect(() => validateResearchResponse(researchTestForm.questions, { q1: 5, q2: "Original answer" }, row.affiliation, true, true)).toThrow(/1–4/);
    for (const value of [0, 6, 1.5, "5"]) expect(() => validateResearchResponse(row.form_snapshot.questions, { ...row.answers, q1: value }, row.affiliation, true, true)).toThrow();
  });
});

describe("proposal scoring without manufactured findings", () => {
  it("scores 10 student items /50 with 20/15/15 dimension maxima, excluding suggestions", () => {
    const row = proposalResponse(); row.answers.q11 = "Saran yang panjang tidak menambah skor.";
    const result = scoreProposalQuestionnaire(row)!;
    expect(result).toMatchObject({ total: 50, maximum: 50, percentage: 100, category: "Sangat praktis", meetsResponseThreshold: true });
    expect(result.dimensions.map((x) => [x.label, x.maximum])).toEqual([["Kognitif", 20], ["Afektif", 15], ["Konatif", 15]]);
  });
  it("scores lecturer responses /55, not /50 or /44", () => {
    expect(scoreProposalQuestionnaire(proposalResponse(2, 4))).toMatchObject({ total: 44, maximum: 55, percentage: 80, category: "Praktis" });
  });
  it("does not give needs a practicality category or academic score", () => {
    expect(scoreProposalQuestionnaire(proposalResponse(0, 4))).toMatchObject({ total: 40, maximum: 50, percentage: 80, category: null, meetsResponseThreshold: null, purpose: "student_needs" });
  });
  it.each([[0, "Tidak praktis"], [20.999, "Tidak praktis"], [21, "Kurang praktis"], [41, "Cukup praktis"], [60.999, "Cukup praktis"], [61, "Praktis"], [80.999, "Praktis"], [81, "Sangat praktis"], [100, "Sangat praktis"]])("does not round across category threshold %s", (score, category) => {
    expect(practicalityCategory(Number(score))).toBe(category);
  });
  it("refuses draft, withdrawn, generic, tampered, or incomplete interpretations", () => {
    expect(scoreProposalQuestionnaire(researchTestResponse())).toBeNull();
    const draft = proposalResponse(); draft.status = "draft";
    expect(scoreProposalQuestionnaire(draft)).toBeNull();
    const withdrawn = proposalResponse(); withdrawn.withdrawn_at = "2026-12-03T05:00:00Z";
    expect(scoreProposalQuestionnaire(withdrawn)).toBeNull();
    const incomplete = proposalResponse(); delete incomplete.answers.q1;
    expect(scoreProposalQuestionnaire(incomplete)).toMatchObject({ complete: false, percentage: null, category: null, maximum: 50 });
    const tampered = proposalResponse(); tampered.form_snapshot = structuredClone(tampered.form_snapshot); tampered.form_snapshot.questions[0]!.text = "Different instrument";
    expect(scoreProposalQuestionnaire(tampered)).toBeNull();
  });
});

describe("ethical full exports", () => {
  it("includes original source, dimension, scale and all answers in identified CSV", () => {
    const csv = studentResearchCsv([proposalResponse()]);
    expect(csv).toContain(PROPOSAL_SHA256); expect(csv).toContain('"Kognitif"'); expect(csv).toContain('"P2042"');
    expect(csv).toContain('"questionnaire_maximum"'); expect(csv.split("\r\n")).toHaveLength(13);
  });
  it("separates pseudonymized analysis from the identified administrative export", () => {
    const row = proposalResponse(); const analysis = researchAnalysisRecords([row]);
    const json = JSON.stringify(analysis); const csv = researchAnalysisCsv([row]);
    for (const text of [row.identity_snapshot!.full_name, row.identity_snapshot!.identifier, row.student_id, '"profile_id"', '"full_name"']) {
      expect(json).not.toContain(text); expect(csv).not.toContain(text);
    }
    expect(analysis[0]?.answers).toEqual(row.answers);
    expect(analysis[0]?.score?.maximum).toBe(50);
    expect(analysis[0]?.affiliation.university).toBe(row.affiliation.university);
  });
  it("retains historical consent v1 and does not export withdrawn data under either version", () => {
    const old = researchTestResponse(); old.consent_version = "identified-export-v1";
    expect(() => studentResearchCsv([old])).not.toThrow();
    for (const row of [old, proposalResponse()]) {
      row.withdrawn_at = "2026-12-03T05:00:00Z";
      expect(() => studentResearchCsv([row])).toThrow();
      expect(() => researchAnalysisRecords([row])).toThrow();
    }
  });
});