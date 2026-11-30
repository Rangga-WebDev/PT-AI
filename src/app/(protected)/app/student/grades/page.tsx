/** @format */
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { GradeRecap } from "@/features/grades/components/grade-recap";
import { requireStudentAccess } from "@/lib/supabase/auth";
import { listClassesForStudent } from "@/server/repositories/classes";
import { getClassGradebook } from "@/server/repositories/gradebook";

export const dynamic = "force-dynamic";

export default async function OwnGradesPage() {
  const user = await requireStudentAccess();
  const classes = await listClassesForStudent(user.id);
  const books = [];
  // Batasi query paralel agar rekap banyak kelas tidak membebani database.
  for (let start = 0; start < classes.length; start += 3) {
    books.push(...await Promise.all(classes.slice(start, start + 3).map(async (item) => ({
      item, book: await getClassGradebook(item.id, { studentId: user.id }),
    }))));
  }
  return (
    <PageContainer>
      <PageHeader title="Semua nilai saya" description="Rekap per mata kuliah dan kelas, berdasarkan nilai yang tersimpan pada setiap tugas, ujian, dan aktivitas PINTARA." />
      <Link href="/app/student/dashboard" className="text-sm hover:underline">← Dashboard</Link>
      <div className="mt-6 flex flex-col gap-10">
        {books.length === 0 ? <p className="text-sm text-muted-foreground">Belum ada kelas yang dapat ditampilkan.</p> : null}
        {books.map(({ item, book }) => {
          const row = book.rows.find((r) => r.studentId === user.id);
          if (!row) return null;
          return (
            <section key={item.id} className="flex flex-col gap-3" aria-label={item.name}>
              <h2 className="font-heading text-h4 font-semibold"><Link href={`/app/student/classes/${item.id}/grades`} className="hover:underline">{item.courseName} · {item.name}</Link></h2>
              <GradeRecap columns={book.columns} row={row} viewer="student" />
            </section>
          );
        })}
      </div>
    </PageContainer>
  );
}