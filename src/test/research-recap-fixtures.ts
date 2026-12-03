/** @format */
import { ITEMS, scoreSheet, type SheetMarks } from "@/lib/research/critical-thinking-test";
import type { RaterRecap, ResearchRecap } from "@/server/repositories/research-recap";

export function makeMarks(count = 4, blank = false): SheetMarks {
  return Object.fromEntries(ITEMS.map((item) => [String(item.no), {
    u: [count >= 1, count >= 2, count >= 3, count >= 4], blank,
  }]));
}

export function raterFixture(no = 1, marks = makeMarks()): RaterRecap {
  const scored = scoreSheet(marks);
  return {
    id: `rating-${no}`, score: scored.total, grade: scored.grade,
    rater: `Penilai ${no}`, account: `Dosen ${no} (NIDN-${no})`, accountId: `lecturer-${no}`,
    note: `Catatan ${no}`, marks, itemScores: scored.items, kCodes: scored.kCodes,
  };
}

export function recapFixture(): ResearchRecap {
  return {
    openSet: "AB",
    students: [{
      id: "response-1", studentId: "student-1", studentName: "Mahasiswa Satu", identifier: "00123",
      accountUniversity: "Universitas Akun", accountUniversityId: "org-1", universitySource: "account",
      studyProgram: "Program Profil", faculty: "Fakultas Profil", academicSource: "profile",
      className: "Kelas A (A)", group: "uji coba", testSet: "A", sheetCode: "A-1",
      submittedAt: "2026-12-01T10:00:00Z", answers: { "1": "Jawaban lengkap, dengan koma\ndan baris baru serta \"kutipan\"." },
      rater1: raterFixture(), rater2: raterFixture(2, makeMarks(2)), finalGrade: 100,
    }],
    validators: [{
      id: "validation-1", validatorName: "Ahli Satu", position: "Dosen", institution: "Institusi ahli",
      sheet: "A", validatedOn: "2026-12-01", mean: 3, conclusion: "Revisi kecil", suggestions: "Saran lengkap",
      enteredBy: "Admin (ADM)", enteredById: "admin-1", scores: { A1: 2, A18: 4 },
    }],
  };
}

/** Parser CSV kecil untuk assertion sel: mempertahankan koma, kutip, dan multiline. */
export function parseCsv(csv: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const text = csv.replace(/^\uFEFF/, "");
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '"') {
      if (quoted && text[i + 1] === '"') { cell += '"'; i++; }
      else quoted = !quoted;
    } else if (ch === "," && !quoted) {
      row.push(cell); cell = "";
    } else if (ch === "\r" && text[i + 1] === "\n" && !quoted) {
      row.push(cell); rows.push(row); row = []; cell = ""; i++;
    } else cell += ch;
  }
  if (row.length || cell) rows.push([...row, cell]);
  return rows;
}