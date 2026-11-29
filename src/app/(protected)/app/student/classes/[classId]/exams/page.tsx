/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { EmptyState } from "@/components/shared/states/empty-state";
import { ClassShell } from "@/features/classes/components/class-shell";
import { LocalDateTime } from "@/features/exams/components/exam-settings-form";
import { studentClassNav } from "@/lib/classes/navigation";
import { examPhase, PHASE_LABEL } from "@/lib/exams/exams";
import { requireClassAccess } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { attemptTotal, examMaxScores, listClassExams, listOwnAttempts } from "@/server/repositories/exams";

export default async function StudentExamsPage({ params }: PageProps<"/app/student/classes/[classId]/exams">) {
  const { classId } = await params;
  const user = await requireClassAccess(classId);
  const [classItem, exams] = await Promise.all([getClassDetail(classId), listClassExams(classId)]);
  if (!classItem) notFound();
  const attempts = await listOwnAttempts(
    user.id,
    exams.map((e) => e.id),
  );
  const maxScores = await examMaxScores([...attempts.keys()]);
  const base = `/app/student/classes/${classId}/exams`;

  return (
    <ClassShell classItem={classItem} items={studentClassNav(classId)} overviewHref={`/app/student/classes/${classId}`}>
      <section aria-labelledby="tugas-ujian" className="flex flex-col gap-3">
        <h2 id="tugas-ujian" className="font-heading text-h4 font-semibold">
          Tugas dan ujian
        </h2>
        {exams.length === 0 ? (
          <EmptyState description="Belum ada tugas atau ujian dari dosen." />
        ) : (
          <ul className="flex flex-col">
            {exams.map((e) => {
              const a = attempts.get(e.id);
              const max = maxScores.get(e.id) ?? 0;
              const status = a?.submittedAt
                ? a.gradedBy
                  ? `Nilai ${Number(attemptTotal(a).toFixed(1))} / ${max}`
                  : "Sudah dikumpulkan"
                : a
                  ? "Sedang dikerjakan"
                  : PHASE_LABEL[examPhase(e)];
              return (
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
                        <LocalDateTime iso={e.opensAt} /> – <LocalDateTime iso={e.closesAt} /> · {e.durationMinutes} menit
                      </span>
                    </span>
                    <span className="text-sm">{status}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </ClassShell>
  );
}
