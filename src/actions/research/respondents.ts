/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/actions/administration/accounts";
import { toActionError } from "@/lib/errors";
import { ITEMS } from "@/lib/research/critical-thinking-test";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";

const STUDENT_PATH = "/app/student/critical-thinking-test";

const answersSchema = z.record(
  z.enum(ITEMS.map((i) => String(i.no)) as [string, ...string[]]),
  z.string().max(5000, "Jawaban per butir paling banyak 5.000 karakter."),
);

export type CtCallResult = { ok: true; id: string; sheetCode: string; submittedAt: string | null } | { ok: false; error: string };

const ERRORS: Record<string, string> = {
  not_open: "Tes belum dibuka oleh admin.",
  forbidden: "Anda tidak terdaftar pada kelas ini.",
  closed: "Lembar sudah dikumpulkan dan tidak dapat diubah.",
};

function rpcError(message: string): string {
  const key = Object.keys(ERRORS).find((k) => message.includes(k));
  return key ? ERRORS[key]! : "Gagal menghubungi server. Jawaban tetap di perangkat Anda.";
}

/** Mahasiswa memulai lembar Instrumen 1 pada perangkat yang sedang dibuka. */
export async function startCtTestAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    await requireRoleOrThrow("student");
    // Class is optional: every active student account may take the open test.
    const rawClass = formData.get("classId");
    const classId = rawClass ? z.string().uuid("Kelas tidak valid.").parse(rawClass) : null;
    const supabase = await createClient();
    const { error } = await supabase.rpc("ct_start", { p_class_id: classId as string });
    if (error) return { error: rpcError(error.message) };
    revalidatePath(STUDENT_PATH);
    return { ok: true };
  } catch (error) {
    const result = toActionError(error);
    return result.ok ? {} : { error: result.error };
  }
}

export async function saveCtTest(id: string, answers: Record<string, string>, submit: boolean): Promise<CtCallResult> {
  try {
    await requireRoleOrThrow("student");
    const parsed = answersSchema.safeParse(answers);
    if (!parsed.success) return { ok: false, error: parsed.error.issues[0]?.message ?? "Jawaban tidak valid." };
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("ct_save", {
      p_id: z.string().uuid().parse(id),
      p_answers: parsed.data as unknown as Json,
      p_submit: submit,
    });
    if (error || !data) return { ok: false, error: rpcError(error?.message ?? "") };
    if (submit) revalidatePath(STUDENT_PATH);
    return { ok: true, id: data.id, sheetCode: data.sheet_code, submittedAt: data.submitted_at };
  } catch {
    return { ok: false, error: "Gagal menghubungi server. Jawaban tetap di perangkat Anda." };
  }
}

/** Admin membuka atau menutup perangkat tes untuk mahasiswa. */
export async function setOpenTestSetAction(_prev: FormState, formData: FormData): Promise<FormState> {
  try {
    const admin = await requireRoleOrThrow("admin");
    const raw = String(formData.get("openSet") ?? "");
    const openSet = raw === "A" || raw === "B" || raw === "AB" ? raw : null;
    const supabase = await createClient();
    const { error } = await supabase.from("ct_test_status").upsert({
      organization_id: admin.organizationId,
      open_set: openSet,
      updated_by: admin.id,
      updated_at: new Date().toISOString(),
    });
    if (error) {
      const result = toActionError(error);
      return result.ok ? {} : { error: result.error };
    }
    revalidatePath("/app/admin/research-recap");
    revalidatePath(STUDENT_PATH);
    return { ok: true, message: openSet === "AB" ? "Uji coba terbatas dibuka: mahasiswa mengerjakan Perangkat A dan B." : openSet ? `Perangkat ${openSet} dibuka untuk mahasiswa.` : "Tes ditutup untuk mahasiswa." };
  } catch (error) {
    const result = toActionError(error);
    return result.ok ? {} : { error: result.error };
  }
}

/** Penilai memuat jawaban berdasarkan kode lembar saja (penyekoran buta). */
export async function loadSheetAnswers(
  code: string,
): Promise<{ ok: true; testSet: "A" | "B"; group: string | null; answers: Record<string, string> } | { ok: false; error: string }> {
  try {
    await requireRoleOrThrow("admin", "lecturer");
    const supabase = await createClient();
    const { data, error } = await supabase.rpc("ct_sheet_answers", {
      p_code: z.string().trim().regex(/^[A-Za-z0-9._-]{1,40}$/).parse(code),
    });
    const row = data?.[0];
    if (error || !row) return { ok: false, error: "Lembar dengan kode itu tidak ditemukan atau belum dikumpulkan." };
    return {
      ok: true,
      testSet: row.test_set === "B" ? "B" : "A",
      group: row.study_group,
      answers: (row.answers ?? {}) as Record<string, string>,
    };
  } catch {
    return { ok: false, error: "Kode lembar tidak valid." };
  }
}
