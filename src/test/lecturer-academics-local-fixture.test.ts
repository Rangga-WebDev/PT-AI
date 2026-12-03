/** @format */
// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { localAcademicTestEnvironment } from "../../e2e/fixtures/lecturer-academics";

beforeEach(() => {
  vi.stubEnv("E2E_ACADEMICS_LOCAL", "1");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321");
  vi.stubEnv("E2E_ACADEMICS_DB_URL", "postgresql://fixture:fixture@127.0.0.1:54322/postgres");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "dummy-local-key");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_ANON_KEY", "dummy-anon-key");
});
afterEach(() => vi.unstubAllEnvs());

describe("academic E2E safety boundary", () => {
  it("requires explicit local opt-in", () => {
    vi.stubEnv("E2E_ACADEMICS_LOCAL", "");
    expect(localAcademicTestEnvironment).toThrow(/explicitly disposable local/);
  });
  it.each([
    ["NEXT_PUBLIC_SUPABASE_URL", "https://production.supabase.co"],
    ["E2E_ACADEMICS_DB_URL", "postgresql://fixture:fixture@production.example/postgres"],
  ])("rejects remote %s before performing any requests", (key, value) => {
    vi.stubEnv(key, value);
    expect(localAcademicTestEnvironment).toThrow(/non-loopback/);
  });
  it("accepts the disposable loopback configuration", () => {
    expect(localAcademicTestEnvironment().url).toBe("http://127.0.0.1:54321");
  });
});