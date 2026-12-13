/** @format */

import { z } from "zod";
import { MANDIRI_LIMITATION } from "./engine";

export const preferredEngineSchema = z.enum(["mandiri", "auto"], {
  message: "Pilih mesin Mandiri atau Otomatis (Gemini + fallback).",
});
export type PreferredEngine = z.infer<typeof preferredEngineSchema>;

const fallbackReasonSchema = z.enum([
  "not_configured", "mandiri_selected", "external_rejected", "external_timeout",
]);
export type FallbackReason = z.infer<typeof fallbackReasonSchema>;

export const externalFailureCategorySchema = z.enum([
  "quota", "authorization", "model_unavailable", "invalid_request",
  "unavailable", "invalid_output", "untraceable_output", "timeout", "unknown",
]);
export type ExternalFailureCategory = z.infer<typeof externalFailureCategorySchema>;

export interface EngineDiagnostics {
  preferredEngine?: PreferredEngine;
  fallbackReason?: FallbackReason | null;
  externalFailureCategory?: ExternalFailureCategory;
}

// Read-only metadata is optional for old drafts. Unknown values must never be
// echoed as provider messages or make an otherwise valid old draft unreadable.
export const engineDiagnosticsSchema = z.object({
  preferredEngine: preferredEngineSchema.optional().catch(undefined),
  fallbackReason: fallbackReasonSchema.nullable().optional().catch(undefined),
  externalFailureCategory: externalFailureCategorySchema.optional().catch(undefined),
});

export function readEngineDiagnostics(metadata: unknown): EngineDiagnostics {
  const parsed = engineDiagnosticsSchema.safeParse(metadata);
  if (!parsed.success) return {};
  const { preferredEngine, fallbackReason, externalFailureCategory } = parsed.data;
  return {
    ...(preferredEngine !== undefined ? { preferredEngine } : {}),
    ...(fallbackReason !== undefined ? { fallbackReason } : {}),
    ...(externalFailureCategory !== undefined ? { externalFailureCategory } : {}),
  };
}

export const MANDIRI_INSTRUCTION_NOTICE =
  "Instruksi bebas tidak ditafsirkan oleh Mandiri; permintaan tambahan hanya disimpan untuk ditinjau dosen.";

const FAILURE_MESSAGE: Record<ExternalFailureCategory, string> = {
  quota: "Gemini membatasi permintaan (HTTP 429: kuota atau laju permintaan).",
  authorization: "Gemini menolak otorisasi permintaan (HTTP 401/403).",
  model_unavailable: "Model atau endpoint Gemini tidak tersedia (HTTP 404).",
  invalid_request: "Gemini menolak format atau parameter permintaan (HTTP 400).",
  unavailable: "Layanan Gemini mengalami gangguan (HTTP 5xx).",
  invalid_output: "Keluaran Gemini ditolak karena JSON atau struktur draf tidak valid.",
  untraceable_output: "Keluaran Gemini ditolak karena kutipan tidak dapat dilacak ke materi sumber.",
  timeout: "Jalur Gemini melewati batas waktu.",
  unknown: "Jalur Gemini gagal atau keluarannya ditolak; penyebab rinci tidak tercatat.",
};

/** Only allowlisted categories are rendered; never raw SDK messages. */
export function draftEngineExplanation(model: string, metadata: unknown): string {
  const { fallbackReason, externalFailureCategory } = readEngineDiagnostics(metadata);
  if (model.startsWith("mandiri-")) {
    let reason = "Draf disusun dengan Mandiri; alasan pemilihan mesin tidak tercatat.";
    if (fallbackReason === "mandiri_selected") {
      reason = "Mandiri dipilih; Gemini tidak dipanggil.";
    } else if (fallbackReason === "not_configured") {
      reason = "Gemini tidak dikonfigurasi; draf disusun dengan Mandiri.";
    } else if (fallbackReason === "external_rejected" || fallbackReason === "external_timeout") {
      const category = externalFailureCategory ?? (fallbackReason === "external_timeout" ? "timeout" : "unknown");
      reason = `${FAILURE_MESSAGE[category]} Draf disusun dengan Mandiri.`;
    }
    return `${reason} ${MANDIRI_LIMITATION} ${MANDIRI_INSTRUCTION_NOTICE}`;
  }
  if (model.startsWith("test-") || model === "fake") {
    return "Simulasi pengujian — bukan hasil Gemini produksi. Hasil wajib ditinjau.";
  }
  return model.startsWith("gemini-")
    ? "Draf disusun dengan Gemini. Hasil wajib ditinjau sebelum diterapkan."
    : "Draf disusun dengan model yang tercatat. Hasil wajib ditinjau sebelum diterapkan.";
}