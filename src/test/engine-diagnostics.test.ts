/** @format */

import { describe, expect, it } from "vitest";
import { MANDIRI_MODEL } from "@/lib/agents/engine";
import { draftEngineExplanation, readEngineDiagnostics } from "@/lib/agents/engine-diagnostics";
import { unitPlanMetadataSchema } from "@/lib/ai/unit-plan";

describe("diagnostik mesin yang aman untuk tampilan", () => {
  it.each([
    ["quota", "429"], ["authorization", "401/403"], ["model_unavailable", "404"],
    ["invalid_request", "400"], ["unavailable", "5xx"], ["invalid_output", "JSON atau struktur"],
    ["untraceable_output", "kutipan tidak dapat dilacak"], ["timeout", "batas waktu"], ["unknown", "penyebab rinci tidak tercatat"],
  ])("menjelaskan %s tanpa detail SDK", (externalFailureCategory, expected) => {
    const message = draftEngineExplanation(MANDIRI_MODEL, {
      fallbackReason: "external_rejected", externalFailureCategory, message: "private-key-secret",
    });
    expect(message).toContain(expected);
    expect(message).toContain("Draf disusun dengan Mandiri");
    expect(message).toContain("bukan model terlatih atau analisis semantik");
    expect(message).toContain("Instruksi bebas tidak ditafsirkan");
    expect(message).not.toContain("private-key-secret");
  });

  it("alasan lama tanpa kategori tidak didiagnosis sebagai kuota atau key salah", () => {
    const message = draftEngineExplanation(MANDIRI_MODEL, { fallbackReason: "external_rejected" });
    expect(message).toContain("penyebab rinci tidak tercatat");
    expect(message).not.toMatch(/kuota|otorisasi|401|429/);
    expect(draftEngineExplanation(MANDIRI_MODEL, { fallbackReason: "external_timeout" })).toContain("batas waktu");
  });

  it("membedakan mandiri terpilih, tidak terkonfigurasi, dan metadata lama", () => {
    expect(draftEngineExplanation(MANDIRI_MODEL, { fallbackReason: "mandiri_selected" })).toContain("Gemini tidak dipanggil");
    expect(draftEngineExplanation(MANDIRI_MODEL, { fallbackReason: "not_configured" })).toContain("Gemini tidak dikonfigurasi");
    expect(draftEngineExplanation(MANDIRI_MODEL, {})).toContain("alasan pemilihan mesin tidak tercatat");
    expect(draftEngineExplanation("test-provider", {})).toContain("bukan hasil Gemini produksi");
    expect(draftEngineExplanation("gemini-3.5-flash-lite", {})).toContain("Draf disusun dengan Gemini");
  });

  it("membuang nilai asing dan properti undefined, sambil mempertahankan kode lama yang sah", () => {
    expect(readEngineDiagnostics({
      preferredEngine: "secret", externalFailureCategory: "private-key-secret", fallbackReason: "external_rejected",
    })).toEqual({ fallbackReason: "external_rejected" });
    expect(readEngineDiagnostics({})).toEqual({});
    expect(readEngineDiagnostics(null)).toEqual({});
    expect(readEngineDiagnostics({ preferredEngine: "auto", fallbackReason: null })).toEqual({ preferredEngine: "auto", fallbackReason: null });
    const message = draftEngineExplanation(MANDIRI_MODEL, { fallbackReason: "external_rejected", externalFailureCategory: "private-key-secret" });
    expect(message).not.toContain("private-key-secret");
    expect(message).toContain("penyebab rinci tidak tercatat");
  });

  it("metadata enam unit lama tetap terbaca; metadata baru mempertahankan kategori", () => {
    const old = {
      kind: "six_unit_plan", moduleId: "11111111-1111-4111-8111-111111111111",
      moduleTitle: "Pertemuan", resourceTitle: "Sumber", sourceTextHash: "a".repeat(64), truncated: false,
    };
    expect(unitPlanMetadataSchema.parse(old)).toEqual(old);
    const diagnostics = { preferredEngine: "auto", fallbackReason: "external_rejected", externalFailureCategory: "untraceable_output" };
    expect(unitPlanMetadataSchema.parse({ ...old, ...diagnostics })).toMatchObject(diagnostics);
    expect(unitPlanMetadataSchema.safeParse({ ...old, externalFailureCategory: "private-key-secret" }).success).toBe(true);
  });
});