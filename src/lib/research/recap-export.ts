/** @format */

import { ITEMS, PASSAGES } from "@/lib/research/critical-thinking-test";
import { getSheet } from "@/lib/research/expert-validation";
import type { RaterRecap, ResearchRecap, StudentTestRecap, ValidatorRecap } from "@/server/repositories/research-recap";

export type RecapDataset = "students" | "experts";

/** Escape setiap sel, termasuk formula yang disamarkan dengan whitespace/control. */
function csvCell(value: unknown): string {
  let text = value === null || value === undefined ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+\-@]/u.test(text) || /^[\t\r\n]/u.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
}

function toCsv(header: string[], rows: unknown[][]): string {
  return `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}

function itemRating(rater: RaterRecap | null, no: number) {
  return rater ? {
    mark: rater.marks[String(no)] ?? null,
    score: rater.itemScores[no] ?? null,
    kCode: rater.kCodes.includes(no),
  } : null;
}

function studentItems(student: StudentTestRecap) {
  return ITEMS.map((item) => {
    const passage = PASSAGES.find((p) => p.no === item.passage)!;
    return {
      no: item.no,
      skill: item.skill,
      passage: {
        no: passage.no,
        title: passage.title[student.testSet],
        text: passage.text[student.testSet],
        glossary: passage.glossary?.[student.testSet] ?? null,
      },
      // Naskah asli, dipilih berdasarkan A/B, tidak disalin atau diparafrasekan.
      question: item.prompt[student.testSet],
      answer: student.answers[String(item.no)] ?? "",
      rater1: itemRating(student.rater1, item.no),
      rater2: itemRating(student.rater2, item.no),
    };
  });
}

function expertItems(validator: ValidatorRecap) {
  const sheet = getSheet(validator.sheet);
  if (!sheet) throw new Error("Lembar validasi tidak dikenal.");
  return sheet.aspects.flatMap((aspect) => aspect.items.map((item) => ({
    code: item.code,
    aspect: aspect.title,
    question: item.text,
    score: validator.scores[item.code] ?? null,
  })));
}

/** JSON lengkap mempertahankan jawaban mentah dan menambahkan konteks semua butir. */
export function researchRecapJson(recap: ResearchRecap, type?: RecapDataset) {
  return {
    schemaVersion: 1,
    universitySource: "account",
    academicSource: "profile",
    finalGradeSource: "rater1",
    secondaryRaterPurpose: "reliability_only",
    openSet: recap.openSet,
    ...(type !== "experts" ? {
      students: recap.students.map((student) => ({ ...student, items: studentItems(student) })),
    } : {}),
    ...(type !== "students" ? {
      validators: recap.validators.map((validator) => ({ ...validator, items: expertItems(validator) })),
    } : {}),
  };
}

function raterHeader(no: number): string[] {
  return ["id", "nama", "akun", "akun_id", "catatan", "skor_total", "nilai_0_100",
    "u1", "u2", "u3", "u4", "tidak_menjawab", "skor_butir", "kode_k"]
    .map((field) => `penilai${no}_${field}`);
}

function raterCells(rater: RaterRecap | null, no: number): unknown[] {
  const rating = itemRating(rater, no);
  return [rater?.id, rater?.rater, rater?.account, rater?.accountId, rater?.note, rater?.score, rater?.grade,
    ...[0, 1, 2, 3].map((index) => rating?.mark?.u[index]),
    rating?.mark?.blank, rating?.score, rating?.kCode];
}

/** CSV panjang: satu struktur per dataset, termasuk butir dengan jawaban kosong. */
export function researchRecapCsv(recap: ResearchRecap, type: RecapDataset): string {
  if (type === "students") {
    return toCsv([
      "instrumen", "respons_id", "mahasiswa_id", "nama", "nim",
      "universitas_akun", "universitas_akun_id", "sumber_universitas", "program_studi_profil", "fakultas_profil", "sumber_program_fakultas",
      "kelas", "kelompok", "perangkat", "kode_lembar", "dikumpulkan",
      "nomor_butir", "kecakapan", "nomor_wacana", "judul_wacana", "teks_wacana", "glosarium", "pertanyaan", "jawaban",
      ...raterHeader(1), ...raterHeader(2), "nilai_akhir_0_100", "sumber_nilai_akhir",
    ], recap.students.flatMap((student) => studentItems(student).map((item) => [
      "1", student.id, student.studentId, student.studentName, student.identifier,
      student.accountUniversity, student.accountUniversityId, student.universitySource, student.studyProgram, student.faculty, student.academicSource,
      student.className, student.group, student.testSet, student.sheetCode, student.submittedAt,
      item.no, item.skill, item.passage.no, item.passage.title, item.passage.text, item.passage.glossary, item.question, item.answer,
      ...raterCells(student.rater1, item.no), ...raterCells(student.rater2, item.no), student.finalGrade, "rater1",
    ])));
  }

  return toCsv([
    "instrumen", "validasi_id", "nama_validator", "jabatan", "instansi", "lembar", "tanggal",
    "kode_butir", "aspek", "pertanyaan", "skor_butir", "rerata", "kesimpulan", "saran", "diisi_oleh_akun", "diisi_oleh_akun_id",
  ], recap.validators.flatMap((validator) => expertItems(validator).map((item) => [
    "3", validator.id, validator.validatorName, validator.position, validator.institution, validator.sheet, validator.validatedOn,
    item.code, item.aspect, item.question, item.score, validator.mean, validator.conclusion, validator.suggestions, validator.enteredBy, validator.enteredById,
  ])));
}