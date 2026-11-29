/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/actions/administration/accounts";
import { toActionError } from "@/lib/errors";
import { GROUPS, ITEMS, type SheetMarks } from "@/lib/research/critical-thinking-test";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";

const PATH = "/app/admin/critical-thinking-test";

const headerSchema = z.object({
  testSet: z.enum(["A", "B"], { message: "Pilih perangkat tes." }),
  group: z.enum(GROUPS, { message: "Pilih kelompok." }),
  sheetCode: z
    .string()
    .trim()
    .regex(/^[A-Za-z0-9._-]{1,40}$/, "Kode lembar hanya huruf, angka, titik, garis bawah, atau tanda hubung (maks. 40)."),
  raterNo: z.coerce.number().int().refine((n) => n === 1 || n === 2, "Pilih penilai ke-1 atau ke-2."),
  raterName: z.string().trim().min(2, "Kode/nama penilai minimal 2 karakter.").max(120),
  note: z.string().trim().max(2000, "Catatan terlalu panjang."),
});

export async function saveTestScoreAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const admin = await requireRoleOrThrow("admin", "lecturer");
    const parsed = headerSchema.safeParse({
      testSet: formData.get("testSet"),
      group: formData.get("group"),
      sheetCode: formData.get("sheetCode"),
      raterNo: formData.get("raterNo"),
      raterName: formData.get("raterName"),
      note: formData.get("note") ?? "",
    });
    if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

    const marks: SheetMarks = {};
    for (const item of ITEMS) {
      const u = [1, 2, 3, 4].map((k) => formData.get(`i${item.no}_u${k}`) === "on") as [
        boolean, boolean, boolean, boolean,
      ];
      const blank = formData.get(`i${item.no}_blank`) === "on";
      marks[String(item.no)] = { u: blank ? [false, false, false, false] : u, blank };
    }

    const supabase = await createClient();
    // Lembar dari aplikasi: kelompok diambil dari data responden agar penilai tetap buta kelompok.
    const { data: inApp } = await supabase.rpc("ct_sheet_answers", { p_code: parsed.data.sheetCode });
    const fromApp = inApp?.[0];
    if (fromApp && fromApp.test_set !== parsed.data.testSet) {
      return { error: `Kode ${parsed.data.sheetCode} adalah lembar Perangkat ${fromApp.test_set}.` };
    }
    const group = (fromApp?.study_group as typeof parsed.data.group | null) ?? parsed.data.group;
    const { error } = await supabase.from("ct_test_scores").upsert(
      {
        organization_id: admin.organizationId,
        test_set: parsed.data.testSet,
        study_group: group,
        sheet_code: parsed.data.sheetCode,
        rater_no: parsed.data.raterNo,
        rater_name: parsed.data.raterName,
        marks: marks as unknown as Json,
        note: parsed.data.note,
        created_by: admin.id,
        updated_at: new Date().toISOString(),
      },
      { onConflict: "organization_id,test_set,sheet_code,rater_no" },
    );
    if (error) return fail(error);

    revalidatePath(PATH);
    revalidatePath(PATH.replace("/admin/", "/lecturer/"));
    return {
      ok: true,
      message: `Lembar ${parsed.data.sheetCode} (Perangkat ${parsed.data.testSet}, penilai ${parsed.data.raterNo}) tersimpan.`,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteTestScoreAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    await requireRoleOrThrow("admin", "lecturer");
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return { error: "Data penyekoran tidak valid." };
    const supabase = await createClient();
    const { error } = await supabase.from("ct_test_scores").delete().eq("id", id.data);
    if (error) return fail(error);
    revalidatePath(PATH);
    revalidatePath(PATH.replace("/admin/", "/lecturer/"));
    return { ok: true };
  } catch (error) {
    return fail(error);
  }
}

function fail(error: unknown): FormState {
  const result = toActionError(error);
  return result.ok ? {} : { error: result.error };
}
