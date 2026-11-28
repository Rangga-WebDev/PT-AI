/** @format */

import { notFound } from "next/navigation";

import { ClassShell } from "@/features/classes/components/class-shell";
import { OnlineTest } from "@/features/research/components/online-test";
import { studentClassNav } from "@/lib/classes/navigation";
import type { StudentSessionView } from "@/lib/research/instrument-types";
import { requireClassAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { getClassDetail } from "@/server/repositories/classes";

export default async function StudentTestPage({
  params,
}: PageProps<"/app/student/classes/[classId]/instruments/test/[sessionId]">) {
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

  if (!classItem || !session || session.kind !== "ct_test" || !session.form) {
    notFound();
  }

  return (
    <ClassShell
      classItem={classItem}
      items={studentClassNav(classId)}
      overviewHref={`/app/student/classes/${classId}`}
    >
      <OnlineTest
        sessionId={session.id}
        backHref={`/app/student/classes/${classId}/instruments`}
        form={session.form}
        purpose={session.purpose ?? "pretest"}
        durationMinutes={session.durationMinutes ?? 90}
        started={Boolean(session.attempt)}
        sessionOpen={session.status === "open"}
      />
    </ClassShell>
  );
}
