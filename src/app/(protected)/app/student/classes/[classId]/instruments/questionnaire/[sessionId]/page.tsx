/** @format */

import { notFound } from "next/navigation";

import { ClassShell } from "@/features/classes/components/class-shell";
import { QuestionnaireForm } from "@/features/research/components/questionnaire-form";
import { studentClassNav } from "@/lib/classes/navigation";
import type { StudentSessionView } from "@/lib/research/instrument-types";
import { requireClassAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getClassDetail } from "@/server/repositories/classes";

export default async function StudentQuestionnairePage({
  params,
}: PageProps<"/app/student/classes/[classId]/instruments/questionnaire/[sessionId]">) {
  const { classId, sessionId } = await params;

  await requireClassAccess(classId);

  const supabase = await createClient();
  const [classItem, sessionsResult] = await Promise.all([
    getClassDetail(classId),
    supabase.rpc("research_student_sessions", { p_class_id: classId }),
  ]);

  const session = (
    (sessionsResult.data as unknown as StudentSessionView[] | null) ?? []
  ).find((row) => row.id === sessionId);

  if (
    !classItem ||
    !session ||
    session.kind !== "questionnaire" ||
    !session.instrumentKey
  ) {
    notFound();
  }

  return (
    <ClassShell
      classItem={classItem}
      items={studentClassNav(classId)}
      overviewHref={`/app/student/classes/${classId}`}
    >
      <QuestionnaireForm
        classId={classId}
        sessionId={session.id}
        instrumentKey={session.instrumentKey}
        responded={session.responded}
        open={session.status === "open"}
        backHref={`/app/student/classes/${classId}/instruments`}
      />
    </ClassShell>
  );
}
