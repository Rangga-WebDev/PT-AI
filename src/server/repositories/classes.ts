/** @format */

import "server-only";

import { AuthorizationError } from "@/lib/errors";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

import { collectAcademicPages } from "./lecturer-academics";
import { unwrap } from "./shared";

export interface ClassSummaryView {
  id: string;
  code: string;
  name: string;
  courseName: string;
  academicPeriod: string;
  status: "draft" | "published" | "archived";
  lecturerNames: string[];
  studentCount: number;
}

// class_lecturers dan enrollments masing-masing punya dua foreign key ke
// profiles, sehingga relasinya harus ditunjuk eksplisit dengan nama kolom.
// RLS dapat memperlihatkan kelas tanpa parent-nya (misalnya admin lintas
// institusi). Inner embed menolak baris itu sebelum dipetakan ke ringkasan;
// gunakan parent yang sama untuk nama dan filter institusi, tanpa embed ganda.
const CLASS_SELECT = `
  id, code, name, capacity, status,
  courses!inner(code, name, organization_id),
  academic_periods!inner(name, organization_id),
  class_lecturers(profiles!lecturer_id(full_name)),
  enrollments(id)
`;

interface ClassRecord {
  id: string;
  code: string;
  name: string;
  capacity: number | null;
  status: "draft" | "published" | "archived";
  courses: { code: string; name: string; organization_id: string };
  academic_periods: { name: string; organization_id: string };
  class_lecturers: { profiles: { full_name: string } | null }[] | null;
  enrollments: { id: string }[];
}

function toSummary(row: ClassRecord): ClassSummaryView {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    courseName: row.courses.name,
    academicPeriod: row.academic_periods.name,
    status: row.status,
    // Students may not be allowed to read lecturer profiles; never crash on hidden names.
    lecturerNames: (row.class_lecturers ?? []).flatMap((item) => item.profiles?.full_name ? [item.profiles.full_name] : []),
    studentCount: row.enrollments.length,
  };
}

export async function listClassesForAdmin(): Promise<ClassSummaryView[]> {
  const user = await requireRoleOrThrow("admin");
  const supabase = await createClient();

  const rows = unwrap(
    await supabase
      .from("classes")
      .select(CLASS_SELECT)
      .eq("courses.organization_id", user.organizationId)
      .eq("academic_periods.organization_id", user.organizationId)
      .is("deleted_at", null)
      .order("code"),
    "listClassesForAdmin",
  );

  return rows.map(toSummary);
}

/** Kelas yang ditugaskan kepada dosen; pembatasan sesungguhnya ada di RLS. */
export async function listClassesForLecturer(
  lecturerId: string,
): Promise<ClassSummaryView[]> {
  const user = await requireRoleOrThrow("lecturer");
  if (lecturerId !== user.id) throw new AuthorizationError();
  const supabase = await createClient();

  const assignments = await collectAcademicPages((from, to) =>
    supabase
      .from("class_lecturers")
      .select(`classes!inner(${CLASS_SELECT})`, { count: "exact" })
      .eq("lecturer_id", lecturerId)
      .eq("classes.courses.organization_id", user.organizationId)
      .eq("classes.academic_periods.organization_id", user.organizationId)
      .is("classes.deleted_at", null)
      .order("id")
      .range(from, to),
  );

  return assignments.flatMap((row) => row.classes ? [toSummary(row.classes)] : []);
}

/** Kelas yang diikuti mahasiswa; hanya yang sudah dipublikasikan. */
export async function listClassesForStudent(
  studentId: string,
): Promise<ClassSummaryView[]> {
  const supabase = await createClient();

  const enrollments = unwrap(
    await supabase
      .from("enrollments")
      .select(`classes(${CLASS_SELECT})`)
      .eq("student_id", studentId)
      .eq("status", "active"),
    "listClassesForStudent",
  );

  return enrollments
    .map((row) => row.classes)
    .filter((item): item is NonNullable<typeof item> => Boolean(item))
    .filter((item) => item.status === "published")
    .map(toSummary);
}

export async function getClassDetail(
  classId: string,
): Promise<ClassSummaryView | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("classes")
    .select(CLASS_SELECT)
    .eq("id", classId)
    .is("deleted_at", null)
    .maybeSingle();

  return data ? toSummary(data) : null;
}

export interface ClassMemberView {
  id: string;
  profileId: string;
  fullName: string;
  identifier: string;
  roleInClass?: string | undefined;
}

/**
 * Keanggotaan diperiksa terhadap kelas yang sedang dibuka, bukan disimpulkan
 * dari id yang dikirim. Mahasiswa yang tidak terdaftar mengembalikan null,
 * sehingga pemanggilnya tidak punya jalan untuk melanjutkan.
 */
export async function getEnrolledStudent(
  classId: string,
  studentId: string,
): Promise<{ profileId: string; fullName: string; identifier: string } | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("enrollments")
    .select("profiles!student_id(id, full_name, identifier)")
    .eq("class_id", classId)
    .eq("student_id", studentId)
    .eq("status", "active")
    .maybeSingle();

  if (!data?.profiles) return null;

  return {
    profileId: data.profiles.id,
    fullName: data.profiles.full_name,
    identifier: data.profiles.identifier,
  };
}

export async function listClassMembers(classId: string): Promise<{
  lecturers: ClassMemberView[];
  students: ClassMemberView[];
}> {
  const supabase = await createClient();

  const [lecturers, students] = await Promise.all([
    supabase
      .from("class_lecturers")
      .select(
        "id, role_in_class, profiles!lecturer_id(id, full_name, identifier)",
      )
      .eq("class_id", classId),
    supabase
      .from("enrollments")
      .select("id, status, profiles!student_id(id, full_name, identifier)")
      .eq("class_id", classId)
      .order("created_at"),
  ]);

  return {
    lecturers: (lecturers.data ?? []).map((row) => ({
      id: row.id,
      profileId: row.profiles.id,
      fullName: row.profiles.full_name,
      identifier: row.profiles.identifier,
      roleInClass: row.role_in_class,
    })),
    students: (students.data ?? []).map((row) => ({
      id: row.id,
      profileId: row.profiles.id,
      fullName: row.profiles.full_name,
      identifier: row.profiles.identifier,
    })),
  };
}

/** Kelompok penelitian kelas (eksperimen, kontrol, uji coba terbatas) atau null. */
export async function getClassResearchGroup(classId: string): Promise<string | null> {
  const supabase = await createClient();
  const { data } = await supabase.from("classes").select("research_group").eq("id", classId).maybeSingle();
  return (data?.research_group as string | null | undefined) ?? null;
}
