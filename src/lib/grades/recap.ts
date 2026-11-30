/** @format */

export type GradeStatus = "not_started" | "in_progress" | "pending" | "partial" | "graded";
export type GradeOrigin = "agen" | "dosen" | "otomatis" | null;

export const GRADE_STATUS_LABEL: Record<GradeStatus, string> = {
  not_started: "Belum mengerjakan",
  in_progress: "Sedang dikerjakan",
  pending: "Menunggu penilaian",
  partial: "Penilaian belum lengkap",
  graded: "Sudah dinilai",
};

export interface GradebookColumn {
  key: string;
  title: string;
  kind: "Tugas" | "Ujian" | "PINTARA";
  max: number | null;
  studentHref: string;
  lecturerHref: string;
  archived: boolean;
}

export interface GradebookCell {
  /** Nilai lengkap saja; null tidak sama dengan nol. */
  score: number | null;
  /** Poin yang sudah dinilai, belum tentu seluruh tugas. */
  earned: number | null;
  by: GradeOrigin;
  status: GradeStatus;
  submittedAt: string | null;
  gradedAt: string | null;
  reviewHref?: string;
}

export interface GradebookRow {
  studentId: string;
  name: string;
  identifier: string;
  cells: Record<string, GradebookCell>;
  average: number | null;
}

export interface Gradebook {
  columns: GradebookColumn[];
  rows: GradebookRow[];
}

export function emptyGrade(status: GradeStatus = "not_started", submittedAt: string | null = null): GradebookCell {
  return { score: null, earned: null, by: null, status, submittedAt, gradedAt: null };
}

export function validScore(value: unknown, max: number): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= max ? value : null;
}

export function gradePercent(score: number | null, max: number | null): number | null {
  return score !== null && max !== null && Number.isFinite(max) && max > 0 && validScore(score, max) !== null
    ? (score / max) * 100
    : null;
}

export function formatGrade(value: number | null | undefined): string {
  return value == null ? "—" : value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
}

export type ExamGradeQuestion = { id: string; kind: string; points: number };
export type ExamGradeAttempt = {
  submittedAt: string | null;
  objectiveScore: number | null;
  essayScores: unknown;
  gradedBy: string | null;
  gradedAt?: string | null;
};

/** Agregasi nilai tersimpan, bukan penilaian ulang. Abaikan kunci skor yang bukan soal sesi ini. */
export function examGrade(questions: ExamGradeQuestion[], attempt: ExamGradeAttempt | null): GradebookCell {
  if (!attempt) return emptyGrade();
  if (!attempt.submittedAt) return emptyGrade("in_progress");
  const cell = emptyGrade("pending", attempt.submittedAt);
  if (!questions.length || questions.some((q) => !Number.isFinite(q.points) || q.points <= 0)) return cell;

  const essays = questions.filter((q) => q.kind === "uraian");
  const objectiveMax = questions.filter((q) => q.kind === "pilihan_ganda").reduce((sum, q) => sum + q.points, 0);
  const objective = objectiveMax > 0 ? validScore(attempt.objectiveScore, objectiveMax) : 0;
  const raw = attempt.essayScores && typeof attempt.essayScores === "object" && !Array.isArray(attempt.essayScores)
    ? attempt.essayScores as Record<string, unknown> : {};
  const marks = essays.map((q) => validScore(raw[q.id], q.points));
  const complete = objective !== null && marks.every((score) => score !== null);
  const hasMark = (objectiveMax > 0 && objective !== null) || marks.some((score) => score !== null);
  const earned = hasMark ? Math.round(((objective ?? 0) + marks.reduce<number>((sum, score) => sum + (score ?? 0), 0)) * 100) / 100 : null;
  return {
    ...cell,
    score: complete ? earned : null,
    earned,
    status: complete ? "graded" : hasMark ? "partial" : "pending",
    by: attempt.gradedBy === "dosen" ? "dosen" : attempt.gradedBy === "agen" ? "agen" : hasMark ? "otomatis" : null,
    gradedAt: attempt.gradedAt ?? (complete ? attempt.submittedAt : null),
  };
}

export type MasteryGrade = {
  id: string;
  score: number | null;
  evaluator_kind: string;
  decided_at: string;
};

/** Keputusan dosen tetap utama; keputusan null terbaru tidak diganti angka lama. */
export function preferMastery(candidate: MasteryGrade, previous?: MasteryGrade): boolean {
  if (!previous) return true;
  const lecturer = candidate.evaluator_kind === "lecturer";
  const previousLecturer = previous.evaluator_kind === "lecturer";
  if (lecturer !== previousLecturer) return lecturer;
  return candidate.decided_at > previous.decided_at ||
    (candidate.decided_at === previous.decided_at && candidate.id > previous.id);
}

export function gradeSummary(columns: GradebookColumn[], row: GradebookRow) {
  let sum = 0;
  let graded = 0;
  let submitted = 0;
  for (const column of columns) {
    const cell = row.cells[column.key];
    if (cell?.submittedAt) submitted++;
    const percent = cell?.status === "graded" ? gradePercent(cell.score, column.max) : null;
    if (percent !== null) { sum += percent; graded++; }
  }
  return { assigned: columns.length, submitted, graded, average: graded ? sum / graded : null };
}

function csvCell(value: unknown): string {
  let text = value == null ? "" : String(value);
  if (/^[\s\u0000-\u001f]*[=+@-]/u.test(text) || /^[\t\r\n]/u.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

/** Format panjang: satu baris per mahasiswa × tugas, termasuk status tanpa nilai. */
export function gradebookCsv(book: Gradebook, context: { courseName: string; className: string }): string {
  const rows: unknown[][] = [["Mata kuliah", "Kelas", "Nama", "NIM", "Jenis", "Tugas/aktivitas", "Status", "Poin diperoleh", "Poin maksimum", "Nilai 0–100", "Penilai", "Dikumpulkan", "Dinilai"]];
  for (const row of book.rows) for (const column of book.columns) {
    const cell = row.cells[column.key] ?? emptyGrade();
    const percent = gradePercent(cell.score, column.max);
    rows.push([context.courseName, context.className, row.name, row.identifier, column.kind, column.title,
      GRADE_STATUS_LABEL[cell.status], cell.score ?? cell.earned, column.max,
      percent === null ? null : Math.round(percent * 100) / 100, cell.by, cell.submittedAt, cell.gradedAt]);
  }
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(",")).join("\r\n")}\r\n`;
}