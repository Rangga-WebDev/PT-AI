/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/states/empty-state";
import { CT_TEST_TITLE } from "@/content/instruments/critical-thinking-test";
import { QUESTIONNAIRES } from "@/content/instruments/questionnaires";
import { ClassShell } from "@/features/classes/components/class-shell";
import { studentClassNav } from "@/lib/classes/navigation";
import {
  PURPOSE_LABEL,
  type StudentSessionView,
} from "@/lib/research/instrument-types";
import { requireClassAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getClassDetail } from "@/server/repositories/classes";

function describe(session: StudentSessionView) {
  if (session.kind === "ct_test") {
    return {
      title: `${session.purpose ? PURPOSE_LABEL[session.purpose] : "Tes"} · ${CT_TEST_TITLE}`,
      detail: `${session.durationMinutes ?? 90} menit sejak Anda menekan Mulai. Jawaban tersimpan otomatis.`,
      done: Boolean(session.attempt?.submittedAt),
      started: Boolean(session.attempt),
    };
  }
  const questionnaire = session.instrumentKey
    ? QUESTIONNAIRES[session.instrumentKey]
    : null;
  return {
    title: questionnaire?.title ?? "Angket",
    detail: "Sekitar 10 menit. Jawaban tidak memengaruhi nilai.",
    done: session.responded,
    started: false,
  };
}

export default async function StudentInstrumentsPage({
  params,
}: PageProps<"/app/student/classes/[classId]/instruments">) {
  const { classId } = await params;

  await requireClassAccess(classId);

  const supabase = await createClient();
  const [classItem, sessionsResult] = await Promise.all([
    getClassDetail(classId),
    supabase.rpc("research_student_sessions", { p_class_id: classId }),
  ]);

  if (!classItem) notFound();

  const sessions =
    (sessionsResult.data as unknown as StudentSessionView[] | null) ?? [];
  const base = `/app/student/classes/${classId}/instruments`;

  return (
    <ClassShell
      classItem={classItem}
      items={studentClassNav(classId)}
      overviewHref={`/app/student/classes/${classId}`}
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-h3 font-semibold text-foreground">
          Tes dan angket
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Tes dan angket penelitian muncul di sini ketika dosen membukanya.
          Kerjakan tanpa bantuan AI, mesin pencari, atau catatan lain.
        </p>
      </div>

      {sessions.length === 0 ? (
        <EmptyState
          title="Belum ada yang dibuka"
          description="Dosen akan membuka tes atau angket saat pertemuan berlangsung."
        />
      ) : (
        <ul className="flex flex-col border-y border-border">
          {sessions.map((session) => {
            const view = describe(session);
            const href =
              session.kind === "ct_test"
                ? `${base}/test/${session.id}`
                : `${base}/questionnaire/${session.id}`;
            const actionable = !view.done && session.status === "open";

            return (
              <li
                key={session.id}
                data-slot="student-research-session"
                className="flex flex-wrap items-center justify-between gap-3 border-b border-border py-4 last:border-b-0"
              >
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium text-foreground">
                    {view.title}
                  </span>
                  <span className="text-sm text-muted-foreground">
                    {view.detail}
                  </span>
                </span>
                {view.done ? (
                  <StatusBadge status="verified">Sudah dikumpulkan</StatusBadge>
                ) : actionable ? (
                  <Link
                    href={href}
                    className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                  >
                    {view.started ? "Lanjutkan" : "Kerjakan"}
                  </Link>
                ) : (
                  <StatusBadge status="locked">Ditutup</StatusBadge>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </ClassShell>
  );
}
