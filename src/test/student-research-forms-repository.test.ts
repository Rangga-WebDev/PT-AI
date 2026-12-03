/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";
const mocks = vi.hoisted(() => ({ role: vi.fn(), client: vi.fn(), rpc: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: mocks.role }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
import { collectResearchPages, researchContext } from "@/server/repositories/student-research-forms";

beforeEach(() => {
  vi.resetAllMocks();
  mocks.role.mockResolvedValue({ id: "student", organizationId: "tenant", mustChangePassword: false });
  mocks.client.mockResolvedValue({ rpc: mocks.rpc }); mocks.rpc.mockResolvedValue({ data: true, error: null });
});
describe("research repository boundary", () => {
  it("checks tenant-specific active role in addition to the generic role guard", async () => {
    await researchContext("admin");
    expect(mocks.role).toHaveBeenCalledWith("admin");
    expect(mocks.rpc).toHaveBeenCalledWith("student_research_has_role", { p_org: "tenant", p_role: "admin" });
    mocks.rpc.mockResolvedValue({ data: false, error: null });
    await expect(researchContext("admin")).rejects.toThrow();
  });
  it("rejects password-reset accounts before database access", async () => {
    mocks.role.mockResolvedValue({ mustChangePassword: true });
    await expect(researchContext("student")).rejects.toThrow(/kata sandi/);
    expect(mocks.client).not.toHaveBeenCalled();
  });
  it("propagates guard DB errors", async () => {
    mocks.rpc.mockResolvedValue({ data: null, error: new Error("offline") });
    await expect(researchContext("admin")).rejects.toThrow("offline");
  });
  it("continues keyset pages even if server returns fewer rows than requested", async () => {
    const rows = Array.from({ length: 1007 }, (_, i) => ({ id: String(i).padStart(6, "0") }));
    const result = await collectResearchPages(async (after) => rows.filter((row) => after === null || row.id > after).slice(0, 17));
    expect(result).toEqual(rows);
    await expect(collectResearchPages(async () => [{ id: "repeat" }])).rejects.toThrow(/paginasi/);
  });
});