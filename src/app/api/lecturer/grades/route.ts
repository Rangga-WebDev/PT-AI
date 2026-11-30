/** @format */
import { NextResponse } from "next/server";
import { z } from "zod";
import { AuthenticationError, AuthorizationError } from "@/lib/errors";
import { gradebookCsv } from "@/lib/grades/recap";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { getClassGradebook } from "@/server/repositories/gradebook";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const input = z.object({ classId: z.string().uuid(), studentId: z.string().uuid().optional() }).safeParse({
    classId: params.get("classId"), studentId: params.get("studentId") ?? undefined,
  });
  if (!input.success) return NextResponse.json({ error: "Kelas atau mahasiswa tidak valid." }, { status: 400 });
  try {
    const { classId, studentId } = input.data;
    await requireLecturerOfClass(classId);
    const [classItem, book] = await Promise.all([getClassDetail(classId), getClassGradebook(classId, studentId ? { studentId } : {})]);
    if (!classItem || (studentId && !book.rows.length)) return NextResponse.json({ error: "Data tidak ditemukan." }, { status: 404 });
    return new NextResponse(gradebookCsv(book, { courseName: classItem.courseName, className: classItem.name }), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="rekap-nilai-${classId}${studentId ? `-${studentId}` : ""}.csv"`,
        "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    const status = error instanceof AuthenticationError ? 401 : error instanceof AuthorizationError ? 403 : 500;
    return NextResponse.json({ error: status === 500 ? "Rekap gagal dimuat. Coba lagi." : "Anda tidak berhak mengunduh rekap kelas ini." }, { status });
  }
}