/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { ClassShell } from "@/features/classes/components/class-shell";
import { ExamSettingsForm, LocalDateTime } from "@/features/exams/components/exam-settings-form";
import { EmptyState } from "@/components/shared/states/empty-state";
import { lecturerClassNav } from "@/lib/classes/navigation";
import { examPhase, PHASE_LABEL } from "@/lib/exams/exams";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { listClassExams, listExtractedMaterials } from "@/server/repositories/exams";

// Pembuatan soal AI dapat memakan waktu lebih lama dari batas bawaan.
export const maxDuration = 60;

export default async function LecturerExamsPage({ params }: PageProps<"/app/lecturer/classes/[classId]/exams">) {
  const { classId } = await params;
  await requireLecturerOfClass(classId);
  const [classItem, exams, materials] = await Promise.all([
    getClassDetail(classId),
    listClassExams(classId),
    listExtractedMaterials(classId),
  ]);
  if (!classItem) notFound();
  const base = `/app/lecturer/classes/${classId}/exams`;

  return (
    <ClassShell classItem={classItem} items={lecturerClassNav(classId)} overviewHref={`/app/lecturer/classes/${classId}`}>
      <div className="flex flex-col gap-10">
        <section aria-labelledby="daftar-sesi" className="flex flex-col gap-3">
          <h2 id="daftar-sesi" className="font-heading text-h4 font-semibold">
            Tugas dan ujian
          </h2>
          {exams.length === 0 ? (
            <EmptyState description="Belum ada tugas atau ujian. Buat sesi baru di bawah." />
          ) : (
            <ul className="flex flex-col">
              {exams.map((e) => (
                <li key={e.id} className="border-b border-border last:border-b-0">
                  <Link
                    href={`${base}/${e.id}`}
                    className="flex flex-wrap items-center justify-between gap-3 py-4 hover:bg-surface-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <span className="flex flex-col gap-0.5">
                      <span className="font-medium">
                        {e.title} <span className="text-sm font-normal text-muted-foreground">· {e.kind}</span>
                      </span>
                      <span className="text-sm text-muted-foreground">
                        <LocalDateTime iso={e.opensAt} /> – <LocalDateTime iso={e.closesAt} /> · {e.durationMinutes} menit ·{" "}
                        {e.questionCount} soal
                      </span>
                    </span>
                    <span className="text-sm">{PHASE_LABEL[examPhase(e)]}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section aria-labelledby="buat-sesi" className="flex flex-col gap-4 border-t border-border pt-8">
          <h2 id="buat-sesi" className="font-heading text-h4 font-semibold">
            Buat sesi baru
          </h2>
          <ExamSettingsForm classId={classId} materials={materials} />
        </section>
      </div>
    </ClassShell>
  );
}
