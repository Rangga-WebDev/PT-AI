/** @format */

import "server-only";

import { AuthorizationError } from "@/lib/errors";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { listClassesForStudent } from "./classes";
import { getClassGradebook } from "./gradebook";

export interface StudentGrade {
  key: string;
  title: string;
  context: string;
  kind: "Tugas" | "Ujian" | "PINTARA";
  score: number;
  max: number;
  gradedBy: "agen" | "dosen" | "otomatis";
  at: string;
  href: string;
}

/** Nilai terbaru mahasiswa dari tugas/ujian dan aktivitas PINTARA (RLS: milik sendiri). */
export async function listStudentGrades(studentId: string, limit = 12): Promise<StudentGrade[]> {
  const user = await requireRoleOrThrow("student");
  if (studentId !== user.id) throw new AuthorizationError();
  const classes = await listClassesForStudent(studentId);
  const grades: StudentGrade[] = [];
  for (let start = 0; start < classes.length; start += 3) {
    const results = await Promise.all(classes.slice(start, start + 3).map(async (item) => ({
      item, book: await getClassGradebook(item.id, { studentId }),
    })));
    for (const { item, book } of results) {
      const row = book.rows.find((r) => r.studentId === studentId);
      if (!row) continue;
      for (const column of book.columns) {
        const cell = row.cells[column.key];
        if (!cell || cell.status !== "graded" || cell.score === null || column.max === null) continue;
        grades.push({ key: `${item.id}:${column.key}`, title: column.title,
          context: `${item.courseName} · ${item.name}`, kind: column.kind,
          score: cell.score, max: column.max, gradedBy: cell.by ?? "otomatis",
          at: cell.gradedAt ?? cell.submittedAt ?? "", href: column.studentHref });
      }
    }
  }
  // Pemotongan hanya untuk ringkasan dashboard, setelah keputusan terbaru dideduplikasi.
  return grades.sort((x, y) => y.at.localeCompare(x.at)).slice(0, limit);
}
