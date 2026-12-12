/** @format */
// @vitest-environment node
import { inflateRawSync } from "node:zlib";
import { PDFDocument } from "pdf-lib";
import { describe, expect, it } from "vitest";
import { PROPOSAL_QUESTIONNAIRES } from "@/lib/research/proposal-questionnaires";
import { buildStudentArchive, campusNames, safeName, type ArchiveCtSheet } from "@/lib/research/student-archive";
import { researchTestResponse } from "./student-research-forms-fixtures";

function response(id: string, profileId: string, nim: string, name: string, university: string, index = 0) {
  const definition = PROPOSAL_QUESTIONNAIRES[index]!;
  const row = researchTestResponse();
  row.id = id;
  row.identity_snapshot = { ...row.identity_snapshot!, profile_id: profileId, identifier: nim, full_name: name };
  row.affiliation = { ...row.affiliation, university };
  row.form_snapshot = { form_id: row.form_id, version: 1, title: definition.title, instructions: definition.instructions,
    questions: definition.questions, audience: definition.audience, system_key: definition.systemKey, source_metadata: definition.sourceMetadata };
  row.answers = Object.fromEntries(definition.questions.filter((q) => q.type === "rating").map((q) => [q.id, 4]));
  return row;
}

function unzip(buffer: Buffer): Map<string, Buffer> {
  const files = new Map<string, Buffer>();
  let offset = 0;
  while (buffer.readUInt32LE(offset) === 0x04034b50) {
    const size = buffer.readUInt32LE(offset + 18);
    const nameLength = buffer.readUInt16LE(offset + 26);
    const name = buffer.toString("utf8", offset + 30, offset + 30 + nameLength);
    const start = offset + 30 + nameLength;
    files.set(name, inflateRawSync(buffer.subarray(start, start + size)));
    offset = start + size;
  }
  return files;
}

const sheet = (set: "A" | "B", studentId: string, nim: string, name: string): ArchiveCtSheet => ({
  sheetCode: `${set}-ABC123`, testSet: set, studyGroup: "eksperimen", answers: { "1": "Jawaban ≥ argumen\nbaris dua" },
  submittedAt: "2026-12-10T02:00:00Z", studentId, fullName: name, identifier: nim,
});

describe("student PDF archive", () => {
  it("groups PDFs per campus and per NIM, with pretest/posttest beside questionnaires", async () => {
    const { zip, files } = await buildStudentArchive(
      [
        response("00000000-0000-4000-8000-000000000001", "p1", "105191100001", "Ani", "Universitas Muhammadiyah Makassar"),
        response("00000000-0000-4000-8000-000000000002", "p1", "105191100001", "Ani", "universitas  muhammadiyah makassar", 1),
        response("00000000-0000-4000-8000-000000000003", "p2", "220001", "Budi/Andi", "Universitas Negeri Makassar"),
      ],
      [sheet("A", "p1", "105191100001", "Ani"), sheet("B", "p1", "105191100001", "Ani"), sheet("A", "p3", "330003", "Cici")],
    );
    expect(files).toEqual([
      "Hasil Validator Mahasiswa/Kampus tidak diisi/330003 - Cici/Pretest (Perangkat A).pdf",
      "Hasil Validator Mahasiswa/Universitas Muhammadiyah Makassar/105191100001 - Ani/Angket Analisis Kebutuhan Mahasiswa.pdf",
      "Hasil Validator Mahasiswa/Universitas Muhammadiyah Makassar/105191100001 - Ani/Angket Respons Mahasiswa.pdf",
      "Hasil Validator Mahasiswa/Universitas Muhammadiyah Makassar/105191100001 - Ani/Posttest (Perangkat B).pdf",
      "Hasil Validator Mahasiswa/Universitas Muhammadiyah Makassar/105191100001 - Ani/Pretest (Perangkat A).pdf",
      "Hasil Validator Mahasiswa/Universitas Negeri Makassar/220001 - Budi Andi/Angket Analisis Kebutuhan Mahasiswa.pdf",
    ]);
    const entries = unzip(zip);
    for (const [, data] of entries) {
      const doc = await PDFDocument.load(data);
      expect(doc.getPageCount()).toBeGreaterThan(0);
    }
  });

  it("excludes lecturer questionnaires", async () => {
    const lecturer = response("00000000-0000-4000-8000-000000000009", "p9", "999", "Dosen", "Kampus", 2);
    const { files } = await buildStudentArchive([lecturer], []);
    expect(files).toEqual([]);
  });

  it("normalises campus spelling and unsafe file names", () => {
    expect(campusNames(["Unismuh", "UNISMUH", "Unismuh"]).get("unismuh")).toBe("Unismuh");
    const real = campusNames(["Universitas Muhammadiyah Makassar", "Universitas Muhammadiyah Makassar", "UNIVERSITAS MUHAMADIYAH MAKASSAR",
      "Universitas Muhammadiaya Makassar", "Muhammadiyah makkasar", "universitas Muhammadyah makassar", "Universitas Muhammadiyah Bone", "Universitas Negeri Makassar"]);
    for (const typo of ["universitas muhamadiyah makassar", "universitas muhammadiaya makassar", "muhammadiyah makkasar", "universitas muhammadyah makassar"]) {
      expect(real.get(typo)).toBe("Universitas Muhammadiyah Makassar");
    }
    expect(real.get("universitas muhammadiyah bone")).toBe("Universitas Muhammadiyah Bone");
    expect(real.get("universitas negeri makassar")).toBe("Universitas Negeri Makassar");
    expect(safeName('a/b:c*?"<>|. ', "x")).toBe("a b c");
    expect(safeName("   ", "Tanpa NIM")).toBe("Tanpa NIM");
  });
});
