/** @format */

import Link from "next/link";
import { formatGrade, GRADE_STATUS_LABEL, gradePercent, gradeSummary, type GradebookColumn, type GradebookRow } from "@/lib/grades/recap";

function date(value: string | null): string {
  return value ? new Date(value).toLocaleString("id-ID", { timeZone: "Asia/Makassar", dateStyle: "medium", timeStyle: "short" }) : "—";
}

/** Tabel yang sama untuk mahasiswa dan dosen: skor asli, maksimum, persentase, status. */
export function GradeRecap({ columns, row, viewer }: {
  columns: GradebookColumn[];
  row: GradebookRow;
  viewer: "student" | "lecturer";
}) {
  const summary = gradeSummary(columns, row);
  return (
    <div className="flex flex-col gap-4">
      <dl className="flex flex-wrap gap-x-8 gap-y-3 border-y border-border py-4 text-sm">
        <div><dt className="text-muted-foreground">Tugas / aktivitas</dt><dd className="font-semibold">{summary.assigned}</dd></div>
        <div><dt className="text-muted-foreground">Sudah dinilai lengkap</dt><dd className="font-semibold">{summary.graded}</dd></div>
        <div><dt className="text-muted-foreground">Rata-rata nilai (0–100)</dt><dd className="font-semibold tabular-nums">{formatGrade(summary.average)}</dd></div>
      </dl>
      <p className="text-xs text-muted-foreground">
        Rata-rata hanya menghitung tugas yang sudah dinilai lengkap, dengan bobot sama setelah dikonversi ke 0–100.
        Ini bukan nilai akhir mata kuliah. Nilai 0 tetap dihitung; tanda — berarti belum ada nilai lengkap.
        Nilai agen adalah perkiraan yang dapat ditinjau dosen. Waktu ditampilkan dalam WITA.
      </p>
      {columns.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada tugas atau aktivitas yang dapat ditampilkan.</p> : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Rekap nilai per tugas untuk {row.name}</caption>
            <thead className="border-b border-border text-left text-muted-foreground">
              <tr>
                <th scope="col" className="py-3 pr-4">Tugas / aktivitas</th>
                <th scope="col" className="p-3">Poin diperoleh / maksimum</th>
                <th scope="col" className="p-3">Nilai (0–100)</th>
                <th scope="col" className="p-3">Status</th>
                <th scope="col" className="p-3">Penilai</th>
                <th scope="col" className="p-3">Waktu</th>
              </tr>
            </thead>
            <tbody>
              {columns.map((column) => {
                const cell = row.cells[column.key];
                const href = viewer === "student" ? column.studentHref : cell?.reviewHref ?? column.lecturerHref;
                return (
                  <tr key={column.key} className="border-b border-border align-top">
                    <th scope="row" className="min-w-56 py-3 pr-4 text-left font-normal">
                      <Link href={href} className="font-medium underline-offset-4 hover:underline">{column.title}</Link>
                      <span className="block text-xs text-muted-foreground">{column.kind}{column.archived ? " · Arsip" : ""}</span>
                    </th>
                    <td className="p-3 tabular-nums">
                      {formatGrade(cell?.score ?? cell?.earned)} / {formatGrade(column.max)}
                      {cell?.status === "partial" ? <span className="block text-xs text-muted-foreground">Poin sementara</span> : null}
                    </td>
                    <td className="p-3 tabular-nums">{formatGrade(gradePercent(cell?.score ?? null, column.max))}</td>
                    <td className="p-3">{GRADE_STATUS_LABEL[cell?.status ?? "not_started"]}</td>
                    <td className="p-3">{cell?.by === "agen" ? "Agen · belum ditinjau" : cell?.by === "dosen" ? "Dosen" : cell?.by === "otomatis" ? "Otomatis" : "—"}</td>
                    <td className="min-w-44 p-3 text-xs text-muted-foreground">
                      <span className="block">Kumpul: {date(cell?.submittedAt ?? null)}</span>
                      <span className="block">Nilai: {date(cell?.gradedAt ?? null)}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}