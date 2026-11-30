/** @format */
import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { GradeRecap } from "@/features/grades/components/grade-recap";
import { emptyGrade, examGrade, formatGrade, gradebookCsv, gradeSummary, preferMastery,
  type GradebookColumn, type GradebookRow } from "@/lib/grades/recap";

const questions = [
  { id: "pg", kind: "pilihan_ganda", points: 10 },
  { id: "essay", kind: "uraian", points: 20 },
];
const submitted = { submittedAt: "2026-11-29T10:00:00Z", objectiveScore: 10, essayScores: {}, gradedBy: "agen" };
const column: GradebookColumn = { key: "e:1", title: "Tugas Pancasila", kind: "Tugas", max: 30,
  studentHref: "/student/task", lecturerHref: "/lecturer/task", archived: false };
const row: GradebookRow = { studentId: "s1", name: "Sari", identifier: "123", cells: {}, average: null };

describe("rekap nilai tersimpan", () => {
  it("membedakan belum mulai, pengerjaan, dan menunggu penilaian", () => {
    expect(examGrade(questions, null).status).toBe("not_started");
    expect(examGrade(questions, { ...submitted, submittedAt: null }).status).toBe("in_progress");
    expect(examGrade(questions, { ...submitted, objectiveScore: null })).toMatchObject({ status: "pending", score: null });
  });
  it("mempertahankan nol sebagai nilai sah", () => {
    expect(examGrade(questions, { ...submitted, objectiveScore: 0, essayScores: { essay: 0 } }))
      .toMatchObject({ score: 0, earned: 0, status: "graded" });
  });
  it("tidak menganggap skor uraian belum lengkap sebagai nilai akhir", () => {
    expect(examGrade(questions, submitted)).toMatchObject({ score: null, earned: 10, status: "partial" });
  });
  it("menampilkan PG otomatis walau belum ada graded_by", () => {
    expect(examGrade(questions.slice(0, 1), { ...submitted, gradedBy: null }))
      .toMatchObject({ status: "graded", score: 10, by: "otomatis" });
  });
  it("menjumlahkan skor tersimpan saja tanpa kunci tambahan yang usang", () => {
    expect(examGrade(questions, { ...submitted, essayScores: { essay: 13.25, unrelated: 99 } }).score).toBe(23.25);
    expect(formatGrade(23.25)).toBe("23,25");
  });
  it("menolak angka tidak valid dan maksimum yang belum diketahui", () => {
    for (const score of [null, -1, 21, "20", NaN]) {
      expect(examGrade(questions, { ...submitted, essayScores: { essay: score } }).score).toBeNull();
    }
    expect(examGrade([], submitted)).toMatchObject({ score: null, status: "pending" });
  });
  it("memakai nilai dosen walau agen menulis sesudahnya", () => {
    const lecturer = { id: "l", score: 72, evaluator_kind: "lecturer", decided_at: "2026-11-28" };
    const system = { id: "a", score: 95, evaluator_kind: "system", decided_at: "2026-11-29" };
    expect(preferMastery(lecturer, system)).toBe(true);
    expect(preferMastery(system, lecturer)).toBe(false);
    expect(preferMastery({ ...lecturer, score: null, decided_at: "2026-11-30" }, lecturer)).toBe(true);
  });
  it("rata-rata menormalisasi skala, memasukkan nol, dan tidak memasukkan pending", () => {
    const columns = [column, { ...column, key: "e:2", max: 100 }, { ...column, key: "e:3" }];
    const cells = { "e:1": { ...emptyGrade(), status: "graded" as const, score: 15 },
      "e:2": { ...emptyGrade(), status: "graded" as const, score: 0 }, "e:3": emptyGrade("pending") };
    expect(gradeSummary(columns, { ...row, cells })).toMatchObject({ graded: 2, assigned: 3, average: 25 });
    expect(gradeSummary([column], row).average).toBeNull();
  });
  it("CSV aman dari formula, menyimpan desimal asli dan nama tugas", () => {
    const book = { columns: [column], rows: [{ ...row, name: '=HYPERLINK("x")', cells: {
      "e:1": examGrade(questions, { ...submitted, essayScores: { essay: 13.25 } }),
    } }] };
    const csv = gradebookCsv(book, { courseName: "PKN", className: "Kelas A" });
    expect(csv).toContain("Tugas Pancasila");
    expect(csv).toContain("\"23.25\"");
    expect(csv).toContain("\"77.5\"");
    expect(csv).toContain("'=HYPERLINK");
    expect(csv).toContain("PKN");
  });
});

describe("tampilan rincian per mahasiswa", () => {
  it("menampilkan poin parsial dan status, bukan nilai akhir palsu", () => {
    render(<GradeRecap columns={[column]} row={{ ...row, cells: { "e:1": examGrade(questions, submitted) } }} viewer="student" />);
    expect(screen.getByText("Penilaian belum lengkap")).toBeInTheDocument();
    expect(screen.getByText("Poin sementara")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: column.title })).toHaveAttribute("href", column.studentHref);
    const table = screen.getByRole("table");
    expect(within(table).getByText("10 / 30")).toBeInTheDocument();
    expect(within(table).queryByText("33,33")).not.toBeInTheDocument();
  });
  it("menghubungkan dosen ke respons yang dinilai dan memperlihatkan status kosong", () => {
    render(<GradeRecap columns={[column]} row={{ ...row, cells: { "e:1": { ...emptyGrade(), reviewHref: "/app/lecturer/review/123" } } }} viewer="lecturer" />);
    expect(screen.getByText("Belum mengerjakan")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: column.title })).toHaveAttribute("href", "/app/lecturer/review/123");
  });
});