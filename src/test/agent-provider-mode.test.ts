/** @format */
// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
import { executeAgent } from "@/server/ai/execution";
import { getProvider, isProviderConfigured, providerMode, PROVIDER_TIMEOUT_MS, setProvider } from "@/server/ai/provider";
import { MANDIRI_MODEL } from "@/lib/agents/engine";

afterEach(() => { vi.unstubAllEnvs(); vi.useRealTimers(); setProvider(null); });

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
    expect(await result).toMatchObject({ model: MANDIRI_MODEL, fallbackReason: "external_timeout" });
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