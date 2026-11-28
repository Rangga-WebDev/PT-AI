/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import {
  QUESTIONNAIRES,
  questionnaireItemCodes,
  type QuestionnaireKey,
} from "@/content/instruments/questionnaires";
import {
  researchFail,
  type ResearchActionResult,
} from "@/lib/research/action-result";
import type {
  StudentSessionView,
  TestStartView,
} from "@/lib/research/instrument-types";
import { requireRoleOrThrow, requireUserOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const uuid = z.string().uuid("Data tidak valid.");
const questionnaireKey = z.enum(
  Object.keys(QUESTIONNAIRES) as [QuestionnaireKey, ...QuestionnaireKey[]],
);

function revalidateClass(classId: string) {
  revalidatePath(`/app/lecturer/classes/${classId}/instruments`);
  revalidatePath(`/app/student/classes/${classId}/instruments`);
}

// === Dosen: kelompok dan sesi ==============================================

const groupSchema = z.object({
  classId: uuid,
  group: z.enum(["experiment", "control"], {
    message: "Pilih kelompok eksperimen atau kontrol.",
  }),
});

export async function setClassGroupAction(
  input: unknown,
): Promise<ResearchActionResult> {
  try {
    await requireUserOrThrow();
    const parsed = groupSchema.safeParse(input);
    if (!parsed.success) return { error: parsed.error.issues[0]!.message };

    const supabase = await createClient();
    const { error } = await supabase.rpc("research_set_class_group", {
      p_class_id: parsed.data.classId,
      p_group: parsed.data.group,
    });
    if (error) return researchFail(error);

    revalidateClass(parsed.data.classId);
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}

const sessionSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("ct_test"),
    classId: uuid,
    purpose: z.enum(["pretest", "posttest"]),
  }),
  z.object({
    kind: z.literal("questionnaire"),
    classId: uuid,
    instrumentKey: questionnaireKey,
  }),
]);

export async function createSessionAction(
  input: unknown,
): Promise<ResearchActionResult> {
  try {
    await requireUserOrThrow();
    const parsed = sessionSchema.safeParse(input);
    if (!parsed.success) return { error: "Sesi tidak valid." };

    const supabase = await createClient();
    const { error } = await supabase.rpc("research_session_create", {
      p_class_id: parsed.data.classId,
      p_kind: parsed.data.kind,
      ...(parsed.data.kind === "ct_test"
        ? { p_purpose: parsed.data.purpose }
        : { p_instrument_key: parsed.data.instrumentKey }),
    });
    if (error) return researchFail(error);

    revalidateClass(parsed.data.classId);
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}

const statusSchema = z.object({
  classId: uuid,
  sessionId: uuid,
  status: z.enum(["open", "closed"]),
});

export async function setSessionStatusAction(
  input: unknown,
): Promise<ResearchActionResult> {
  try {
    await requireUserOrThrow();
    const parsed = statusSchema.safeParse(input);
    if (!parsed.success) return { error: "Status sesi tidak valid." };

    const supabase = await createClient();
    const { error } = await supabase.rpc("research_session_set_status", {
      p_session_id: parsed.data.sessionId,
      p_status: parsed.data.status,
    });
    if (error) return researchFail(error);

    revalidateClass(parsed.data.classId);
    revalidatePath("/app/admin/research/scoring");
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}

// === Mahasiswa: tes daring =================================================

export async function startTestAction(
  sessionId: unknown,
): Promise<ResearchActionResult<TestStartView>> {
  try {
    await requireRoleOrThrow("student");
    const parsed = uuid.safeParse(sessionId);
    if (!parsed.success) return { error: "Sesi tidak valid." };

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("research_test_start", {
      p_session_id: parsed.data,
    });
    if (error) return researchFail(error);

    return { ok: true, data: data as unknown as TestStartView };
  } catch (error) {
    return researchFail(error);
  }
}

const answersSchema = z.object({
  attemptId: uuid,
  answers: z.record(
    z.string().regex(/^([1-9]|1[0-2])$/),
    z.string().max(10000, "Jawaban terlalu panjang."),
  ),
  submit: z.boolean(),
});

export async function saveTestAction(
  input: unknown,
): Promise<
  ResearchActionResult<{ savedAt: string; submittedAt: string | null }>
> {
  try {
    await requireRoleOrThrow("student");
    const parsed = answersSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Jawaban tidak valid." };
    }

    const supabase = await createClient();
    const { data, error } = await supabase.rpc("research_test_save", {
      p_attempt_id: parsed.data.attemptId,
      p_answers: parsed.data.answers,
      p_submit: parsed.data.submit,
    });
    if (error) return researchFail(error);

    return {
      ok: true,
      data: data as unknown as { savedAt: string; submittedAt: string | null },
    };
  } catch (error) {
    return researchFail(error);
  }
}

// === Mahasiswa: angket =====================================================

const questionnaireSchema = z.object({
  classId: uuid,
  sessionId: uuid,
  answers: z.record(z.string(), z.number().int().min(1).max(4)),
  openAnswer: z.string().max(4000, "Jawaban terbuka terlalu panjang."),
});

export async function submitQuestionnaireAction(
  input: unknown,
): Promise<ResearchActionResult> {
  try {
    await requireRoleOrThrow("student");
    const parsed = questionnaireSchema.safeParse(input);
    if (!parsed.success) {
      return { error: parsed.error.issues[0]?.message ?? "Angket tidak valid." };
    }

    const supabase = await createClient();
    // Kunci angket diambil dari sesi di server, bukan dari klien, supaya
    // jawaban tidak dapat dicatat untuk angket lain.
    const { data: sessions, error: sessionError } = await supabase.rpc(
      "research_student_sessions",
      { p_class_id: parsed.data.classId },
    );
    if (sessionError) return researchFail(sessionError);
    const session = (
      (sessions as unknown as StudentSessionView[] | null) ?? []
    ).find((row) => row.id === parsed.data.sessionId);
    const key = questionnaireKey.safeParse(session?.instrumentKey);
    if (!session || session.kind !== "questionnaire" || !key.success) {
      return { error: "Angket tidak ditemukan." };
    }

    const codes = questionnaireItemCodes(key.data);
    const keys = Object.keys(parsed.data.answers);
    if (
      keys.length !== codes.length ||
      !codes.every((code) => code in parsed.data.answers)
    ) {
      return { error: "Jawab semua pernyataan sebelum mengirim." };
    }

    const { error } = await supabase.rpc("research_questionnaire_submit", {
      p_session_id: parsed.data.sessionId,
      p_answers: parsed.data.answers,
      p_open_answer: parsed.data.openAnswer.trim() || null,
    });
    if (error) return researchFail(error);

    revalidateClass(parsed.data.classId);
    return { ok: true };
  } catch (error) {
    return researchFail(error);
  }
}
