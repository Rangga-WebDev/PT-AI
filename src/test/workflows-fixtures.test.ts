/** @format */
// @vitest-environment node

import { afterEach, describe, expect, it, vi } from "vitest";
import { extractText, getDocumentProxy } from "unpdf";
import { readWorkflowCsv } from "../../e2e/fixtures/workflows-csv";
import { E2E_MATERIAL, tinyValidatorPdf } from "../../e2e/fixtures/workflows-data";
import { localWorkflowEnvironment, workflowBaseURL } from "../../e2e/fixtures/workflows-environment";
import { generateSelfQuestions, learnCourse } from "@/lib/exams/self-agent";

afterEach(() => vi.unstubAllEnvs());

describe("local workflow fixture guards (no server or DB access)", () => {
  function localEnv() {
    for (const [key, value] of Object.entries({
      E2E_WORKFLOWS_LOCAL: "1", PINTARA_E2E_TEST: "1", AI_PROVIDER_MODE: "mandiri",
      E2E_WORKFLOWS_BASE_URL: "http://127.0.0.1:3000", NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      E2E_WORKFLOWS_DB_URL: "postgresql://test:test@127.0.0.1:54322/postgres",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "unit-test-placeholder", SUPABASE_SERVICE_ROLE_KEY: "unit-test-placeholder",
      E2E_WORKFLOWS_PASSWORD: "unit-test-placeholder-only",
    })) vi.stubEnv(key, value);
  }
  it("accepts loopback only with explicit opt-in and mandiri", () => {
    localEnv();
    expect(localWorkflowEnvironment().baseURL).toBe("http://127.0.0.1:3000");
    vi.stubEnv("AI_PROVIDER_MODE", "fake");
    expect(() => localWorkflowEnvironment()).toThrow(/fake is not mandiri/);
    vi.stubEnv("E2E_WORKFLOWS_LOCAL", "0");
    expect(() => localWorkflowEnvironment()).toThrow(/E2E_WORKFLOWS_LOCAL=1/);
  });
  it.each([
    ["E2E_WORKFLOWS_BASE_URL", "https://example.test"],
    ["NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co"],
    ["E2E_WORKFLOWS_DB_URL", "postgresql://test:test@db.example.test/postgres"],
    ["E2E_WORKFLOWS_DB_URL", "postgresql://test:test@127.0.0.1/postgres?host=db.example.test"],
    ["NEXT_PUBLIC_SUPABASE_URL", "http://127.0.0.1:54321@cloud.example.test"],
  ])("rejects unsafe %s without printing its value", (name, value) => {
    localEnv();
    vi.stubEnv(name, value);
    expect(() => localWorkflowEnvironment()).toThrow();
    try { localWorkflowEnvironment(); } catch (error) { expect(String(error)).not.toContain(value); }
  });
  it("rejects malformed or credential-bearing app URLs", () => {
    vi.stubEnv("E2E_WORKFLOWS_BASE_URL", "not-a-url");
    expect(() => workflowBaseURL()).toThrow(/withheld/);
    vi.stubEnv("E2E_WORKFLOWS_BASE_URL", "http://user:password@localhost:3000");
    expect(() => workflowBaseURL()).toThrow(/plain local origin/);
  });
});

it("creates a genuinely parsable one-page synthetic PDF", async () => {
  const document = await getDocumentProxy(new Uint8Array(tinyValidatorPdf()));
  try {
    const result = await extractText(document, { mergePages: true });
    expect(result.totalPages).toBe(1);
    expect(result.text).toContain("E2E SYNTHETIC - NOT REAL VALIDATION");
  } finally { await document.loadingTask.destroy(); }
});

it("synthetic material supports exactly two MCQ and one essay with the real local generator", () => {
  const knowledge = learnCourse([{ id: "e2e-material", title: "E2E synthetic material", text: E2E_MATERIAL }]);
  for (const seed of ["e2e-one", "e2e-two", "e2e-three"]) {
    const questions = generateSelfQuestions({ knowledge, focusDocId: "e2e-material", multipleChoice: 2, essay: 1, seed });
    expect(questions.filter((question) => question.kind === "pilihan_ganda")).toHaveLength(2);
    expect(questions.filter((question) => question.kind === "uraian")).toHaveLength(1);
    expect(new Set(questions.map((question) => question.prompt)).size).toBe(3);
  }
});

it("CSV oracle preserves multiline, quoted, empty and formula-neutralized cells", () => {
  expect(readWorkflowCsv('\uFEFF"id","answer","optional"\r\n"q1","a, ""quote""\nsecond line",""\r\n"q2","\'=1+1",""\r\n'))
    .toEqual([{ id: "q1", answer: 'a, "quote"\nsecond line', optional: "" }, { id: "q2", answer: "'=1+1", optional: "" }]);
  expect(() => readWorkflowCsv('"id","answer"\r\n"q1"\r\n')).toThrow(/Incomplete/);
});