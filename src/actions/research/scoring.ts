/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { SCORING_ELEMENT_CODES } from "@/content/instruments/critical-thinking-scoring";
import {
  researchFail,
  type ResearchActionResult,
} from "@/lib/research/action-result";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const uuid = z.string().uuid("Data tidak valid.");

function revalidateScoring() {
  revalidatePath("/app/admin/research/scoring");
  revalidatePath("/app/lecturer/scoring");
}

// === Admin =================================================================

const assignSchema = z.object({
  sessionId: uuid,
  slot: z.union([z.literal(1), z.literal(2)]),
  raterId: uuid,
});

export async function assignRaterAction(
  input: unknown,
): Promise<ResearchActionResult> {
  try {
    await requireRoleOrThrow("admin");
    const parsed = assignSchema.safeParse(input);
    if (!parsed.success) return { error: "Pilih penilai yang valid." };

    const supabase = await createClient();
    const { error } = await supabase.rpc("research_rater_assign", {
      p_session_id: parsed.data.sessionId,
      p_slot: parsed.data.slot,
      p_rater_id: parsed.data.raterId,
    });
    if (error) return researchFail(error);

    revalidateScoring();
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}

const sampleSchema = z.object({
  sessionId: uuid,
  percent: z.coerce.number().int().min(30, "Sampel minimal 30%.").max(100),
});

export async function drawSampleAction(
  input: unknown,
): Promise<ResearchActionResult<number>> {
  try {
    await requireRoleOrThrow("admin");
    const parsed = sampleSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Sampel tidak valid." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("research_draw_sample", {
      p_session_id: parsed.data.sessionId,
      p_percent: parsed.data.percent,
    });
    if (error) return researchFail(error);

    revalidateScoring();
    return { ok: true, data: data ?? 0 };
  } catch (error) {
    return researchFail(error);
  }
}

const resolveSchema = z.object({
  attemptId: uuid,
  item: z.number().int().min(1).max(12),
  score: z.number().int().min(0).max(4),
  method: z.enum(["discussion", "arbiter"]),
  reason: z
    .string()
    .trim()
    .min(5, "Tuliskan alasan penyelesaian (minimal 5 karakter).")
    .max(1000),
});

export async function resolveItemAction(
  input: unknown,
): Promise<ResearchActionResult> {
  try {
    await requireRoleOrThrow("admin");
    const parsed = resolveSchema.safeParse(input);
    if (!parsed.success) {
      return {
        error: parsed.error.issues[0]?.message ?? "Penyelesaian tidak valid.",
      };
    }

    const supabase = await createClient();
    const { error } = await supabase.rpc("research_resolve_item", {
      p_attempt_id: parsed.data.attemptId,
      p_item: parsed.data.item,
      p_score: parsed.data.score,
      p_method: parsed.data.method,
      p_reason: parsed.data.reason,
    });
    if (error) return researchFail(error);

    revalidateScoring();
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}

export async function finalizeSessionAction(
  sessionId: unknown,
): Promise<ResearchActionResult<number>> {
  try {
    await requireRoleOrThrow("admin");
    const parsed = uuid.safeParse(sessionId);
    if (!parsed.success) return { error: "Sesi tidak valid." };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("research_finalize_session", {
      p_session_id: parsed.data,
    });
    if (error) return researchFail(error);

    revalidateScoring();
    return { ok: true, data: data ?? 0 };
  } catch (error) {
    return researchFail(error);
  }
}

// === Penilai ===============================================================

const markingSchema = z.object({
  attemptId: uuid,
  marking: z.record(
    z.string().regex(/^([1-9]|1[0-2])$/),
    z.object({
      met: z.array(z.enum(SCORING_ELEMENT_CODES as [string, ...string[]])),
      related: z.boolean(),
    }),
  ),
  notes: z.string().max(4000, "Catatan terlalu panjang."),
  submit: z.boolean(),
});

export async function saveRaterScoreAction(
  input: unknown,
): Promise<
  ResearchActionResult<{
    itemScores: Record<string, number>;
    flagged: number[];
    total: number;
  }>
> {
  try {
    await requireRoleOrThrow("lecturer");
    const parsed = markingSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Skor tidak valid." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("research_rater_save", {
      p_attempt_id: parsed.data.attemptId,
      p_marking: parsed.data.marking,
      p_notes: parsed.data.notes.trim() || null,
      p_submit: parsed.data.submit,
    });
    if (error) return researchFail(error);

    if (parsed.data.submit) revalidateScoring();
    return {
      ok: true,
      data: data as unknown as {
        itemScores: Record<string, number>;
        flagged: number[];
        total: number;
      },
    };
  } catch (error) {
    return researchFail(error);
  }
}
