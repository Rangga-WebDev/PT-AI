/** @format */

import { defineConfig, devices } from "@playwright/test";
import { workflowBaseURL } from "./e2e/fixtures/workflows-environment";

// Credentials must be inherited from the invoking environment, not loaded or
// printed here. This config NEVER starts a server, builds, or applies migrations.
process.env.PINTARA_E2E_TEST = "1";
process.env.AI_PROVIDER_MODE = "mandiri";
// Reuse the academic self-service scenario against this same verified local
// production build, rather than starting a second dev server.
if (process.env.E2E_WORKFLOWS_LOCAL === "1" && process.env.E2E_WORKFLOWS_DB_URL) {
  process.env.E2E_ACADEMICS_LOCAL = "1";
  process.env.E2E_ACADEMICS_DB_URL = process.env.E2E_WORKFLOWS_DB_URL;
}

export default defineConfig({
  testDir: "./e2e/workflows",
  testMatch: "**/*.spec.ts",
  globalSetup: "./e2e/fixtures/workflows-preflight.ts",
  outputDir: "./test-results/workflows",
  fullyParallel: false,
  workers: 1,
  retries: 0,
  forbidOnly: Boolean(process.env.CI),
  timeout: 240_000,
  expect: { timeout: 30_000 },
  reporter: [["list"], ["html", { outputFolder: "test-results/workflows-report", open: "never" }]],
  use: {
    ...devices["Desktop Chrome"],
    channel: "chromium",
    baseURL: workflowBaseURL(),
    navigationTimeout: 60_000,
    actionTimeout: 30_000,
    // Login is real UI. Disable traces/video so passwords cannot enter action
    // logs/HARs; explicit post-login screenshots preserve successful walkthroughs.
    trace: "off",
    video: "off",
    screenshot: "off",
    serviceWorkers: "block",
    launchOptions: { args: ["--disable-dev-shm-usage", "--disable-gpu", "--renderer-process-limit=3"] },
  },
});