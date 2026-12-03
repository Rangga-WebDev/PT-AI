/** @format */
// @vitest-environment node
import { describe, expect, it } from "vitest";
import { ITEMS, PASSAGES } from "@/lib/research/critical-thinking-test";
import { sheetItems, VALIDATION_SHEETS } from "@/lib/research/expert-validation";
import { researchRecapCsv, researchRecapJson } from "@/lib/research/recap-export";
import { parseCsv, recapFixture } from "./research-recap-fixtures";

describe("research recap complete exports", () => {
  it.each(["A", "B"] as const)("exports exactly 12 original %s questions/answers, including blanks and item marks", (testSet) => {
    const recap = recapFixture();
    const student = recap.students[0]!;
    student.testSet = testSet;
    const [header, ...rows] = parseCsv(researchRecapCsv(recap, "students"));
    const cell = (row: string[], key: string) => row[header!.indexOf(key)];
    expect(rows).toHaveLength(12);
    expect(new Set(header).size).toBe(header!.length);
    expect(header).not.toContain("nama_validator");
    for (const [index, item] of ITEMS.entries()) {
      const row = rows[index]!;
      expect(row).toHaveLength(header!.length);
      expect(cell(row, "nomor_butir")).toBe(String(item.no));
      expect(cell(row, "pertanyaan")).toBe(item.prompt[testSet]);
      expect(cell(row, "teks_wacana")).toBe(PASSAGES.find((p) => p.no === item.passage)!.text[testSet]);
      expect(cell(row, "jawaban")).toBe(student.answers[String(item.no)] ?? "");
      expect(cell(row, "penilai1_u4")).toBe("true");
      expect(cell(row, "penilai2_u4")).toBe("false");
      expect(cell(row, "penilai1_skor_butir")).toBe("4");
      expect(cell(row, "penilai2_skor_butir")).toBe("2");
      expect(cell(row, "penilai1_tidak_menjawab")).toBe("false");
      expect(cell(row, "penilai1_kode_k")).toBe("false");
      expect(cell(row, "nilai_akhir_0_100")).toBe("100");
      expect(cell(row, "sumber_nilai_akhir")).toBe("rater1");
      expect(cell(row, "universitas_akun")).toBe(student.accountUniversity);
      expect(cell(row, "sumber_universitas")).toBe("account");
      expect(cell(row, "program_studi_profil")).toBe(student.studyProgram);
      expect(cell(row, "fakultas_profil")).toBe(student.faculty);
    }
  });

  it("keeps all expert A–E items and scores in one uniform CSV, not means alone", () => {
    const recap = recapFixture();
    recap.validators = VALIDATION_SHEETS.map((sheet) => ({
      ...recap.validators[0]!, id: `validation-${sheet.key}`, sheet: sheet.key,
      scores: Object.fromEntries(sheetItems(sheet).map((item, index) => [item.code, index % 4 + 1])),
    }));
    const [header, ...rows] = parseCsv(researchRecapCsv(recap, "experts"));
    const expected = VALIDATION_SHEETS.flatMap(sheetItems);
    expect(rows).toHaveLength(expected.length);
    expect(header).not.toContain("nim");
    for (const [index, item] of expected.entries()) {
      const row = rows[index]!;
      expect(row).toHaveLength(header!.length);
      expect(row[header!.indexOf("kode_butir")]).toBe(item.code);
      expect(row[header!.indexOf("pertanyaan")]).toBe(item.text);
      const sheet = recap.validators.find((v) => v.sheet === item.code[0])!;
      expect(row[header!.indexOf("skor_butir")]).toBe(String(sheet.scores[item.code]));
    }
  });

  it("exports every optional/missing expert mark as blank rather than zero", () => {
    const [header, ...rows] = parseCsv(researchRecapCsv(recapFixture(), "experts"));
    expect(rows).toHaveLength(18);
    expect(rows[1]![header!.indexOf("skor_butir")]).toBe("");
    expect(rows[17]![header!.indexOf("skor_butir")]).toBe("4");
  });

  it.each(["=1+1", "+SUM(1)", "-1+2", "@SUM(1)", "   =1+1", " \t+1", "\ttext", "\rtext", "\ntext", "\u00a0@SUM(1)", "\uFEFF-1", "\u0000 =1"])("neutralizes formula/control prefixes in all string cells: %j", (value) => {
    const recap = recapFixture();
    const student = recap.students[0]!;
    student.studentName = value; student.identifier = value; student.accountUniversity = value;
    student.answers["1"] = value; student.rater1!.note = value;
    const [header, row] = parseCsv(researchRecapCsv(recap, "students"));
    for (const key of ["nama", "nim", "universitas_akun", "jawaban", "penilai1_catatan"]) {
      expect(row![header!.indexOf(key)]).toBe(`'${value}`);
    }
    recap.validators[0]!.suggestions = value;
    const [expertHeader, expertRow] = parseCsv(researchRecapCsv(recap, "experts"));
    expect(expertRow![expertHeader!.indexOf("saran")]).toBe(`'${value}`);
    // JSON is not a spreadsheet: no changes to genuine answer content.
    expect(researchRecapJson(recap).students![0]!.items[0]!.answer).toBe(value);
  });

  it("distinguishes missing raters from zero, retains K codes and all raw marks in JSON", () => {
    const recap = recapFixture();
    recap.students[0]!.rater1 = null;
    recap.students[0]!.finalGrade = null;
    const json = researchRecapJson(recap);
    expect(json).toMatchObject({ finalGradeSource: "rater1", secondaryRaterPurpose: "reliability_only", universitySource: "account", academicSource: "profile" });
    expect(json.students![0]!.items).toHaveLength(12);
    expect(json.students![0]!.items[11]).toMatchObject({ answer: "", rater1: null, rater2: { score: 2 } });
    expect(json.students![0]!.rater2!.marks).toEqual(recap.students[0]!.rater2!.marks);
    expect(json.validators![0]!.items).toHaveLength(18);
    expect(json.validators![0]!.items[1]!.score).toBeNull();
    expect(JSON.stringify(json)).not.toContain("adjudication");
    const [header, row] = parseCsv(researchRecapCsv(recap, "students"));
    for (const key of ["penilai1_u1", "penilai1_skor_butir", "penilai1_tidak_menjawab", "nilai_akhir_0_100"]) {
      expect(row![header!.indexOf(key)]).toBe("");
    }
  });

  it("can export a single JSON dataset and keeps a header for empty CSV datasets", () => {
    const recap = recapFixture();
    expect(researchRecapJson(recap, "students")).not.toHaveProperty("validators");
    expect(researchRecapJson(recap, "experts")).not.toHaveProperty("students");
    for (const type of ["students", "experts"] as const) {
      const rows = parseCsv(researchRecapCsv({ ...recap, students: [], validators: [] }, type));
      expect(rows).toHaveLength(1);
      expect(rows[0]![0]).toBe("instrumen");
    }
  });

  it("exports 1001 students and all 12012 answer rows without limiting either CSV or JSON", () => {
    const recap = recapFixture();
    recap.students = Array.from({ length: 1001 }, (_, index) => ({ ...recap.students[0]!, id: `response-${index}` }));
    const [header, ...rows] = parseCsv(researchRecapCsv(recap, "students"));
    expect(rows).toHaveLength(1001 * 12);
    expect(rows.at(-1)![header!.indexOf("respons_id")]).toBe("response-1000");
    expect(rows.at(-1)![header!.indexOf("nomor_butir")]).toBe("12");
    expect(researchRecapJson(recap).students).toHaveLength(1001);
  });
});