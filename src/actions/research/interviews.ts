/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  INTERVIEW_GUIDES,
  type InterviewKey,
} from "@/content/instruments/questionnaires";
import {
  researchFail,
  type ResearchActionResult,
} from "@/lib/research/action-result";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const interviewSchema = z.object({
  id: z.string().uuid().nullable(),
  classId: z.string().uuid("Pilih kelas."),
  guideKey: z.enum(
    Object.keys(INTERVIEW_GUIDES) as [InterviewKey, ...InterviewKey[]],
  ),
  interviewee: z
    .string()
    .trim()
    .min(2, "Isi nama narasumber.")
    .max(200, "Nama narasumber terlalu panjang."),
  answers: z.record(
    z.string().regex(/^W[0-9]{1,2}$/),
    z.string().max(8000, "Catatan terlalu panjang."),
  ),
  summary: z.string().max(8000, "Ringkasan terlalu panjang."),
});

export async function saveInterviewAction(
  input: unknown,
): Promise<ResearchActionResult<{ id: string }>> {
  try {
    await requireRoleOrThrow("lecturer", "admin");
    const parsed = interviewSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Catatan tidak valid." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("research_interview_save", {
      p_id: parsed.data.id,
      p_class_id: parsed.data.classId,
      p_guide_key: parsed.data.guideKey,
      p_interviewee: parsed.data.interviewee,
      p_answers: parsed.data.answers,
      p_summary: parsed.data.summary.trim() || null,
    });
    if (error) return researchFail(error);

    revalidatePath("/app/lecturer/research/interviews");
    revalidatePath("/app/admin/research/interviews");
    return { ok: true, data: { id: data as string } };
  } catch (error) {
    return researchFail(error);
  }
}
