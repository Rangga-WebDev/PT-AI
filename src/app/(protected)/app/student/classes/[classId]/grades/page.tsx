/** @format */
import { notFound } from "next/navigation";
import { ClassShell } from "@/features/classes/components/class-shell";
import { GradeRecap } from "@/features/grades/components/grade-recap";
import { studentClassNav } from "@/lib/classes/navigation";
import { requireClassAccess, requireStudentAccess } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { getClassGradebook } from "@/server/repositories/gradebook";

export const dynamic = "force-dynamic";

export default async function OwnClassGradesPage({ params }: PageProps<"/app/student/classes/[classId]/grades">) {
  const { classId } = await params;
  const user = await requireStudentAccess();
  await requireClassAccess(classId);
  const [classItem, book] = await Promise.all([getClassDetail(classId), getClassGradebook(classId, { studentId: user.id })]);
  const row = book.rows.find((item) => item.studentId === user.id);
  if (!classItem || !row) notFound();
  return (
    <ClassShell classItem={classItem} items={studentClassNav(classId)} overviewHref={`/app/student/classes/${classId}`}>
      <section className="flex flex-col gap-4">
        <header>
          <h2 className="font-heading text-h3 font-semibold">Rekap nilai saya</h2>
          <p className="text-sm text-muted-foreground">{row.name} · {row.identifier} · {classItem.courseName}</p>
        </header>
        <GradeRecap columns={book.columns} row={row} viewer="student" />
      </section>
    </ClassShell>
  );
}