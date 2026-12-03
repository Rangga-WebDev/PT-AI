/** @format */

import "server-only";

import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { OrganizationRow } from "./organizations";
import { unwrap } from "./shared";

/** Follow the actual returned count, including servers whose row cap is below
 * our requested range. Never silently turn a failed/partial list into choices. */
export async function collectAcademicPages<T>(
  fetchPage: (from: number, to: number) => PromiseLike<{
    data: T[] | null;
    error: { message: string; code?: string } | null;
    count: number | null;
  }>,
): Promise<T[]> {
  const rows: T[] = [];
  while (true) {
    const result = await fetchPage(rows.length, rows.length + 199);
    const page = unwrap(result, "listLecturerAcademics");
    rows.push(...page);
    if (result.count !== null && rows.length >= result.count) return rows;
    if (page.length === 0) {
      throw new Error("Daftar akademik berubah atau tidak lengkap. Muat ulang halaman.");
    }
  }
}

/** No caller-supplied tenant. RLS remains authoritative; explicit filters also
 * keep multi-role/admin accounts from offering another institution's records. */
export async function listLecturerAcademics() {
  const user = await requireRoleOrThrow("lecturer");
  const db = await createClient();
  const org = user.organizationId;
  const organization = unwrap<Pick<OrganizationRow, "id" | "name" | "code">>(
    await db.from("organizations").select("id, name, code")
      .eq("id", org).eq("is_active", true).single(),
    "lecturerInstitution",
  );
  const [faculties, programs, periods, courses, classes] = await Promise.all([
    collectAcademicPages((from, to) => db.from("faculties")
      .select("id, name, code", { count: "exact" }).eq("organization_id", org).order("id").range(from, to)),
    collectAcademicPages((from, to) => db.from("study_programs")
      .select("id, name, code, degree_level, faculty_id, faculties!inner(name, organization_id)", { count: "exact" })
      .eq("faculties.organization_id", org).order("id").range(from, to)),
    collectAcademicPages((from, to) => db.from("academic_periods")
      .select("id, name, code, start_date, end_date, is_active", { count: "exact" })
      .eq("organization_id", org).order("id").range(from, to)),
    collectAcademicPages((from, to) => db.from("courses")
      .select("id, name, code, credits, study_programs!inner(name, faculties!inner(organization_id))", { count: "exact" })
      .eq("organization_id", org).eq("study_programs.faculties.organization_id", org)
      .is("deleted_at", null).order("id").range(from, to)),
    collectAcademicPages((from, to) => db.from("classes")
      .select("id, name, code, status, courses!inner(organization_id), academic_periods!inner(name, organization_id), class_lecturers!inner(lecturer_id)", { count: "exact" })
      .eq("courses.organization_id", org).eq("academic_periods.organization_id", org)
      .eq("class_lecturers.lecturer_id", user.id).is("deleted_at", null).order("id").range(from, to)),
  ]);
  return { organization, faculties, programs, periods, courses, classes };
}