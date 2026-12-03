/** @format */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/errors";
import { parseCsv, recapFixture } from "./research-recap-fixtures";

const authorize = vi.fn();
const load = vi.fn(async () => recapFixture());
const insert = vi.fn<(row: unknown) => Promise<{ error: { message: string } | null }>>();
const auditClient = { from: vi.fn((table: string) => { expect(table).toBe("audit_logs"); return { insert }; }) };
const audited = vi.fn(async (_context: unknown, operation: (client: typeof auditClient) => Promise<unknown>) => operation(auditClient));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: (...args: unknown[]) => authorize(...args) }));
vi.mock("@/lib/supabase/admin", () => ({ withAuditedAdmin: (...args: Parameters<typeof audited>) => audited(...args) }));
vi.mock("@/server/repositories/research-recap", () => ({ getResearchRecap: () => load() }));
const { GET } = await import("@/app/api/research/recap/route");
const request = (query = "") => new Request(`https://example.test/api/research/recap${query}`);

beforeEach(() => {
  vi.clearAllMocks();
  authorize.mockResolvedValue({ id: "admin-1", organizationId: "org-1", mustChangePassword: false });
  load.mockResolvedValue(recapFixture()); insert.mockResolvedValue({ error: null });
});

describe("research recap admin downloads", () => {
  it.each(["", "?type=students", "?type=experts", "?format=json"])("denies non-admins before any reads/audit: %s", async (query) => {
    authorize.mockRejectedValue(new AuthorizationError());
    const response = await GET(request(query));
    expect(response.status).toBe(403);
    expect(authorize).toHaveBeenCalledWith("admin");
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(load).not.toHaveBeenCalled(); expect(audited).not.toHaveBeenCalled();
  });

  it.each([
    { organizationId: null, mustChangePassword: false },
    { organizationId: "", mustChangePassword: false },
    { organizationId: "org-1", mustChangePassword: true },
  ])("rejects tenantless/password-reset admins: %o", async (context) => {
    authorize.mockResolvedValue({ id: "admin-1", ...context });
    expect((await GET(request())).status).toBe(403);
    expect(load).not.toHaveBeenCalled();
  });

  it("preserves the original URL as a full JSON attachment with all response/mark details", async () => {
    const response = await GET(request());
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Type")).toContain("application/json");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment;.*\.json"$/);
    const data = await response.json();
    expect(data.students[0].items).toHaveLength(12);
    expect(data.students[0].accountUniversity).toBe("Universitas Akun");
    expect(data.students[0].rater1.marks["12"].u).toEqual([true, true, true, true]);
    expect(data.validators[0].items).toHaveLength(18);
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      actor_id: "admin-1", action: "research.recap_export.completed",
      after: { organization_id: "org-1", format: "json", dataset: "all", status: "success", students: 1, experts: 1 },
    }));
    const auditPayload = JSON.stringify(insert.mock.calls);
    expect(auditPayload).not.toContain("Jawaban lengkap");
    expect(auditPayload).not.toContain("Mahasiswa Satu");
  });

  it.each([
    { type: "students", count: 12, subjectTable: "ct_respondents", ownColumn: "nim", otherColumn: "nama_validator" },
    { type: "experts", count: 18, subjectTable: "expert_validations", ownColumn: "nama_validator", otherColumn: "nim" },
  ])("returns a single CSV schema and records audit for $type", async ({ type, count, subjectTable, ownColumn, otherColumn }) => {
    const response = await GET(request(`?type=${type}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Type")).toContain("text/csv");
    expect(response.headers.get("Content-Disposition")).toContain(`${type}-`);
    const [header, ...rows] = parseCsv(await response.text());
    expect(header).toContain(ownColumn); expect(header).not.toContain(otherColumn);
    expect(rows).toHaveLength(count);
    expect(rows.every((row) => row.length === header!.length)).toBe(true);
    expect(audited).toHaveBeenCalledWith({ actorId: "admin-1", action: "research.recap_export", subjectTable }, expect.any(Function));
    expect(insert).toHaveBeenCalledOnce();
  });

  it.each(["?type=experts&format=json", "?type=students&format=json"])("audits optional single-dataset JSON: %s", async (query) => {
    const response = await GET(request(query));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(insert).toHaveBeenCalledOnce();
    const data = await response.json();
    expect(data).not.toHaveProperty(query.includes("experts") ? "students" : "validators");
  });

  it.each(["?type=all", "?format=csv", "?format=xml", "?limit=1", "?organizationId=other", "?submitted=false", "?type=students&type=experts", "?format=json&format=csv"])("rejects ambiguous/limiting parameters: %s", async (query) => {
    const response = await GET(request(query));
    expect(response.status).toBe(400);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(load).not.toHaveBeenCalled(); expect(audited).not.toHaveBeenCalled();
  });

  it("never returns a response body if the checked audit insert fails", async () => {
    insert.mockResolvedValue({ error: { message: "audit unavailable" } });
    const response = await GET(request("?type=students"));
    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(response.headers.get("Content-Disposition")).toBeNull();
    expect(await response.text()).not.toContain("Jawaban lengkap");
  });

  it("does not report a successful download or expose private error details on read failure", async () => {
    load.mockRejectedValueOnce(new Error("secret private data"));
    const response = await GET(request());
    expect(response.status).toBe(500);
    expect(response.headers.get("Cache-Control")).toBe("private, no-store");
    expect(insert).not.toHaveBeenCalled();
    expect(await response.text()).not.toContain("secret private data");
  });
});