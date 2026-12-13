/** @format */
// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { localQuickSetup, localSixUnitPlan } from "@/lib/agents/local-drafts";
import { MANDIRI_MODEL } from "@/lib/agents/engine";

const mocks = vi.hoisted(() => ({ query: vi.fn(), require: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireLecturerOfClass: mocks.require }));
vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => {
    const chain = { select: () => chain, eq: () => chain, maybeSingle: mocks.query };
    return { from: () => chain };
  },
}));
import { getQuickSetupDraft, getUnitPlanDraft } from "@/server/repositories/ai-drafts";

const id = "11111111-1111-4111-8111-111111111111";
const source = "Pertemuan 1: Partisipasi warga memerlukan informasi yang dapat diverifikasi.";
const row = {
  id, status: "approved", model: MANDIRI_MODEL, prompt_version: 1,
  instruction: { documentType: "rps", resourceTitle: "Materi", truncated: false },
  source_resource_id: id, created_at: "2026-12-03T00:00:00Z", updated_at: "2026-12-03T00:00:00Z",
  output: JSON.stringify(localQuickSetup(source, "rps")),
};

beforeEach(() => { vi.clearAllMocks(); mocks.require.mockResolvedValue({ id }); });

describe("pembacaan metadata diagnostik draf", () => {
  it("RPS baru mempertahankan kategori aman sampai model tinjauan", async () => {
    const diagnostics = { preferredEngine: "auto", fallbackReason: "external_rejected", externalFailureCategory: "invalid_output" };
    mocks.query.mockResolvedValue({ data: { ...row, instruction: { ...row.instruction, ...diagnostics } } });
    const view = await getQuickSetupDraft(id);
    expect(view?.provenance).toMatchObject(diagnostics);
    expect(view?.status).toBe("approved");
  });

  it("RPS lama tidak diberi kategori rekaan; kode asing tidak diteruskan", async () => {
    mocks.query.mockResolvedValue({ data: row });
    const legacy = await getQuickSetupDraft(id);
    expect(legacy).not.toBeNull();
    expect(legacy?.provenance).not.toHaveProperty("externalFailureCategory");
    mocks.query.mockResolvedValue({ data: { ...row, instruction: {
      ...row.instruction, fallbackReason: "external_rejected", externalFailureCategory: "private-key-secret",
    } } });
    const unknown = await getQuickSetupDraft(id);
    expect(unknown?.provenance.fallbackReason).toBe("external_rejected");
    expect(JSON.stringify(unknown)).not.toContain("private-key-secret");
  });

  it("enam unit tetap memeriksa peran dan mempertahankan kategori dalam metadata", async () => {
    const diagnostics = { preferredEngine: "auto", fallbackReason: "external_rejected", externalFailureCategory: "invalid_request" };
    mocks.query.mockResolvedValue({ data: { ...row,
      instruction: { kind: "six_unit_plan", moduleId: id, moduleTitle: "Pertemuan", resourceTitle: "Materi", sourceTextHash: "a".repeat(64), truncated: false, ...diagnostics },
      output: JSON.stringify(localSixUnitPlan(source, "Pertemuan")),
    }, error: null });
    expect((await getUnitPlanDraft(id, id))?.meta).toMatchObject(diagnostics);
    expect(mocks.require).toHaveBeenCalledWith(id);
  });
});