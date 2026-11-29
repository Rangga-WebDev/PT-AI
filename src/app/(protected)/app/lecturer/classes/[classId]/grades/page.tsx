/** @format */

import { notFound } from "next/navigation";

import { EmptyState } from "@/components/shared/states/empty-state";
import { ClassShell } from "@/features/classes/components/class-shell";
import { lecturerClassNav } from "@/lib/classes/navigation";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { getClassGradebook } from "@/server/repositories/gradebook";

export const dynamic = "force-dynamic";

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export default async function LecturerGradebookPage({ params }: PageProps<"/app/lecturer/classes/[classId]/grades">) {
  const { classId } = await params;
  await requireLecturerOfClass(classId);
  const [classItem, book] = await Promise.all([getClassDetail(classId), getClassGradebook(classId)]);
  if (!classItem) notFound();

  return (
    <ClassShell classItem={classItem} items={lecturerClassNav(classId)} overviewHref={`/app/lecturer/classes/${classId}`}>
      <section aria-labelledby="daftar-nilai" className="flex flex-col gap-3">
        <div className="flex flex-col gap-1">
          <h2 id="daftar-nilai" className="font-heading text-h4 font-semibold">
            Daftar nilai
          </h2>
          <p className="text-sm text-muted-foreground">
            {classItem.courseName} · {book.rows.length} mahasiswa. Nilai bertanda * dari agen dan belum Anda tinjau. Rata-rata dalam
            persen.
          </p>
        </div>
        {book.rows.length === 0 ? (
          <EmptyState description="Belum ada mahasiswa terdaftar." />
        ) : book.columns.length === 0 ? (
          <EmptyState description="Belum ada nilai. Nilai muncul begitu mahasiswa mengumpulkan tugas, ujian, atau respons PINTARA." />
        ) : (
          <div className="overflow-x-auto border-y border-border">
            <table className="w-full text-sm">
              <thead className="text-muted-foreground">
                <tr className="border-b border-border">
                  <th className="sticky left-0 bg-background px-3 py-2 text-left font-medium">Mahasiswa</th>
                  {book.columns.map((c) => (
                    <th key={c.key} className="min-w-28 px-3 py-2 text-left align-bottom font-medium">
                      <span className="block text-xs">{c.kind}</span>
                      <span className="line-clamp-2 text-foreground">{c.title}</span>
                      <span className="block text-xs font-normal">maks {fmt(c.max)}</span>
                    </th>
                  ))}
                  <th className="px-3 py-2 text-left font-medium">Rata-rata</th>
                </tr>
              </thead>
              <tbody>
                {book.rows.map((r) => (
                  <tr key={r.studentId} className="border-b border-border last:border-b-0">
                    <td className="sticky left-0 bg-background px-3 py-2">
                      {r.name}
                      <span className="block font-mono text-xs text-muted-foreground">{r.identifier}</span>
                    </td>
                    {book.columns.map((c) => {
                      const cell = r.cells[c.key];
                      return (
                        <td key={c.key} className="px-3 py-2 tabular-nums">
                          {cell ? (
                            <>
                              {fmt(cell.score)}
                              {cell.by === "agen" ? <span className="text-muted-foreground">*</span> : null}
                            </>
                          ) : (
                            <span className="text-muted-foreground">—</span>
                          )}
                        </td>
                      );
                    })}
                    <td className="px-3 py-2 font-semibold tabular-nums">{r.average === null ? "—" : fmt(r.average)}</td>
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
