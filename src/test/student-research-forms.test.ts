/** @format */
import { describe, expect, it, vi } from "vitest";
import { parseQuestionLines, questionLines, researchQuestionsSchema, validateResearchResponse } from "@/lib/research/student-forms";
import { readResearchManifest, researchCsvCell, studentResearchCsv, STUDENT_RESEARCH_CSV_HEADERS } from "@/lib/research/student-forms-export";
import { researchTestForm, researchTestResponse } from "./student-research-forms-fixtures";

// Small strict RFC4180 reader for asserting uniform columns including embedded newlines.
function parseCsv(csv: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ""; let quoted = false;
  const input = csv.replace(/^\uFEFF/, "");
  for (let i = 0; i < input.length; i++) {
    const c = input[i]!;
    if (c === '"') {
      if (quoted && input[i + 1] === '"') { cell += '"'; i++; } else quoted = !quoted;
    } else if (!quoted && c === ",") { row.push(cell); cell = ""; }
    else if (!quoted && c === "\r" && input[i + 1] === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; i++; }
    else cell += c;
  }
  expect(quoted).toBe(false);
  return rows;
}
describe("student questionnaire validation", () => {
  it("round trips required/optional rating/text questions without expert sheets", () => {
    expect(parseQuestionLines(questionLines(researchTestForm.questions))).toEqual(researchTestForm.questions);
    expect(() => parseQuestionLines("A | wajib | ahli")).toThrow();
    expect(() => parseQuestionLines("rating | wajib | ")).toThrow();
    expect(() => parseQuestionLines("")).toThrow();
    expect(() => parseQuestionLines(Array.from({ length: 101 }, () => "text | wajib | Teks").join("\n"))).toThrow();
    expect(researchQuestionsSchema.safeParse([researchTestForm.questions[0], researchTestForm.questions[0]]).success).toBe(false);
  });
  it("permits incomplete drafts without consent, but requires all required answers and affiliation at finalization", () => {
    const empty = { university: "", faculty: "", program: "", provenance: "respondent_reported" };
    expect(validateResearchResponse(researchTestForm.questions, {}, empty, false, false).answers).toEqual({});
    const row = researchTestResponse();
    expect(() => validateResearchResponse(researchTestForm.questions, row.answers, row.affiliation, true, false)).toThrow(/Persetujuan/);
    expect(() => validateResearchResponse(researchTestForm.questions, { q1: 4 }, row.affiliation, true, true)).toThrow(/wajib/);
    expect(() => validateResearchResponse(researchTestForm.questions, { q1: 4, q2: " \n\t " }, row.affiliation, true, true)).toThrow(/wajib/);
    expect(() => validateResearchResponse(researchTestForm.questions, row.answers, empty, true, true)).toThrow(/Universitas/);
    expect(validateResearchResponse(researchTestForm.questions, row.answers, row.affiliation, true, true).affiliation.university).toBe("Universitas Asal Berbeda");
  });
  it.each([0, 5, 1.5, "4", null])("rejects invalid rating %s even in drafts", (rating) => {
    expect(() => validateResearchResponse(researchTestForm.questions, { q1: rating }, researchTestResponse().affiliation, false, false)).toThrow();
  });
  it("rejects unknown answer IDs, incorrect types and excessive text", () => {
    const affiliation = researchTestResponse().affiliation;
    for (const answers of [{ q99: 1 }, { q2: 3 }, { q2: "a".repeat(5001) }]) {
      expect(() => validateResearchResponse(researchTestForm.questions, answers, affiliation, false, false)).toThrow();
    }
  });
});
describe("complete research export", () => {
  it("reads 2507 stable members in bounded pages, restores order, and does not include late arrivals", async () => {
    const ids = Array.from({ length: 2507 }, (_, i) => String(i));
    const fetch = vi.fn(async (batch: string[]) => batch.toReversed().map((id) => ({ id, text: `Answer ${id}` })));
    const rows = await readResearchManifest(ids, fetch);
    expect(rows.map((row) => row.id)).toEqual(ids);
    expect(rows.at(-1)?.text).toBe("Answer 2506");
    expect(fetch).toHaveBeenCalledTimes(26);
    expect(fetch.mock.calls.every(([batch]) => batch.length <= 100)).toBe(true);
  });
  it("fails closed on missing, duplicate or unexpected IDs and propagates page errors", async () => {
    await expect(readResearchManifest(["1", "1"], async () => [])).rejects.toThrow(/duplikat/);
    await expect(readResearchManifest(["1", "2"], async () => [{ id: "1" }])).rejects.toThrow(/tidak lengkap/);
    await expect(readResearchManifest(["1", "2"], async () => [{ id: "1" }, { id: "1" }])).rejects.toThrow(/tidak lengkap/);
    await expect(readResearchManifest(["1"], async () => [{ id: "late" }])).rejects.toThrow(/tidak lengkap/);
    await expect(readResearchManifest(["1"], async () => { throw new Error("database unavailable"); })).rejects.toThrow("database unavailable");
  });
  it("produces one uniform header and ALL questions/answers, including optional blanks and different schemas", () => {
    const first = researchTestResponse();
    const second = researchTestResponse();
    second.form_snapshot = { ...second.form_snapshot, title: "Autre formulaire", questions: [{ id: "q1", type: "text", text: "Teks berbeda", required: true }] };
    second.answers = { q1: "Jawaban kedua" };
    const rows = parseCsv(studentResearchCsv([first, second]));
    expect(rows[0]).toEqual(STUDENT_RESEARCH_CSV_HEADERS);
    expect(rows).toHaveLength(5);
    expect(rows.every((row) => row.length === STUDENT_RESEARCH_CSV_HEADERS.length)).toBe(true);
    const column = (name: string) => STUDENT_RESEARCH_CSV_HEADERS.indexOf(name);
    expect(rows[2]?.[column("answer")]).toBe(first.answers.q2);
    expect(rows[3]?.[column("question_text")]).toBe("Saran tambahan");
    expect(rows[3]?.[column("answer")]).toBe("");
    expect(rows[4]?.[column("question_text")]).toBe("Teks berbeda");
    expect(rows[1]?.[column("reported_university")]).toBe("Universitas Asal Berbeda");
    expect(rows[1]?.[column("account_institution_name")]).toBe("Institusi Akun");
    expect(rows[1]?.[column("identifier")]).toBe("0000123");
    expect(parseCsv(studentResearchCsv([]))).toEqual([STUDENT_RESEARCH_CSV_HEADERS]);
  });
  it.each(["=1+1", "  =HYPERLINK(1)", "\t+1", "\r@SUM(1)", " \n -1", "\u00a0=1", "\u0000=1"])('neutralizes spreadsheet formula %j', (text) => {
    expect(researchCsvCell(text).startsWith('"\'')).toBe(true);
  });
  it("rejects drafts and absent consent rather than silently dropping rows", () => {
    expect(() => studentResearchCsv([{ ...researchTestResponse(), status: "draft" }])).toThrow();
    expect(() => studentResearchCsv([{ ...researchTestResponse(), consent_version: null }])).toThrow();
  });
});