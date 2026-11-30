/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/shared/states/empty-state";
import { ClassShell } from "@/features/classes/components/class-shell";
import { lecturerClassNav } from "@/lib/classes/navigation";
import { formatGrade, GRADE_STATUS_LABEL } from "@/lib/grades/recap";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { getClassGradebook } from "@/server/repositories/gradebook";

export const dynamic = "force-dynamic";

export default async function LecturerGradebookPage({ params }: PageProps<"/app/lecturer/classes/[classId]/grades">) {
  const { classId } = await params;
  await requireLecturerOfClass(classId);
  const [classItem, book] = await Promise.all([getClassDetail(classId), getClassGradebook(classId)]);
  if (!classItem) notFound();

  return (
    <ClassShell classItem={classItem} items={lecturerClassNav(classId)} overviewHref={`/app/lecturer/classes/${classId}`}>
      <section aria-labelledby="daftar-nilai" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 id="daftar-nilai" className="font-heading text-h4 font-semibold">
              Daftar nilai
            </h2>
            <a href={`/api/lecturer/grades?classId=${classId}`} className="text-sm font-medium underline underline-offset-4">
              Unduh rekap nilai (CSV)
            </a>
          </div>
          <p className="text-sm text-muted-foreground">
            {classItem.courseName} · {book.rows.length} mahasiswa. Klik nama mahasiswa untuk rekap nilai per tugas.
            * = dinilai agen, belum ditinjau dosen. Rata-rata dari nilai lengkap yang dikonversi ke 0–100 dengan bobot sama,
            bukan nilai akhir mata kuliah. Tanda — bukan nilai nol.
          </p>
        </div>
        {book.rows.length === 0 ? (
          <EmptyState description="Belum ada mahasiswa terdaftar." />
        ) : (
          <div className="overflow-x-auto border-y border-border">
            <table className="w-full text-sm">
              <caption className="sr-only">Nilai mahasiswa per tugas di {classItem.name}</caption>
              <thead className="text-muted-foreground">
                <tr className="border-b border-border">
                  <th scope="col" className="sticky left-0 bg-background px-3 py-2 text-left font-medium">Mahasiswa</th>
                  {book.columns.map((c) => (
                    <th scope="col" key={c.key} className="min-w-28 px-3 py-2 text-left align-bottom font-medium">
                      <span className="block text-xs">{c.kind}</span>
                      <Link href={c.lecturerHref} className="block text-foreground hover:underline">{c.title}</Link>
                      <span className="block text-xs font-normal">maks {formatGrade(c.max)}{c.archived ? " · Arsip" : ""}</span>
                    </th>
                  ))}
                  <th scope="col" className="px-3 py-2 text-left font-medium">Rata-rata (0–100)</th>
                </tr>
              </thead>
              <tbody>
                {book.rows.map((r) => (
                  <tr key={r.studentId} className="border-b border-border last:border-b-0">
                    <td className="sticky left-0 bg-background px-3 py-2">
                      <Link href={`/app/lecturer/classes/${classId}/grades/${r.studentId}`} className="font-medium hover:underline">
                        {r.name}
                      </Link>
                      <span className="block font-mono text-xs text-muted-foreground">{r.identifier}</span>
                    </td>
                    {book.columns.map((c) => {
                      const cell = r.cells[c.key];
                      return (
                        <td key={c.key} className="px-3 py-2 tabular-nums">
                          {cell?.score != null ? (
                            <>
                              {formatGrade(cell.score)}
                              {cell.by === "agen" ? <span className="text-muted-foreground">*</span> : null}
                            </>
                          ) : (
                            <span className="text-xs text-muted-foreground">
                              {cell?.status === "partial" ? `${formatGrade(cell.earned)} poin sementara` : "—"}
                              <span className="block">{GRADE_STATUS_LABEL[cell?.status ?? "not_started"]}</span>
                            </span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 font-semibold tabular-nums">{formatGrade(r.average)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </ClassShell>
  );
}
