/** @format */

"use server";

import { revalidatePath } from "next/cache";
import type { FormState } from "@/actions/administration/accounts";
import { toActionError } from "@/lib/errors";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { academicPeriodSchema, courseSchema, facultySchema, studyProgramSchema } from "@/lib/validation/academics";

function fail(error: unknown): FormState {
  if (typeof error === "object" && error !== null && "code" in error) {
    if (error.code === "23505") return { error: "Kode tersebut sudah dipakai pada institusi atau fakultas ini. Pilih data yang sudah tersedia atau gunakan kode lain." };
    if (error.code === "42501") return { error: "Layanan ini hanya tersedia untuk dosen aktif di institusinya." };
    if (error.code === "P0002") return { error: "Fakultas atau program studi tidak tersedia di institusi Anda. Muat ulang pilihan dan coba lagi." };
    if (error.code === "22023" || error.code === "22007" || error.code === "22008") return { error: "Data akademik tidak valid. Periksa nama, kode, jenjang, SKS, dan tanggal." };
  }
  const result = toActionError(error);
  return result.ok ? {} : { error: result.error };
}

function success(message: string): FormState {
  revalidatePath("/app/lecturer/academics");
  revalidatePath("/app/lecturer/classes");
  return { ok: true, message };
}

export async function createLecturerFacultyAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    const user = await requireRoleOrThrow("lecturer");
    const parsed = facultySchema.safeParse({ organizationId: user.organizationId, name: form.get("name"), code: form.get("code") });
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
    const db = await createClient();
    const { error } = await db.rpc("create_lecturer_faculty", { p_name: parsed.data.name, p_code: parsed.data.code });
    if (error) return fail(error);
    return success("Fakultas berhasil ditambahkan di institusi Anda.");
  } catch (error) { return fail(error); }
}

export async function createLecturerStudyProgramAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    await requireRoleOrThrow("lecturer");
    const parsed = studyProgramSchema.safeParse({ facultyId: form.get("facultyId"), name: form.get("name"), code: form.get("code"), degreeLevel: form.get("degreeLevel") });
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
    const db = await createClient();
    const { error } = await db.rpc("create_lecturer_study_program", { p_faculty_id: parsed.data.facultyId, p_name: parsed.data.name, p_code: parsed.data.code, p_degree_level: parsed.data.degreeLevel });
    if (error) return fail(error);
    return success("Program studi / jurusan berhasil ditambahkan.");
  } catch (error) { return fail(error); }
}

export async function createLecturerAcademicPeriodAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    await requireRoleOrThrow("lecturer");
    const parsed = academicPeriodSchema.safeParse({ name: form.get("name"), code: form.get("code"), startDate: form.get("startDate"), endDate: form.get("endDate"), isActive: form.get("isActive") === "on" });
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
    const db = await createClient();
    const { error } = await db.rpc("create_lecturer_academic_period", { p_name: parsed.data.name, p_code: parsed.data.code, p_start_date: parsed.data.startDate, p_end_date: parsed.data.endDate, p_is_active: parsed.data.isActive });
    if (error) return fail(error);
    return success("Periode akademik berhasil ditambahkan.");
  } catch (error) { return fail(error); }
}

export async function createLecturerCourseAction(_state: FormState, form: FormData): Promise<FormState> {
  try {
    await requireRoleOrThrow("lecturer");
    const parsed = courseSchema.safeParse({ studyProgramId: form.get("studyProgramId"), name: form.get("name"), code: form.get("code"), credits: form.get("credits"), description: form.get("description") ?? undefined });
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
    const db = await createClient();
    const { error } = await db.rpc("create_lecturer_course", { p_study_program_id: parsed.data.studyProgramId, p_name: parsed.data.name, p_code: parsed.data.code, p_credits: parsed.data.credits, p_description: parsed.data.description ?? null });
    if (error) return fail(error);
    return success("Mata kuliah berhasil ditambahkan.");
  } catch (error) { return fail(error); }
}