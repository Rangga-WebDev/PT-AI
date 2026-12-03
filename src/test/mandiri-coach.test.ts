/** @format */
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MANDIRI_MODEL, MANDIRI_LABEL } from "@/lib/agents/engine";
import type { AiFunction } from "@/lib/constants/stages";
import type { AiProvider } from "@/server/ai/types";

const requireRoleOrThrow = vi.fn();
const workspace = vi.fn();
const mastery = vi.fn();
const getSource = vi.fn();
const listCaseSources = vi.fn();
const writes: { table: string; row: Record<string, unknown> }[] = [];
const filters: unknown[][] = [];
let baseline: { content: string; is_baseline: boolean } | null;
let allowsAi = true;
let template = true;
let writeFailure = "";
const functions: AiFunction[] = ["guiding_questions", "rubric_feedback", "hint", "counter_argument", "error_classification", "learning_path"];

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: (...args: unknown[]) => requireRoleOrThrow(...args) }));
vi.mock("@/server/repositories/content", () => ({ getStudentUnitWorkspace: (...args: unknown[]) => workspace(...args) }));
vi.mock("@/server/repositories/mastery", () => ({ getUnitMastery: (...args: unknown[]) => mastery(...args) }));
vi.mock("@/server/repositories/sources", () => ({ getSource: (...args: unknown[]) => getSource(...args), listCaseSources: (...args: unknown[]) => listCaseSources(...args) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from(table: string) {
  const chain = {
    select: () => chain,
    eq: (...args: unknown[]) => { filters.push([table, ...args]); return chain; },
    gte: () => chain,
    maybeSingle: async () => ({ data: table === "activities" ? {
      allows_ai: allowsAi, allowed_ai_functions: functions, requires_attempt_before_ai: true,
      rubrics: { rubric_criteria: [{ code: "A1", dimension: "analysis", description: "Periksa hubungan klaim dan bukti" }] },
      learning_stages: { learning_unit_id: "unit" },
    } : baseline?.is_baseline ? baseline : null }),
    then: (resolve: (value: unknown) => unknown) => resolve({ count: 0, error: null }),
  }; return chain;
} }) }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => ({ from(table: string) {
  const chain = {
    select: () => chain, eq: () => chain,
    or: (value: string) => { filters.push([table, "org", value]); return chain; },
    order: () => chain, limit: () => chain,
    maybeSingle: async () => ({ data: template ? { id: "template" } : null }),
    insert: (row: Record<string, unknown>) => { writes.push({ table, row }); return chain; },
    single: async () => ({ data: table === writeFailure ? null : { id: `${table}-${writes.length}` }, error: table === writeFailure ? { message: "failure" } : null }),
  }; return chain;
} }) }));

const { requestCoachFeedback } = await import("@/server/ai/coach");
const { localCoach, retrieveLocalCoachSources } = await import("@/server/ai/local-coach");
const { setProvider, PROVIDER_TIMEOUT_MS } = await import("@/server/ai/provider");
const SOURCE = "Musyawarah memerlukan pemeriksaan bukti dan alasan yang dapat dipertanggungjawabkan.";
const request = (fn: AiFunction = "hint") => ({ studentId: "student", activityId: "activity", attemptId: "attempt", function: fn });
const stage = { stageKey: "interpretation", sequence: 1, title: "Interpretasi", focus: "Bukti", isEnabled: true,
  activities: [{ id: "activity", prompt: "Periksa sumber", allowsAi: true, allowedAiFunctions: functions }] };
const unit = () => ({ unit: { id: "unit" }, caseDetail: { id: "case", title: "Kasus", body: "Diskusi", keyQuestion: "Apa bukti?" },
  stages: [stage], unitVersionId: "pinned", sourcePack: [{ source_id: "source" }] });
function provider(text: string): AiProvider {
  return { generateStructured: vi.fn(async () => ({ text, inputTokens: 7, outputTokens: 9, latencyMs: 1 })), embed: vi.fn(async () => []) };
}

beforeEach(() => {
  vi.clearAllMocks(); writes.length = 0; filters.length = 0; allowsAi = true; template = true; writeFailure = "";
  vi.stubEnv("AI_PROVIDER_MODE", ""); vi.stubEnv("GEMINI_API_KEY", "");
  baseline = { content: "Klaim saya perlu diperiksa dengan bukti dari sumber.", is_baseline: true };
  requireRoleOrThrow.mockResolvedValue({ id: "student", organizationId: "org" });
  workspace.mockResolvedValue(unit()); mastery.mockResolvedValue(new Map());
  listCaseSources.mockResolvedValue([{ sourceId: "source" }, { sourceId: "outside-pinned-version" }]);
  getSource.mockResolvedValue({ id: "source", title: "Sumber terbaca", versions: [{ id: "version", contentText: SOURCE }] });
});
afterEach(() => { setProvider(null); vi.unstubAllEnvs(); vi.useRealTimers(); });

describe("coach mahasiswa mandiri melalui jalur produksi", () => {
  it.each(functions)("menjalankan %s tanpa API, dengan provenance versi dan tanpa token rekaan", async (fn) => {
    const result = await requestCoachFeedback(request(fn));
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.model).toBe(MANDIRI_MODEL);
    expect(result.items[0]!.title).toBe(MANDIRI_LABEL);
    expect(result.items[0]!.citations[0]).toMatchObject({ quotedText: SOURCE, isTraceable: true });
    expect(writes.find(({ table }) => table === "ai_interactions")!.row).toMatchObject({ model: MANDIRI_MODEL, input_tokens: null, output_tokens: null, status: "success", error_code: "not_configured" });
    expect(writes.find(({ table }) => table === "ai_citations")!.row).toMatchObject({ source_version_id: "version", source_chunk_id: null, quoted_text: SOURCE });
    expect(filters).toContainEqual(["attempts", "is_baseline", true]);
    expect(getSource).toHaveBeenCalledExactlyOnceWith("source");
    expect(filters).toContainEqual(["ai_prompt_templates", "org", "organization_id.is.null,organization_id.eq.org"]);
  });
  it.each([null, { content: "", is_baseline: true }, { content: "Bukan baseline", is_baseline: false }])("tidak mengambil sumber sebelum baseline sah: %j", async (value) => {
    baseline = value;
    const result = await requestCoachFeedback(request());
    expect(result).toMatchObject({ ok: false, error: expect.stringContaining("respons awal") });
    expect(listCaseSources).not.toHaveBeenCalled(); expect(writes).toEqual([]);
  });
  it("menolak identitas di luar sesi sebelum membaca konteks", async () => {
    expect(await requestCoachFeedback({ ...request(), studentId: "other" })).toMatchObject({ ok: false });
    expect(workspace).not.toHaveBeenCalled();
  });
  it("tidak melampaui role, RLS unit, atau tahap terkunci", async () => {
    requireRoleOrThrow.mockRejectedValueOnce(new Error("forbidden"));
    await expect(requestCoachFeedback(request())).rejects.toThrow("forbidden");
    workspace.mockResolvedValueOnce(null);
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: false });
    workspace.mockResolvedValueOnce({ ...unit(), stages: [{ ...stage, activities: [] }, { ...stage, stageKey: "analysis", sequence: 2 }] });
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: false });
    expect(listCaseSources).not.toHaveBeenCalled(); expect(writes).toEqual([]);
  });
  it("menegakkan izin fungsi versi terikat dan larangan live dosen", async () => {
    workspace.mockResolvedValueOnce({ ...unit(), stages: [{ ...stage, activities: [{ ...stage.activities[0], allowedAiFunctions: [] }] }] });
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: false });
    allowsAi = false;
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: false });
    expect(getSource).not.toHaveBeenCalled();
  });
  it("tidak mengarang saat sumber atau template bookkeeping belum tersedia", async () => {
    getSource.mockResolvedValueOnce({ id: "source", versions: [] });
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: false, error: expect.stringContaining("teks") });
    template = false;
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: false, error: expect.stringContaining("administrator") });
    expect(writes).toEqual([]);
  });
  it("menolak versi sumber terbaru kosong, tidak mengutip versi lama diam-diam", async () => {
    getSource.mockResolvedValue({ id: "source", versions: [{ id: "new", contentText: null }, { id: "old", contentText: SOURCE }] });
    expect(await retrieveLocalCoachSources("case", "bukti", ["source"])).toEqual([]);
    expect(() => localCoach({ function: "hint", studentAnswer: "Respons awal", rubricLines: [], chunks: [] })).toThrow("source_required");
  });
  it("external reject dan invalid JSON beralih mandiri dengan alasan tersimpan", async () => {
    const external = provider("not json"); setProvider(external);
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: true, model: MANDIRI_MODEL });
    expect(writes.find(({ table }) => table === "ai_interactions")!.row.error_code).toBe("external_rejected");
    expect(external.embed).not.toHaveBeenCalled();
  });
  it("timeout external tidak menggantung coach", async () => {
    vi.useFakeTimers(); setProvider({ ...provider(""), generateStructured: () => new Promise(() => {}) });
    const pending = requestCoachFeedback(request());
    await vi.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS);
    expect(await pending).toMatchObject({ ok: true, model: MANDIRI_MODEL });
    expect(writes.find(({ table }) => table === "ai_interactions")!.row.error_code).toBe("external_timeout");
  });
  it("kutipan eksternal dengan ID benar tetapi teks rekaan tidak dilabeli traceable", async () => {
    setProvider(provider(JSON.stringify({ items: [{ kind: "hint", title: "Periksa bukti", body: "Periksa lagi bukti yang mendukung klaim Anda.", citations: [{ chunkId: `version:version:0-${SOURCE.length}`, quotedText: "Kutipan rekaan dari penyedia" }] }] })));
    const result = await requestCoachFeedback(request());
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.items[0]!.citations[0]!.isTraceable).toBe(false);
    expect(writes.find(({ table }) => table === "ai_citations")!.row.source_version_id).toBeNull();
    expect(writes.find(({ table }) => table === "ai_interactions")!.row.input_tokens).toBe(7);
  });
  it("tidak menampilkan hasil bila pencatatan interaksi gagal", async () => {
    writeFailure = "ai_interactions";
    expect(await requestCoachFeedback(request())).toMatchObject({ ok: false, error: "Interaksi AI gagal disimpan." });
    expect(writes.some(({ table }) => table === "ai_feedback")).toBe(false);
  });
});