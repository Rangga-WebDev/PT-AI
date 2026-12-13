/** @format */
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { executeAgent } from "@/server/ai/execution";
import { getProvider, isProviderConfigured, providerMode, PROVIDER_TIMEOUT_MS, setProvider } from "@/server/ai/provider";
import { MANDIRI_MODEL } from "@/lib/agents/engine";

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); vi.restoreAllMocks(); setProvider(null); });

describe("pemilihan engine dan batas penyedia", () => {
  it("key kosong tidak pernah mencoba operasi eksternal", async () => {
    vi.stubEnv("AI_PROVIDER_MODE", ""); vi.stubEnv("GEMINI_API_KEY", "  ");
    const external = vi.fn(async () => "external");
    expect(providerMode()).toBe("unconfigured");
    expect(getProvider).toThrow("not_configured");
    expect(await executeAgent(external, () => "local")).toMatchObject({ value: "local", model: MANDIRI_MODEL, fallbackReason: "not_configured" });
    expect(external).not.toHaveBeenCalled();
  });
  it("mode mandiri tidak memakai key meskipun tersedia", async () => {
    vi.stubEnv("AI_PROVIDER_MODE", "mandiri"); vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    const external = vi.fn(async () => "external");
    expect(isProviderConfigured()).toBe(false);
    expect(await executeAgent(external, () => "local")).toMatchObject({ fallbackReason: "mandiri_selected" });
    expect(external).not.toHaveBeenCalled();
  });
  it("Gemini tetap pilihan konfigurasi, tanpa mengklaim koneksi sudah diuji", async () => {
    vi.stubEnv("AI_PROVIDER_MODE", "gemini"); vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    expect(providerMode()).toBe("external");
    const local = vi.fn(() => "local");
    expect(await executeAgent(async () => "provider response", local)).toMatchObject({ value: "provider response", model: "gemini-3.5-flash-lite", fallbackReason: null });
    expect(local).not.toHaveBeenCalled();
  });
  it.each(["gemini", "fake", "mandiri"])("pilihan eksplisit mandiri melewati key dan override uji (%s)", async (mode) => {
    vi.stubEnv("AI_PROVIDER_MODE", mode);
    vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    const generateStructured = vi.fn().mockRejectedValue(new Error("must not run"));
    setProvider({ generateStructured, embed: vi.fn() });
    const external = vi.fn(async () => {
      await getProvider().generateStructured({ systemInstruction: "", prompt: "", schema: {} });
      return "external";
    });
    const local = vi.fn(async () => "local");
    expect(await executeAgent(external, local, "mandiri")).toEqual({
      value: "local", model: MANDIRI_MODEL, fallbackReason: "mandiri_selected",
    });
    expect(local).toHaveBeenCalledOnce();
    expect(external).not.toHaveBeenCalled();
    expect(generateStructured).not.toHaveBeenCalled();
  });
  it("auto tetap mencoba operasi eksternal dan tidak memberi kategori kegagalan pada sukses", async () => {
    vi.stubEnv("AI_PROVIDER_MODE", "gemini"); vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    const external = vi.fn(async () => "external");
    const local = vi.fn(() => "local");
    expect(await executeAgent(external, local, "auto")).toEqual({
      value: "external", model: "gemini-3.5-flash-lite", fallbackReason: null,
    });
    expect(external).toHaveBeenCalledOnce();
    expect(local).not.toHaveBeenCalled();
  });
  it.each([
    [429, "quota"], [401, "authorization"], [403, "authorization"],
    [404, "model_unavailable"], [400, "invalid_request"],
    [500, "unavailable"], [503, "unavailable"], [599, "unavailable"], [418, "unknown"],
  ])("mengklasifikasikan status %s tanpa menyimpan atau mencatat pesan SDK", async (status, category) => {
    vi.stubEnv("AI_PROVIDER_MODE", "gemini"); vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const result = await executeAgent(async () => {
      throw Object.assign(new Error("SDK private-key-secret source-content"), { status });
    }, () => "local");
    expect(result).toEqual({ value: "local", model: MANDIRI_MODEL, fallbackReason: "external_rejected", externalFailureCategory: category });
    expect(JSON.stringify(result)).not.toMatch(/private-key|source-content|SDK/);
    expect(log).not.toHaveBeenCalled();
    expect(warn).not.toHaveBeenCalled();
  });
  it.each([
    { error: new Error("invalid_output"), category: "invalid_output" },
    { error: new Error("untraceable_output"), category: "untraceable_output" },
    { error: Object.assign(new Error("secret"), { name: "TimeoutError" }), category: "timeout" },
    { error: Object.assign(new Error("secret"), { name: "AbortError" }), category: "timeout" },
    { error: new Error("HTTP 429 quota secret"), category: "unknown" },
    { error: "secret", category: "unknown" },
    { error: null, category: "unknown" },
  ])("mengenali kode internal tanpa menebak dari teks SDK: $category", async ({ error, category }) => {
    vi.stubEnv("AI_PROVIDER_MODE", "gemini"); vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    const result = await executeAgent(async () => { throw error; }, () => "local");
    expect(result).toMatchObject({ fallbackReason: "external_rejected", externalFailureCategory: category });
    expect(JSON.stringify(result)).not.toContain("secret");
  });
  it("penolakan eksternal beralih ke mandiri tanpa menyimpan pesan rahasia", async () => {
    vi.stubEnv("AI_PROVIDER_MODE", "gemini"); vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    const result = await executeAgent(async () => { throw new Error("secret detail"); }, () => "local");
    expect(result).toMatchObject({ model: MANDIRI_MODEL, fallbackReason: "external_rejected" });
    expect(JSON.stringify(result)).not.toContain("secret");
  });
  it("timeout total membatalkan signal dan kembali mandiri walau penyedia menggantung", async () => {
    vi.useFakeTimers(); vi.stubEnv("AI_PROVIDER_MODE", "gemini"); vi.stubEnv("GEMINI_API_KEY", "not-a-real-key");
    let seen: AbortSignal | undefined;
    const result = executeAgent((signal) => { seen = signal; return new Promise<string>(() => {}); }, () => "local");
    await vi.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS);
    expect(await result).toMatchObject({ model: MANDIRI_MODEL, fallbackReason: "external_timeout", externalFailureCategory: "timeout" });
    expect(seen?.aborted).toBe(true);
    expect(vi.getTimerCount()).toBe(0);
  });
  it("fake hanya tersedia dalam harness pengujian eksplisit", () => {
    vi.stubEnv("AI_PROVIDER_MODE", "fake"); vi.stubEnv("PINTARA_E2E_TEST", "");
    expect(providerMode()).toBe("simulation");
    vi.stubEnv("NODE_ENV", "production");
    expect(providerMode()).toBe("mandiri");
    expect(getProvider).toThrow();
    expect(() => setProvider(null)).toThrow("test-only");
  });
});