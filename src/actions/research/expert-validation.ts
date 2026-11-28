/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import type { FormState } from "@/actions/administration/accounts";
import { toActionError } from "@/lib/errors";
import {
  CONCLUSIONS,
  getSheet,
  sheetItems,
  SHEET_KEYS,
} from "@/lib/research/expert-validation";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const PATH = "/app/admin/expert-validation";

const headerSchema = z.object({
  sheet: z.enum(SHEET_KEYS as [string, ...string[]], {
    message: "Lembar validasi tidak dikenal.",
  }),
  validatorName: z.string().trim().min(3, "Nama validator minimal 3 karakter.").max(200),
  expertise: z.string().trim().min(1, "Bidang keahlian wajib diisi.").max(200),
  institution: z.string().trim().min(1, "Jabatan dan instansi wajib diisi.").max(300),
  validatedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid."),
  suggestions: z.string().trim().max(5000, "Saran terlalu panjang."),
  conclusion: z.enum(CONCLUSIONS, { message: "Pilih simpulan validator." }),
});

const ratingSchema = z.coerce.number().int().min(1).max(4);

export async function saveExpertValidationAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const admin = await requireRoleOrThrow("admin", "lecturer");

    const parsed = headerSchema.safeParse({
      sheet: formData.get("sheet"),
      validatorName: formData.get("validatorName"),
      expertise: formData.get("expertise"),
      institution: formData.get("institution"),
      validatedOn: formData.get("validatedOn"),
      suggestions: formData.get("suggestions") ?? "",
      conclusion: formData.get("conclusion"),
    });
    if (!parsed.success) {
      return { fieldErrors: parsed.error.flatten().fieldErrors };
    }

    const sheet = getSheet(parsed.data.sheet);
    if (!sheet) return { error: "Lembar validasi tidak dikenal." };

    const scores: Record<string, number> = {};
    const missing: string[] = [];
    for (const item of sheetItems(sheet)) {
      const rating = ratingSchema.safeParse(formData.get(`score_${item.code}`));
      if (rating.success) scores[item.code] = rating.data;
      else missing.push(item.code);
    }
    if (missing.length > 0) {
      return { error: `Skor belum diisi untuk butir ${missing.join(", ")}.` };
    }

    const supabase = await createClient();
    const { error } = await supabase.from("expert_validations").insert({
      organization_id: admin.organizationId,
      sheet: sheet.key,
      validator_name: parsed.data.validatorName,
      expertise: parsed.data.expertise,
      institution: parsed.data.institution,
      validated_on: parsed.data.validatedOn,
      scores,
      suggestions: parsed.data.suggestions,
      conclusion: parsed.data.conclusion,
      created_by: admin.id,
    });
    if (error) return fail(error);

    revalidatePath(PATH);
    revalidatePath(PATH.replace("/admin/", "/lecturer/"));
    return { ok: true, message: `Lembar ${sheet.key} dari ${parsed.data.validatorName} tersimpan.` };
  } catch (error) {
    return fail(error);
  }
}

export async function deleteExpertValidationAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    await requireRoleOrThrow("admin", "lecturer");
    const id = z.string().uuid().safeParse(formData.get("id"));
    if (!id.success) return { error: "Data validasi tidak valid." };

    const supabase = await createClient();
    const { error } = await supabase.from("expert_validations").delete().eq("id", id.data);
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
