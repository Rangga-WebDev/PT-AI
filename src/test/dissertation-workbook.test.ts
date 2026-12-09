/** @format */
// @vitest-environment node
import { inflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { PROPOSAL_QUESTIONNAIRES } from "@/lib/research/proposal-questionnaires";
import { dissertationWorkbook } from "@/lib/research/dissertation-workbook";
import { buildXlsx } from "@/lib/research/xlsx";
import { researchTestResponse } from "./student-research-forms-fixtures";

function proposalResponse(index: number, value: number, id: string) {
  const definition = PROPOSAL_QUESTIONNAIRES[index]!;
  const response = researchTestResponse();
  response.id = id;
  response.form_snapshot = {
    form_id: response.form_id, version: 1, title: definition.title, instructions: definition.instructions,
    questions: definition.questions, audience: definition.audience, system_key: definition.systemKey, source_metadata: definition.sourceMetadata,
  };
  response.answers = Object.fromEntries(definition.questions.filter((q) => q.type === "rating").map((q) => [q.id, value]));
  return response;
}

/** Membaca entri ZIP dari berkas XLSX untuk memeriksa isinya. */
function unzip(buffer: Buffer): Record<string, string> {
  const files: Record<string, string> = {};
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const size = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const name = buffer.toString("utf8", offset + 30, offset + 30 + nameLength);
    const start = offset + 30 + nameLength;
    files[name] = inflateRawSync(buffer.subarray(start, start + size)).toString("utf8");
    offset = start + size;
  }
  return files;
}

describe("dissertation workbook", () => {
  const rows = [
    proposalResponse(1, 5, "00000000-0000-4000-8000-000000000001"),
    proposalResponse(1, 3, "00000000-0000-4000-8000-000000000002"),
    researchTestResponse(),
  ];

  it("tabulates each respondent and recaps items with P = X/Y × 100%", () => {
    const sheets = dissertationWorkbook(rows, "identified", "2026-12-09");
    const names = sheets.map((s) => s.name);
    expect(names).toEqual(["Keterangan", "Data Kebutuhan Mhs", "Rekap Kebutuhan Mhs", "Data Respons Mhs", "Rekap Respons Mhs", "Data Respons Dosen", "Rekap Respons Dosen", "Semua jawaban"]);
    const data = sheets.find((s) => s.name === "Data Respons Mhs")!;
    expect(data.rows).toHaveLength(3);
    expect(data.rows[0]).toEqual(expect.arrayContaining(["Nama", "NIM/NIDN", "B1", "B10", "% Kognitif", "Skor (X)", "Persentase (%)", "Kategori"]));
    const header = data.rows[0]!;
    expect(data.rows[1]![header.indexOf("Persentase (%)")]).toBe(100);
    expect(data.rows[2]![header.indexOf("Persentase (%)")]).toBe(60);
    expect(data.rows[2]![header.indexOf("Kategori")]).toBe("Cukup praktis");
    const recap = sheets.find((s) => s.name === "Rekap Respons Mhs")!;
    const total = recap.rows.find((r) => r[0] === "TOTAL")!;
    // X = 10×5 + 10×3 = 80, Y = 2 × 50 = 100.
    expect(total).toEqual(expect.arrayContaining([80, 100, 80, "Praktis"]));
    expect(recap.rows.some((r) => r[0] === "Indikator" && r[1] === "Afektif")).toBe(true);
    const all = sheets.find((s) => s.name === "Semua jawaban")!;
    expect(all.rows.length).toBe(1 + 11 + 11 + researchTestResponse().form_snapshot.questions.length);
  });

  it("removes names and identifiers in the pseudonymised workbook", () => {
    const text = JSON.stringify(dissertationWorkbook(rows, "analysis", "2026-12-09"));
    expect(text).not.toContain("Mahasiswa Uji");
    expect(text).not.toContain("0000123");
    expect(text).toContain("R-00000000-0000-4000-8000-000000000001");
  });

  it("writes a valid XLSX package with escaped text and no formulas", () => {
    const files = unzip(buildXlsx([{ name: "Data/1", header: true, rows: [["Nama", "Skor"], ["=HYPERLINK(\"x\") & <b>", 80.5]] }]));
    expect(Object.keys(files)).toEqual(expect.arrayContaining(["[Content_Types].xml", "xl/workbook.xml", "xl/worksheets/sheet1.xml", "xl/styles.xml"]));
    expect(files["xl/workbook.xml"]).toContain('name="Data 1"');
    const sheet = files["xl/worksheets/sheet1.xml"]!;
    expect(sheet).toContain("=HYPERLINK(&quot;x&quot;) &amp; &lt;b&gt;");
    expect(sheet).not.toContain("<f>");
    expect(sheet).toContain("<v>80.5</v>");
  });
});
