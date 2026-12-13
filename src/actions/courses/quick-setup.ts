/** @format */

"use server";

import { createHash } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { containsQuote } from "@/lib/agents/engine";
import { draftEngineExplanation, preferredEngineSchema } from "@/lib/agents/engine-diagnostics";

import {
  quickSetupDraftSchema,
  QUICK_SETUP_DOCUMENT_TYPES,
} from "@/lib/ai/quick-setup-schema";
import { toActionError } from "@/lib/errors";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import {
  consumeRateLimit,
  RATE_LIMIT_MESSAGE,
} from "@/server/services/rate-limit";
import { createClient } from "@/lib/supabase/server";
import {
  generateQuickSetupDraft,
  QUICK_SETUP_MESSAGE,
} from "@/server/ai/quick-setup";
import {
  applyQuickSetupDraft,
  previewQuickSetupApply,
  APPLY_MESSAGE,
} from "@/server/services/quick-setup-apply";

import type { ApplyPlan } from "@/lib/ai/apply-plan";
import type { FormState } from "@/actions/administration/accounts";

const generateSchema = z.object({
  classId: z.string().uuid("Kelas tidak valid."),
  resourceId: z.string().uuid("Dokumen tidak valid."),
  documentType: z.enum(QUICK_SETUP_DOCUMENT_TYPES, {
    message: "Jenis dokumen tidak dikenal.",
  }),
  preferredEngine: preferredEngineSchema.default("mandiri"),
  instruction: z.string().trim().max(1000).optional(),
});

const draftIdSchema = z.object({
  draftId: z.string().uuid("Draf tidak valid."),
  classId: z.string().uuid("Kelas tidak valid."),
});

function revalidateQuickSetup(classId: string): void {
  revalidatePath(`/app/lecturer/classes/${classId}/quick-setup`);
}

function fail(error: unknown): FormState {
  const result = toActionError(error);
  return result.ok ? {} : { error: result.error };
}

export async function generateQuickSetupDraftAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const parsed = generateSchema.safeParse({
      classId: formData.get("classId"),
      resourceId: formData.get("resourceId"),
      documentType: formData.get("documentType"),
      preferredEngine: formData.get("preferredEngine") ?? undefined,
      instruction: formData.get("instruction") ?? undefined,
    });

    if (!parsed.success) {
      return { fieldErrors: parsed.error.flatten().fieldErrors };
    }

    const lecturer = await requireLecturerOfClass(parsed.data.classId);

    if (!(await consumeRateLimit("quick_setup"))) {
      return { error: RATE_LIMIT_MESSAGE.quick_setup };
    }

    const generation = await generateQuickSetupDraft({
      classId: parsed.data.classId,
      resourceId: parsed.data.resourceId,
      documentType: parsed.data.documentType,
      preferredEngine: parsed.data.preferredEngine,
      instruction: parsed.data.instruction,
    });

    if (!generation.ok) {
      return { error: QUICK_SETUP_MESSAGE[generation.reason] };
    }

    const supabase = await createClient();
    const { provenance } = generation;

    // Provenance disimpan bersama permintaannya: checksum dan waktu ekstraksi
    // membuktikan salinan dokumen mana yang dibaca AI, bukan sekadar mana
    // dokumennya.
    const { error } = await supabase.from("ai_material_drafts").insert({
      class_id: parsed.data.classId,
      requested_by: lecturer.id,
      source_resource_id: provenance.resourceId,
      grounding: "source_bound",
      instruction: {
        documentType: provenance.documentType,
        instruction: provenance.instruction,
        resourceTitle: provenance.resourceTitle,
        checksum: provenance.checksum,
        extractedAt: provenance.extractedAt,
        truncated: provenance.truncated,
        preferredEngine: parsed.data.preferredEngine,
        fallbackReason: provenance.fallbackReason ?? null,
        ...(provenance.externalFailureCategory ? { externalFailureCategory: provenance.externalFailureCategory } : {}),
        sourceTextHash: provenance.sourceTextHash ?? null,
      },
      output: JSON.stringify(generation.draft),
      model: provenance.model,
      prompt_version: provenance.promptVersion,
    });

    if (error) return fail(error);

    revalidateQuickSetup(parsed.data.classId);
    return {
      ok: true,
      message:
        `Draf tersusun. Tinjau sebelum dipakai — belum diterapkan ke kelas. ${draftEngineExplanation(provenance.model, provenance)}`,
    };
  } catch (error) {
    return fail(error);
  }
}

export async function updateQuickSetupDraftAction(input: {
  draftId: string;
  classId: string;
  draft: unknown;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  try {
    const identity = draftIdSchema.safeParse(input);
    if (!identity.success) {
      return { ok: false, error: "Draf tidak valid." };
    }

    await requireLecturerOfClass(identity.data.classId);

    // Suntingan dosen melewati skema yang sama dengan keluaran AI; tidak ada
    // jalur yang menyimpan bentuk lain.
    const parsed = quickSetupDraftSchema.safeParse(input.draft);
    if (!parsed.success) {
      return { ok: false, error: "Perubahan tidak sesuai format draf." };
    }

    const supabase = await createClient();
    const quotes = [...parsed.data.learningOutcomes, ...parsed.data.meetings]
      .flatMap((item) => item.sourceExcerpt ? [item.sourceExcerpt] : []);
    if (quotes.length) {
      const { data: existing } = await supabase.from("ai_material_drafts")
        .select("source_resource_id, instruction").eq("id", identity.data.draftId)
        .eq("class_id", identity.data.classId).eq("status", "draft").maybeSingle();
      if (!existing?.source_resource_id) return { ok: false, error: "Draf sumber tidak tersedia pada kelas ini." };
      const { data: source } = await supabase.from("learning_resources")
        .select("extracted_text, extraction_status").eq("id", existing.source_resource_id)
        .eq("class_id", identity.data.classId).is("deleted_at", null).maybeSingle();
      const metadata = existing.instruction as { sourceTextHash?: string } | null;
      if (source?.extraction_status !== "succeeded" || !source.extracted_text ||
        (metadata?.sourceTextHash && metadata.sourceTextHash !== createHash("sha256").update(source.extracted_text).digest("hex")) ||
        quotes.some((quote) => !containsQuote(source.extracted_text!, quote))) {
        return { ok: false, error: "Kutipan atau materi sumber berubah. Susun draf baru dari sumber yang terbaca; kutipan rekaan tidak dapat disimpan." };
      }
    }
    const { error } = await supabase
      .from("ai_material_drafts")
      .update({ output: JSON.stringify(parsed.data) })
      .eq("id", identity.data.draftId)
      .eq("class_id", identity.data.classId)
      .eq("status", "draft");

    if (error) {
      const mapped = toActionError(error);
      return {
        ok: false,
        error: mapped.ok ? "Gagal menyimpan." : mapped.error,
      };
    }

    revalidateQuickSetup(identity.data.classId);
    return { ok: true };
  } catch (error) {
    const mapped = toActionError(error);
    return { ok: false, error: mapped.ok ? "Gagal menyimpan." : mapped.error };
  }
}

async function setDraftStatus(
  formData: FormData,
  status: "approved" | "discarded",
  message: string,
): Promise<FormState> {
  try {
    const parsed = draftIdSchema.safeParse({
      draftId: formData.get("draftId"),
      classId: formData.get("classId"),
    });

    if (!parsed.success) {
      return { fieldErrors: parsed.error.flatten().fieldErrors };
    }

    const lecturer = await requireLecturerOfClass(parsed.data.classId);
    const supabase = await createClient();

    const patch =
      status === "approved"
        ? {
            status,
            approved_by: lecturer.id,
            approved_at: new Date().toISOString(),
          }
        : { status };

    const { error } = await supabase
      .from("ai_material_drafts")
      .update(patch)
      .eq("id", parsed.data.draftId);

    if (error) return fail(error);

    revalidateQuickSetup(parsed.data.classId);
    return { ok: true, message };
  } catch (error) {
    return fail(error);
  }
}

/**
 * Menyetujui berarti "inilah yang saya baca dan saya terima". Draf menjadi
 * beku, dan barulah ia boleh diterapkan ke kelas lewat aksi tersendiri.
 */
export async function approveQuickSetupDraftAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  return setDraftStatus(
    formData,
    "approved",
    "Draf disetujui. Penerapan ke struktur kelas belum dilakukan.",
  );
}

export async function discardQuickSetupDraftAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  return setDraftStatus(formData, "discarded", "Draf dibuang.");
}

export type PreviewState =
  | { ok: true; plan: ApplyPlan }
  | { ok: false; error: string };

export async function previewQuickSetupApplyAction(input: {
  draftId: string;
  classId: string;
}): Promise<PreviewState> {
  try {
    const parsed = draftIdSchema.safeParse(input);
    if (!parsed.success) return { ok: false, error: "Draf tidak valid." };

    const result = await previewQuickSetupApply(
      parsed.data.draftId,
      parsed.data.classId,
    );

    return result.ok
      ? { ok: true, plan: result.plan }
      : { ok: false, error: APPLY_MESSAGE[result.reason] };
  } catch (error) {
    const mapped = toActionError(error);
    return {
      ok: false,
      error: mapped.ok ? "Pratinjau gagal disusun." : mapped.error,
    };
  }
}

/**
 * Penerapan hanya menambahkan pertemuan yang belum ada. Tidak ada yang
 * ditimpa, tidak ada yang diterbitkan, dan kandidat PINTARA tetap sebatas usulan.
 */
export async function applyQuickSetupDraftAction(
  _prevState: FormState,
  formData: FormData,
): Promise<FormState> {
  try {
    const parsed = draftIdSchema.safeParse({
      draftId: formData.get("draftId"),
      classId: formData.get("classId"),
    });

    if (!parsed.success) {
      return { fieldErrors: parsed.error.flatten().fieldErrors };
    }

    const result = await applyQuickSetupDraft(
      parsed.data.draftId,
      parsed.data.classId,
    );

    if (!result.ok) {
      return { error: APPLY_MESSAGE[result.reason] };
    }

    revalidateQuickSetup(parsed.data.classId);
    revalidatePath(`/app/lecturer/classes/${parsed.data.classId}`);
    revalidatePath(`/app/lecturer/classes/${parsed.data.classId}/builder`);

    return {
      ok: true,
      message:
        result.skipped > 0
          ? `${result.created} pertemuan dibuat, ${result.skipped} dilewati karena sudah ada.`
          : `${result.created} pertemuan dibuat.`,
    };
  } catch (error) {
    return fail(error);
  }
}
