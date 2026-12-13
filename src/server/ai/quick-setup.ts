/** @format */

import "server-only";

import { createHash } from "node:crypto";
import { localQuickSetup, localSixUnitPlan, SOURCE_NEEDED } from "@/lib/agents/local-drafts";
import { MANDIRI_MODEL, MANDIRI_VERSION, containsQuote } from "@/lib/agents/engine";
import { MANDIRI_INSTRUCTION_NOTICE, type EngineDiagnostics, type PreferredEngine } from "@/lib/agents/engine-diagnostics";
import { executeAgent } from "./execution";
import {
  hasTraceableUnitExcerpts,
  trimUntraceableExcerpts,
  unitPlanProviderSchema,
  unitPlanSchema,
  type UnitPlan,
} from "@/lib/ai/unit-plan";
import {
  quickSetupDraftSchema,
  quickSetupProviderSchema,
  type QuickSetupDocumentType,
  type QuickSetupDraft,
} from "@/lib/ai/quick-setup-schema";
import { createClient } from "@/lib/supabase/server";
import { requireLecturerOfClass } from "@/lib/supabase/auth";

import { getProvider } from "./provider";
import {
  buildQuickSetupPrompt,
  QUICK_SETUP_PROMPT_VERSION,
  QUICK_SETUP_SYSTEM_INSTRUCTION,
  buildUnitPlanPrompt,
  UNIT_PLAN_PROMPT_VERSION,
  UNIT_PLAN_SYSTEM_INSTRUCTION,
  MAX_DOCUMENT_CHARS,
} from "./quick-setup-prompt";

export type QuickSetupFailure =
  | "forbidden"
  | "resource_not_found"
  | "extraction_pending"
  | "extraction_failed"
  | "provider_error"
  | "invalid_output"
  | "module_not_found"
  | "untraceable_output"
  | "insufficient_source"
  | "unknown";

export const QUICK_SETUP_MESSAGE: Record<QuickSetupFailure, string> = {
  insufficient_source: SOURCE_NEEDED,
  forbidden: "Anda tidak berwenang atas kelas atau dokumen ini.",
  resource_not_found: "Dokumen tidak ditemukan pada kelas ini.",
  extraction_pending:
    "Dokumen belum dapat dibaca. Tunggu proses ekstraksi selesai terlebih dahulu.",
  extraction_failed:
    "Dokumen belum dapat dibaca. Perbaiki proses ekstraksi terlebih dahulu.",
  provider_error:
    "Layanan AI sedang tidak dapat dihubungi. Coba lagi beberapa saat.",
  invalid_output:
    "Keluaran AI tidak sesuai format yang diizinkan sehingga tidak disimpan. Silakan coba lagi.",
  module_not_found: "Pertemuan tidak tersedia pada kelas ini.",
  untraceable_output:
    "Kutipan pada draf AI tidak sesuai materi sumber. Draf tidak disimpan; coba lagi.",
  unknown: "Terjadi kesalahan yang tidak terduga. Silakan coba lagi.",
};

export interface QuickSetupRequest {
  classId: string;
  resourceId: string;
  documentType: QuickSetupDocumentType;
  preferredEngine?: PreferredEngine;
  instruction?: string | undefined;
}

export interface QuickSetupProvenance extends EngineDiagnostics {
  resourceId: string;
  resourceTitle: string;
  checksum: string | null;
  extractedAt: string | null;
  documentType: QuickSetupDocumentType;
  instruction: string | null;
  model: string;
  promptVersion: number;
  truncated: boolean;
  sourceTextHash?: string;
}

export type QuickSetupGeneration =
  | { ok: true; draft: QuickSetupDraft; provenance: QuickSetupProvenance }
  | { ok: false; reason: QuickSetupFailure };

/**
 * Hubungan dokumen dengan kelas tidak pernah dipercaya dari klien: barisnya
 * dibaca ulang memakai sesi dosen, sehingga RLS yang memutuskan apakah dokumen
 * itu memang miliknya. Baris yang tidak terlihat berarti tidak berhak.
 */
async function loadReadableSource(
  request: Pick<QuickSetupRequest, "classId" | "resourceId">,
) {
  const supabase = await createClient();

  const { data } = await supabase
    .from("learning_resources")
    .select(
      "id, class_id, title, checksum, extraction_status, extracted_text, extracted_at",
    )
    .eq("id", request.resourceId)
    .eq("class_id", request.classId)
    .is("deleted_at", null)
    .maybeSingle();

  return data;
}

export async function generateQuickSetupDraft(
  request: QuickSetupRequest,
): Promise<QuickSetupGeneration> {
  try {
    await requireLecturerOfClass(request.classId);
  } catch {
    return { ok: false, reason: "forbidden" };
  }

  const source = await loadReadableSource(request);
  if (!source) return { ok: false, reason: "resource_not_found" };

  // Syarat mutlak: AI hanya boleh membaca isi yang benar-benar pernah terbaca.
  // Mengirim nama berkas saja lalu menyebutnya "membaca dokumen" adalah bohong.
  if (source.extraction_status !== "succeeded" || !source.extracted_text?.trim()) {
    return {
      ok: false,
      reason:
        source.extraction_status === "pending"
          ? "extraction_pending"
          : "extraction_failed",
    };
  }

  const supabase = await createClient();
  const { data: classItem } = await supabase
    .from("classes")
    .select("name, courses(name)")
    .eq("id", request.classId)
    .maybeSingle();

  const { prompt, truncated } = buildQuickSetupPrompt({
    documentType: request.documentType,
    documentTitle: source.title,
    documentText: source.extracted_text,
    lecturerInstruction: request.instruction ?? null,
    courseName: classItem?.courses?.name ?? "—",
    className: classItem?.name ?? "—",
  });

  const generation = await executeAgent(async (signal) => {
    const result = await getProvider().generateStructured({
      systemInstruction: QUICK_SETUP_SYSTEM_INSTRUCTION,
      prompt,
      schema: quickSetupProviderSchema as never,
      signal,
    });
    const parsed = safeParseGeneration(result.text);
    if (!parsed) throw new Error("invalid_output");
    if ([...parsed.learningOutcomes, ...parsed.meetings].some((item) => item.sourceExcerpt && !containsQuote(source.extracted_text!.slice(0, MAX_DOCUMENT_CHARS), item.sourceExcerpt))) throw new Error("untraceable_output");
    return parsed;
  }, () => localQuickSetup(source.extracted_text!.slice(0, MAX_DOCUMENT_CHARS), request.documentType), request.preferredEngine ?? "mandiri");
  if (generation.fallbackReason && request.instruction?.trim()) {
    generation.value.warnings.push(MANDIRI_INSTRUCTION_NOTICE);
  }
  if (truncated) generation.value.warnings = [...generation.value.warnings.slice(0, 19), "Dokumen dipotong; bagian akhir belum diproses."];

  return {
    ok: true,
    draft: generation.value,
    provenance: {
      resourceId: source.id,
      resourceTitle: source.title,
      checksum: source.checksum,
      extractedAt: source.extracted_at,
      documentType: request.documentType,
      instruction: request.instruction?.trim() || null,
      model: generation.model,
      preferredEngine: request.preferredEngine ?? "mandiri",
      fallbackReason: generation.fallbackReason,
      ...(generation.externalFailureCategory ? { externalFailureCategory: generation.externalFailureCategory } : {}),
      sourceTextHash: createHash("sha256").update(source.extracted_text).digest("hex"),
      promptVersion: generation.model === MANDIRI_MODEL ? MANDIRI_VERSION : QUICK_SETUP_PROMPT_VERSION,
      truncated,
    },
  };
}

/** JSON rusak dan JSON yang tidak lolos skema diperlakukan sama: ditolak. */
function safeParseGeneration(text: string): QuickSetupDraft | null {
  try {
    const result = quickSetupDraftSchema.safeParse(JSON.parse(text));
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export async function generateSixUnitDraft(request: {
  classId: string;
  moduleId: string;
  resourceId: string;
  preferredEngine?: PreferredEngine;
  instruction?: string | undefined;
}): Promise<
  | {
      ok: true;
      draft: UnitPlan;
      provenance: QuickSetupProvenance & {
        moduleId: string;
        moduleTitle: string;
        sourceTextHash: string;
      };
    }
  | { ok: false; reason: QuickSetupFailure }
> {
  try {
    await requireLecturerOfClass(request.classId);
  } catch {
    return { ok: false, reason: "forbidden" };
  }

  const supabase = await createClient();
  const { data: module } = await supabase
    .from("modules")
    .select(
      "id, title, status, classes(name, status, deleted_at, courses(name))",
    )
    .eq("id", request.moduleId)
    .eq("class_id", request.classId)
    .is("deleted_at", null)
    .maybeSingle();
  if (
    !module ||
    module.status === "archived" ||
    !module.classes ||
    module.classes.deleted_at ||
    module.classes.status === "archived"
  )
    return { ok: false, reason: "module_not_found" };

  const source = await loadReadableSource(request);
  if (!source) return { ok: false, reason: "resource_not_found" };
  if (
    source.extraction_status !== "succeeded" ||
    !source.extracted_text?.trim()
  ) {
    return {
      ok: false,
      reason:
        source.extraction_status === "pending"
          ? "extraction_pending"
          : "extraction_failed",
    };
  }
  const prompt = buildUnitPlanPrompt({
    sourceText: source.extracted_text,
    sourceTitle: source.title,
    moduleTitle: module.title,
    courseName: module.classes.courses.name,
    instruction: request.instruction,
  });
  let generation;
  try {
    generation = await executeAgent(async (signal) => {
      const output = await getProvider().generateStructured({
        systemInstruction: UNIT_PLAN_SYSTEM_INSTRUCTION,
        prompt: prompt.prompt,
        schema: unitPlanProviderSchema as never,
        signal,
      });
      let parsed: UnitPlan;
      try {
        parsed = unitPlanSchema.parse(JSON.parse(output.text));
      } catch {
        throw new Error("invalid_output");
      }
      const plan = trimUntraceableExcerpts(parsed, prompt.sourceText);
      if (!hasTraceableUnitExcerpts(plan, prompt.sourceText)) throw new Error("untraceable_output");
      return plan;
    }, () => localSixUnitPlan(prompt.sourceText, module.title), request.preferredEngine ?? "mandiri");
  } catch {
    return { ok: false, reason: "insufficient_source" };
  }
  const draft = generation.value;
  if (generation.fallbackReason && request.instruction?.trim()) draft.warnings.push(MANDIRI_INSTRUCTION_NOTICE);
  if (prompt.truncated) draft.warnings = [...draft.warnings.slice(0, 9), "Materi dipotong; bagian akhir belum diproses."];
  if (!hasTraceableUnitExcerpts(draft, prompt.sourceText))
    return { ok: false, reason: "untraceable_output" };

  return {
    ok: true,
    draft,
    provenance: {
      moduleId: module.id,
      moduleTitle: module.title,
      resourceId: source.id,
      resourceTitle: source.title,
      checksum: source.checksum,
      extractedAt: source.extracted_at,
      documentType: "reading",
      instruction: request.instruction?.trim() || null,
      model: generation.model,
      preferredEngine: request.preferredEngine ?? "mandiri",
      fallbackReason: generation.fallbackReason,
      ...(generation.externalFailureCategory ? { externalFailureCategory: generation.externalFailureCategory } : {}),
      promptVersion: generation.model === MANDIRI_MODEL ? MANDIRI_VERSION : UNIT_PLAN_PROMPT_VERSION,
      truncated: prompt.truncated,
      sourceTextHash: createHash("sha256")
        .update(source.extracted_text)
        .digest("hex"),
    },
  };
}
