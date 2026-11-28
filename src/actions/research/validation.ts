/** @format */

"use server";

import { createHash, randomBytes } from "node:crypto";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  VALIDATION_SHEET_KEYS,
  validationItemCodes,
  type ValidationSheetKey,
} from "@/content/instruments/expert-validation";
import {
  researchFail,
  type ResearchActionResult,
} from "@/lib/research/action-result";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const sheetKey = z.enum(
  VALIDATION_SHEET_KEYS as unknown as [ValidationSheetKey, ...ValidationSheetKey[]],
);

/** Token mentah hanya hidup di tautan; basis data menyimpan hash SHA-256. */
function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// === Admin =================================================================

const validatorSchema = z.object({
  fullName: z.string().trim().min(3, "Nama validator minimal 3 karakter.").max(200),
  expertise: z.string().trim().min(2, "Pilih bidang keahlian.").max(200),
  institution: z.string().trim().min(2, "Isi asal instansi.").max(200),
  sheets: z.array(sheetKey).min(1, "Pilih sekurang-kurangnya satu lembar."),
  validDays: z.coerce.number().int().min(1).max(120),
});

/**
 * Tautan dikembalikan sekali saja. Bila hilang, admin mencabut tautan lama
 * dan membuat yang baru, karena token tidak dapat dipulihkan dari hash.
 */
export async function createValidatorAction(
  input: unknown,
): Promise<ResearchActionResult<{ token: string }>> {
  try {
    await requireRoleOrThrow("admin");
    const parsed = validatorSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Data tidak valid." };
    }

    const token = randomBytes(32).toString("base64url");
    const expiresAt = new Date(
      Date.now() + parsed.data.validDays * 24 * 60 * 60 * 1000,
    ).toISOString();

    const supabase = await createClient();
    const { error } = await supabase.rpc("research_validator_create", {
      p_full_name: parsed.data.fullName,
      p_expertise: parsed.data.expertise,
      p_institution: parsed.data.institution,
      p_sheets: [...new Set(parsed.data.sheets)].sort(),
      p_token_hash: hashToken(token),
      p_expires_at: expiresAt,
    });
    if (error) return researchFail(error);

    revalidatePath("/app/admin/research/validation");
    return { ok: true, data: { token } };
  } catch (error) {
    return researchFail(error);
  }
}

export async function revokeValidatorAction(
  validatorId: unknown,
): Promise<ResearchActionResult> {
  try {
    await requireRoleOrThrow("admin");
    const parsed = z.string().uuid().safeParse(validatorId);
    if (!parsed.success) return { error: "Validator tidak valid." };

    const supabase = await createClient();
    const { error } = await supabase.rpc("research_validator_revoke", {
      p_validator_id: parsed.data,
    });
    if (error) return researchFail(error);

    revalidatePath("/app/admin/research/validation");
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}

// === Validator (publik, lewat token) =======================================

const tokenSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{43}$/, "Tautan tidak valid.");

const responseSchema = z.object({
  token: tokenSchema,
  sheet: sheetKey,
  scores: z.record(z.string(), z.number().int().min(1).max(4)),
  suggestion: z.string().max(8000, "Saran terlalu panjang."),
  conclusion: z.enum(["a", "b", "c", "d"]).nullable(),
  submit: z.boolean(),
});

export async function saveValidationAction(
  input: unknown,
): Promise<ResearchActionResult> {
  try {
    const parsed = responseSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Isian tidak valid." };
    }

    const codes = new Set(validationItemCodes(parsed.data.sheet));
    if (!Object.keys(parsed.data.scores).every((code) => codes.has(code))) {
      return { error: "Format skor tidak valid." };
    }

    const tokenHash = hashToken(parsed.data.token);
    await withAuditedAdmin(
      {
        actorId: null,
        action: parsed.data.submit
          ? "research_validation_submitted"
          : "research_validation_saved",
        subjectTable: "expert_validation_responses",
      },
      async (client) => {
        const { error } = await client.rpc("research_validation_save", {
          p_token_hash: tokenHash,
          p_sheet: parsed.data.sheet,
          p_scores: parsed.data.scores,
          p_suggestion: parsed.data.suggestion.trim() || null,
          p_conclusion: parsed.data.conclusion,
          p_submit: parsed.data.submit,
        });
        if (error) throw error;
      },
    );

    revalidatePath("/app/admin/research/validation");
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}
