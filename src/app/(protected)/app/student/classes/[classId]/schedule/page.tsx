/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/states/empty-state";
import {
  STUDENT_RUNDOWN_DAYS,
  type StudentRundownStep,
} from "@/content/instruments/field-rundown";
import { ClassShell } from "@/features/classes/components/class-shell";
import { studentClassNav } from "@/lib/classes/navigation";
import { STAGE_LABEL } from "@/lib/constants/stages";
import type {
  ResearchGroup,
  StudentSessionView,
} from "@/lib/research/instrument-types";
import { requireClassAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getClassDetail } from "@/server/repositories/classes";
import {
  listStudentUnits,
  type StudentUnitSummary,
} from "@/server/repositories/content";

const ACTION_CLASS =
  "inline-flex h-9 items-center rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none";

const LINK_CLASS =
  "text-sm text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none";

interface StepContext {
  base: string;
  sessions: StudentSessionView[];
  units: StudentUnitSummary[];
}

/** Status dan tombol diturunkan dari keadaan nyata sesi atau unit. */
function StepAction({
  step,
  context,
}: {
  step: StudentRundownStep;
  context: StepContext;
}) {
  const { base, sessions, units } = context;

  if (step.kind === "info") return null;

  if (step.kind === "stages") {
    const [unit] = units;
    if (!unit) {
      return <StatusBadge status="locked">Unit belum terbit</StatusBadge>;
    }
    // Lebih dari satu unit: mahasiswa memilih sendiri dari daftar PT-AI.
    if (units.length > 1) {
      return (
        <Link href={`${base}/ptai`} className={LINK_CLASS}>
          Buka unit PT-AI
        </Link>
      );
    }
    return (
      <span className="flex flex-wrap gap-x-4 gap-y-1">
        {step.stages.map((stage) => (
          <Link
            key={stage}
            href={`/app/student/learn/${unit.id}/stage/${stage}`}
            className={LINK_CLASS}
          >
            {STAGE_LABEL[stage]}
          </Link>
        ))}
      </span>
    );
  }

  const session = sessions.find((item) =>
    step.kind === "test"
      ? item.kind === "ct_test" && item.purpose === step.purpose
      : item.kind === "questionnaire" && item.instrumentKey === step.key,
  );

  if (!session) {
    return <StatusBadge status="draft">Belum dibuka</StatusBadge>;
  }

  const done =
    session.kind === "ct_test"
      ? Boolean(session.attempt?.submittedAt)
      : session.responded;

  if (done) {
    return <StatusBadge status="verified">Sudah dikumpulkan</StatusBadge>;
  }
  if (session.status !== "open") {
    return <StatusBadge status="locked">Ditutup</StatusBadge>;
  }

  const href =
    session.kind === "ct_test"
      ? `${base}/instruments/test/${session.id}`
      : `${base}/instruments/questionnaire/${session.id}`;

  return (
    <Link href={href} className={ACTION_CLASS}>
      {session.attempt ? "Lanjutkan" : "Kerjakan"}
    </Link>
  );
}

export default async function StudentSchedulePage({
  params,
}: PageProps<"/app/student/classes/[classId]/schedule">) {
  const { classId } = await params;

  await requireClassAccess(classId);

  const supabase = await createClient();
  const [classItem, groupResult, sessionsResult, units] = await Promise.all([
    getClassDetail(classId),
    supabase
      .from("classes")
      .select("research_group")
      .eq("id", classId)
      .maybeSingle(),
    supabase.rpc("research_student_sessions", { p_class_id: classId }),
    listStudentUnits(classId),
  ]);

  if (!classItem) notFound();

  const group = groupResult.data?.research_group as ResearchGroup | null;
  const base = `/app/student/classes/${classId}`;
  const context: StepContext = {
    base,
    sessions:
      (sessionsResult.data as unknown as StudentSessionView[] | null) ?? [],
    units,
  };

  return (
    <ClassShell
      classItem={classItem}
      items={studentClassNav(classId)}
      overviewHref={base}
    >
      <div className="flex flex-col gap-1">
        <h2 className="font-heading text-h3 font-semibold text-foreground">
          Jadwal tiga hari
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Urutan kegiatan selama penelitian di kelas ini. Tombol Kerjakan muncul
          ketika dosen membuka tes atau angket.
        </p>
      </div>

      {!group ? (
        <EmptyState
          title="Belum ada jadwal"
          description="Kelas ini belum ditetapkan dalam jadwal penelitian lapangan."
        />
      ) : (
        <div className="flex flex-col gap-10">
          {STUDENT_RUNDOWN_DAYS.map((day) => {
            const slots = day.slots.filter((slot) =>
              slot.groups.includes(group),
            );
            if (slots.length === 0) return null;

            return (
              <section
                key={day.day}
                data-slot="student-schedule-day"
                className="flex flex-col gap-3"
              >
                <h3 className="flex items-baseline gap-3">
                  <span className="font-mono text-xs text-primary">
                    Hari {day.day}
                  </span>
                  <span className="font-heading text-base font-semibold text-foreground">
                    {day.title}
                  </span>
                </h3>
                <ol className="flex flex-col border-y border-border">
                  {slots.map((slot) => (
                    <li
                      key={`${slot.time}-${slot.title}`}
                      data-slot="student-schedule-slot"
                      className="grid grid-cols-1 gap-x-6 gap-y-2 border-b border-border py-4 last:border-b-0 md:grid-cols-[7rem_1fr_auto] md:items-start"
                    >
                      <span className="font-mono text-xs text-subtle md:pt-0.5">
                        {slot.time}
                      </span>
                      <span className="flex flex-col gap-0.5">
                        <span className="font-medium text-foreground">
                          {slot.title}
                        </span>
                        <span className="max-w-prose text-sm text-muted-foreground">
                          {slot.detail}
                        </span>
                      </span>
                      <span className="md:justify-self-end">
                        <StepAction step={slot.step} context={context} />
                      </span>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })}
        </div>
      )}
    </ClassShell>
  );
}
