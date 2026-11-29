/** @format */

import { NextResponse } from "next/server";

import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { getResearchRecap } from "@/server/repositories/research-recap";

function csvCell(value: unknown): string {
  let s = value === null || value === undefined ? "" : String(value);
  // Cegah injeksi formula saat dibuka di Excel/Sheets.
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
}

function toCsv(header: string[], rows: unknown[][]): string {
  return [header, ...rows].map((r) => r.map(csvCell).join(",")).join("\r\n");
}

/** Rekap beridentitas Instrumen 1 dan 3. Hanya admin; setiap unduhan dicatat. */
export async function GET() {
  let admin;
  try {
    admin = await requireRoleOrThrow("admin");
  } catch {
    return NextResponse.json({ error: "Hanya administrator." }, { status: 403 });
  }

  const recap = await getResearchRecap();
  await withAuditedAdmin({ actorId: admin.id, action: "research.recap_export", subjectTable: "ct_respondents" }, async () => null);

  const students = toCsv(
    ["instrumen", "nama", "nim", "kelas", "kelompok", "perangkat", "kode_lembar", "dikumpulkan", "skor_penilai1", "penilai1", "akun_penilai1", "skor_penilai2", "penilai2", "akun_penilai2", "nilai_0_100"],
    recap.students.map((s) => [
      "1",
      s.studentName,
      s.identifier,
      s.className,
      s.group,
      s.testSet,
      s.sheetCode,
      s.submittedAt ?? "",
      s.rater1?.score ?? "",
      s.rater1?.rater ?? "",
      s.rater1?.account ?? "",
      s.rater2?.score ?? "",
      s.rater2?.rater ?? "",
      s.rater2?.account ?? "",
      s.finalGrade === null ? "" : s.finalGrade.toFixed(2),
    ]),
  );
  const validators = toCsv(
    ["instrumen", "nama_validator", "jabatan", "instansi", "lembar", "tanggal", "rerata", "kesimpulan", "saran", "diisi_oleh_akun"],
    recap.validators.map((v) => [
      "3",
      v.validatorName,
      v.position,
      v.institution,
      v.sheet,
      v.validatedOn,
      v.mean === null ? "" : v.mean.toFixed(2),
      v.conclusion,
      v.suggestions,
      v.enteredBy,
    ]),
  );

  const body = `\uFEFF${students}\r\n\r\n${validators}\r\n`;
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="rekap-instrumen-${new Date().toISOString().slice(0, 10)}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
