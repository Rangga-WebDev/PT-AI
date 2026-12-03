/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { researchTestForm, researchTestResponse, researchTestIds } from "./student-research-forms-fixtures";
import { PROPOSAL_QUESTIONNAIRES } from "@/lib/research/proposal-questionnaires";
const mocks = vi.hoisted(() => ({ role: vi.fn(), client: vi.fn(), rpc: vi.fn(), from: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: mocks.role }));
vi.mock("@/lib/supabase/server", () => ({ createClient: mocks.client }));
import { collectResearchPages, decodeResearchForm, decodeResearchResponse, getResearchForm, getSubmittedResearchResponse, listResearchForms, listSubmittedResearchResponses, researchContext } from "@/server/repositories/student-research-forms";

function query(data: unknown) {
  const result = Promise.resolve({ data, error: null });
  const builder = {
    select: vi.fn(), eq: vi.fn(), in: vi.fn(), is: vi.fn(), order: vi.fn(), limit: vi.fn(), gt: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue({ data, error: null }), then: result.then.bind(result),
  };
  for (const method of [builder.select, builder.eq, builder.in, builder.is, builder.order, builder.limit, builder.gt]) method.mockReturnValue(builder);
  return builder;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.role.mockResolvedValue({ id: "student", organizationId: "tenant", mustChangePassword: false });
  mocks.client.mockResolvedValue({ rpc: mocks.rpc, from: mocks.from }); mocks.rpc.mockResolvedValue({ data: true, error: null });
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
  it("verifies lecturer DB role without requiring a class", async () => {
    const context = await researchContext("lecturer");
    expect(context.role).toBe("lecturer");
    expect(mocks.role).toHaveBeenCalledWith("lecturer");
    expect(mocks.rpc).toHaveBeenCalledWith("student_research_has_role", { p_org: "tenant", p_role: "lecturer" });
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it.each(["student", "lecturer"] as const)("explicitly filters %s lists by audience, org and visible status", async (role) => {
    const builder = query([]); mocks.from.mockReturnValue(builder);
    expect(await listResearchForms(await researchContext(role))).toEqual([]);
    expect(builder.eq).toHaveBeenCalledWith("organization_id", "tenant");
    expect(builder.eq).toHaveBeenCalledWith("audience", role);
    expect(builder.in).toHaveBeenCalledWith("status", ["published", "closed"]);
    expect(mocks.from).toHaveBeenCalledWith("student_research_forms");
  });
  it("keeps admin form visibility org-scoped and across audiences", async () => {
    const builder = query([]); mocks.from.mockReturnValue(builder);
    await listResearchForms(await researchContext("admin"));
    expect(builder.eq).toHaveBeenCalledWith("organization_id", "tenant");
    expect(builder.eq).not.toHaveBeenCalledWith("audience", expect.anything());
  });
  it.each([false, true])("hides closed legacy forms unless an own historical response exists: %s", async (hasResponse) => {
    const legacy = { ...researchTestForm, system_key: "student-platform-feedback-v1", status: "closed" };
    const ownQuery = query(hasResponse ? [researchTestResponse()] : []);
    mocks.from.mockReturnValueOnce(query([legacy])).mockReturnValueOnce(query([])).mockReturnValueOnce(ownQuery).mockReturnValueOnce(query([]));
    const forms = await listResearchForms(await researchContext("student"));
    expect(forms).toHaveLength(hasResponse ? 1 : 0);
    expect(ownQuery.eq).toHaveBeenCalledWith("student_id", "student");
  });
  it("filters direct form reads by audience as well", async () => {
    const builder = query(null); mocks.from.mockReturnValue(builder);
    expect(await getResearchForm(await researchContext("lecturer"), researchTestIds.form)).toBeNull();
    expect(builder.eq).toHaveBeenCalledWith("audience", "lecturer");
    expect(builder.eq).toHaveBeenCalledWith("id", researchTestIds.form);
  });
  it("excludes withdrawn responses from admin listings but allows read-only detail", async () => {
    const builder = query([]); mocks.from.mockReturnValue(builder);
    const context = await researchContext("admin");
    await listSubmittedResearchResponses(context, null);
    expect(builder.is).toHaveBeenCalledWith("withdrawn_at", null);
    const response = { ...researchTestResponse(), withdrawn_at: "2026-12-03T10:00:00Z" };
    mocks.from.mockReturnValue(query(response));
    expect((await getSubmittedResearchResponse(context, response.id))?.withdrawn_at).toBe(response.withdrawn_at);
  });
  it("never grants lecturer access to admin submission reads", async () => {
    const context = await researchContext("lecturer");
    await expect(listSubmittedResearchResponses(context, null)).rejects.toThrow();
    await expect(getSubmittedResearchResponse(context, researchTestIds.response)).rejects.toThrow();
    expect(mocks.from).not.toHaveBeenCalled();
  });
  it("decodes new source fields and five-point answers without altering legacy snapshots", () => {
    const definition = PROPOSAL_QUESTIONNAIRES[1]!;
    const form = decodeResearchForm({ ...researchTestForm, questions: definition.questions, source_metadata: definition.sourceMetadata });
    expect(form.questions[0]).toEqual(definition.questions[0]);
    expect(form.source_metadata).toEqual(definition.sourceMetadata);
    const legacy = researchTestResponse();
    expect(decodeResearchResponse(legacy).form_snapshot.questions).toEqual(researchTestForm.questions);
    const response = decodeResearchResponse({ ...legacy, answers: { q1: 5 }, form_snapshot: { ...legacy.form_snapshot, audience: "student", system_key: definition.systemKey, source_metadata: definition.sourceMetadata, questions: definition.questions } });
    expect(response.answers.q1).toBe(5);
    expect(response.form_snapshot.source_metadata).toEqual(definition.sourceMetadata);
  });
});