/** @format */
import Link from "next/link";
import { notFound } from "next/navigation";
import { ClassShell } from "@/features/classes/components/class-shell";
import { GradeRecap } from "@/features/grades/components/grade-recap";
import { lecturerClassNav } from "@/lib/classes/navigation";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { getClassGradebook } from "@/server/repositories/gradebook";

export const dynamic = "force-dynamic";

export default async function StudentGradeRecapPage({ params }: PageProps<"/app/lecturer/classes/[classId]/grades/[studentId]">) {
  const { classId, studentId } = await params;
  await requireLecturerOfClass(classId);
  const [classItem, book] = await Promise.all([getClassDetail(classId), getClassGradebook(classId, { studentId })]);
  const row = book.rows.find((item) => item.studentId === studentId);
  if (!classItem || !row) notFound();
  return (
    <ClassShell classItem={classItem} items={lecturerClassNav(classId)} overviewHref={`/app/lecturer/classes/${classId}`}>
      <section className="flex flex-col gap-4">
        <Link href={`/app/lecturer/classes/${classId}/grades`} className="text-sm hover:underline">← Daftar nilai kelas</Link>
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h2 className="font-heading text-h3 font-semibold">Rekap nilai · {row.name}</h2>
            <p className="text-sm text-muted-foreground">{row.identifier} · {classItem.courseName} · {classItem.name}</p>
          </div>
          <a href={`/api/lecturer/grades?classId=${classId}&studentId=${studentId}`} className="text-sm underline underline-offset-4">Unduh rekap mahasiswa (CSV)</a>
        </header>
        <GradeRecap columns={book.columns} row={row} viewer="lecturer" />
      </section>
    </ClassShell>
  );
}