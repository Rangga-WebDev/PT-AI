/** @format */

import { defineConfig, devices } from "@playwright/test";
import { localAcademicTestEnvironment } from "./e2e/fixtures/lecturer-academics";

const local = localAcademicTestEnvironment();
const baseURL = "http://127.0.0.1:3102";

export default defineConfig({
  testDir: "./e2e",
  testMatch: "lecturer-academics.spec.ts",
  workers: 1,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 30_000 },
  use: { ...devices["Desktop Chrome"], baseURL, trace: "retain-on-failure" },
  webServer: {
    // No production build or reused server with potentially different tenants.
    command: "npm run dev -- --hostname 127.0.0.1 --port 3102",
    url: baseURL,
    reuseExistingServer: false,
    timeout: 180_000,
    env: {
      NEXT_PUBLIC_SUPABASE_URL: local.url,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: local.anonKey,
      SUPABASE_SERVICE_ROLE_KEY: local.key,
      AI_PROVIDER_MODE: "fake",
    },
  },
});