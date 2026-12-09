/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationError, AuthorizationError } from "@/lib/errors";
import { researchTestResponse } from "./student-research-forms-fixtures";
const mocks = vi.hoisted(() => ({ role: vi.fn(), export: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: mocks.role }));
vi.mock("@/server/research/student-forms-export", () => ({ exportStudentResearchResponses: mocks.export }));
import { GET } from "@/app/api/research/student-forms/export/route";

beforeEach(() => {
  vi.resetAllMocks(); mocks.role.mockResolvedValue({ mustChangePassword: false });
  mocks.export.mockResolvedValue({ captured_at: "2026-12-02", count: 1, submissions: [researchTestResponse()] });
});
describe("research full-download route", () => {
  it("guards GET and returns private CSV with full answers", async () => {
    const response = await GET(new Request("https://example.test/api/research/student-forms/export"));
    expect(mocks.role).toHaveBeenCalledWith("admin");
    expect(response.status).toBe(200);
    expect(response.headers.get("cache-control")).toContain("private, no-store");
    expect(response.headers.get("content-disposition")).toContain("attachment");
    expect(await response.text()).toContain("Saran tambahan");
  });
  it("preserves question schema, answer text and affiliation provenance in JSON", async () => {
    const response = await GET(new Request("https://example.test/api/research/student-forms/export?format=json"));
    const result = await response.json();
    expect(result.submissions[0]).toEqual({ ...researchTestResponse(), questionnaire_score: null });
    expect(result.count).toBe(1);
  });
  it("returns a private Excel workbook for dissertation data", async () => {
    const response = await GET(new Request("https://example.test/api/research/student-forms/export?format=xlsx&privacy=analysis"));
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("spreadsheetml");
    expect(response.headers.get("content-disposition")).toContain("data-angket-disertasi-tersamar.xlsx");
    expect(response.headers.get("cache-control")).toContain("no-store");
    const bytes = new Uint8Array(await response.arrayBuffer());
    expect([...bytes.slice(0, 4)]).toEqual([0x50, 0x4b, 0x03, 0x04]);
  });
  it.each(["format=xml", "limit=10", "formId=a", "after=x", "format=csv&format=json", "privacy=public", "privacy=analysis&privacy=identified"])("rejects unsupported/limiting parameters: %s", async (query) => {
    const response = await GET(new Request(`https://example.test/api/research/student-forms/export?${query}`));
    expect(response.status).toBe(400); expect(mocks.export).not.toHaveBeenCalled();
  });
  it("denies logged-out users, non-admins and password-reset accounts", async () => {
    for (const error of [new AuthenticationError(), new AuthorizationError()]) {
      mocks.role.mockRejectedValueOnce(error);
      expect((await GET(new Request("https://example.test/export"))).status).toBe(error instanceof AuthenticationError ? 401 : 403);
    }
    mocks.role.mockResolvedValue({ mustChangePassword: true });
    expect((await GET(new Request("https://example.test/export"))).status).toBe(403);
    expect(mocks.export).not.toHaveBeenCalled();
  });
  it("provides analysis records without account identifiers while preserving actual answers", async () => {
    const response = await GET(new Request("https://example.test/export?format=json&privacy=analysis"));
    const body = await response.json();
    const serialized = JSON.stringify(body);
    expect(response.status).toBe(200);
    expect(body.privacy).toBe("analysis");
    expect(body.submissions[0].answers).toEqual(researchTestResponse().answers);
    expect(body.submissions[0].submission_code).toMatch(/^R-/);
    expect(serialized).not.toContain("Mahasiswa Uji");
    expect(serialized).not.toContain("0000123");
    expect(body.submissions[0]).not.toHaveProperty("identity_snapshot");
    expect(body.submissions[0]).not.toHaveProperty("student_id");
  });
  it("returns a private error, not a partial file, on export failures", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.export.mockRejectedValue(new Error("page or audit failed"));
    const response = await GET(new Request("https://example.test/export"));
    expect(response.status).toBe(500); expect(response.headers.get("cache-control")).toContain("no-store");
    expect(response.headers.get("content-disposition")).toBeNull(); spy.mockRestore();
  });
});