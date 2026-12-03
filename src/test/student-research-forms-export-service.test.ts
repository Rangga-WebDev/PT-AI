/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { researchTestIds, researchTestResponse } from "./student-research-forms-fixtures";
const mocks = vi.hoisted(() => ({ role: vi.fn(), client: vi.fn(), rpc: vi.fn(), from: vi.fn(), audit: vi.fn(), audited: vi.fn(), eq: vi.fn(), is: vi.fn(), inIds: vi.fn(), page: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: mocks.role }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
vi.mock("@/lib/supabase/admin", () => ({ withAuditedAdmin: mocks.audited }));
import { exportStudentResearchResponses } from "@/server/research/student-forms-export";

beforeEach(() => {
  vi.resetAllMocks();
  const query = { select: vi.fn().mockReturnThis(), eq: mocks.eq, is: mocks.is, in: mocks.inIds, order: vi.fn().mockReturnThis(), limit: mocks.page };
  mocks.eq.mockReturnValue(query); mocks.is.mockReturnValue(query); mocks.inIds.mockReturnValue(query); mocks.from.mockReturnValue(query);
  mocks.role.mockResolvedValue({ id: "admin", organizationId: researchTestIds.org, mustChangePassword: false });
  mocks.client.mockResolvedValue({ rpc: mocks.rpc, from: mocks.from });
  mocks.rpc.mockImplementation(async (name: string) => ({ data: name === "student_research_has_role" ? true : { captured_at: "2026-12-02", ids: [researchTestIds.response] }, error: null }));
  mocks.page.mockResolvedValue({ data: [researchTestResponse()], error: null });
  mocks.audit.mockResolvedValue({ error: null });
  mocks.audited.mockImplementation(async (_context: unknown, operation: (client: unknown) => Promise<unknown>) => operation({ from: () => ({ insert: mocks.audit }) }));
});
describe("audited export service", () => {
  it("uses session/RLS plus tenant scope and audits completion before returning full rows", async () => {
    const result = await exportStudentResearchResponses();
    expect(result.submissions).toEqual([researchTestResponse()]);
    expect(mocks.eq).toHaveBeenCalledWith("organization_id", researchTestIds.org);
    expect(mocks.eq).toHaveBeenCalledWith("status", "submitted");
    expect(mocks.is).toHaveBeenCalledWith("withdrawn_at", null);
    expect(mocks.inIds).toHaveBeenCalledWith("id", [researchTestIds.response]);
    expect(mocks.audited).toHaveBeenCalledWith(expect.objectContaining({ actorId: "admin", action: "research.student_forms_export" }), expect.any(Function));
    expect(mocks.audit).toHaveBeenCalledWith(expect.objectContaining({ after: expect.objectContaining({ submissions: 1, questions: 3 }) }));
  });
  it("fails closed when audit insertion fails", async () => {
    mocks.audit.mockResolvedValue({ error: new Error("audit unavailable") });
    await expect(exportStudentResearchResponses()).rejects.toThrow("audit unavailable");
  });
  it("does not silently skip failed or missing pages", async () => {
    mocks.page.mockResolvedValue({ data: null, error: new Error("read failed") });
    await expect(exportStudentResearchResponses()).rejects.toThrow("read failed");
    expect(mocks.audit).not.toHaveBeenCalled();
    mocks.page.mockResolvedValue({ data: [], error: null });
    await expect(exportStudentResearchResponses()).rejects.toThrow(/tidak lengkap/);
  });
});