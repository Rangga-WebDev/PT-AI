/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { researchTestForm, researchTestIds, researchTestResponse } from "./student-research-forms-fixtures";
import { PROPOSAL_QUESTIONNAIRES } from "@/lib/research/proposal-questionnaires";

const mocks = vi.hoisted(() => ({ context: vi.fn(), form: vi.fn(), own: vi.fn(), rpc: vi.fn(), revalidate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/server/repositories/student-research-forms", () => ({ researchContext: mocks.context, getResearchForm: mocks.form, getOwnResearchResponse: mocks.own }));
import { saveStudentResearchFormAction, saveStudentResearchResponseAction, setStudentResearchFormStatusAction, withdrawStudentResearchResponseAction } from "@/actions/research/student-forms";

function responseData() {
  const data = new FormData();
  Object.entries({ formId: researchTestIds.form, revision: "0", intent: "submit", attested: "on", answer_q1: "4", answer_q2: "Pengalaman saya", university: "Asal berbeda", faculty: "Fakultas", program: "Program", student_id: "imposter", full_name: "Fake", organization_id: "other" }).forEach(([key, value]) => data.set(key, value));
  return data;
}
beforeEach(() => {
  vi.resetAllMocks();
  mocks.context.mockResolvedValue({ user: { id: researchTestIds.student, organizationId: researchTestIds.org }, client: { rpc: mocks.rpc } });
  mocks.form.mockResolvedValue(researchTestForm); mocks.own.mockResolvedValue(null);
  mocks.rpc.mockResolvedValue({ data: researchTestResponse(), error: null });
});
describe("student research actions", () => {
  it("requires student access and never forwards forged identity, tenant or owner", async () => {
    expect((await saveStudentResearchResponseAction({}, responseData())).ok).toBe(true);
    expect(mocks.context).toHaveBeenCalledWith("student");
    expect(mocks.rpc).toHaveBeenCalledWith("student_research_save_response", {
      p_form_id: researchTestIds.form, p_expected_revision: 0, p_answers: { q1: 4, q2: "Pengalaman saya" },
      p_affiliation: { university: "Asal berbeda", faculty: "Fakultas", program: "Program", provenance: "respondent_reported" },
      p_submit: true, p_attested: true,
    });
  });
  it("handles final retries without writing anything", async () => {
    mocks.own.mockResolvedValue(researchTestResponse());
    const data = responseData(); data.set("answer_q1", "1");
    expect((await saveStudentResearchResponseAction({}, data)).ok).toBe(true);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("allows an incomplete draft, rejects final missing consent and unknown questions", async () => {
    const data = responseData(); data.set("intent", "draft"); data.delete("attested"); data.delete("answer_q2");
    expect((await saveStudentResearchResponseAction({}, data)).ok).toBe(true);
    mocks.rpc.mockClear(); data.set("intent", "submit");
    expect((await saveStudentResearchResponseAction({}, data)).error).toMatch(/Persetujuan/);
    data.set("attested", "on"); data.set("answer_unknown", "evil");
    expect((await saveStudentResearchResponseAction({}, data)).error).toMatch(/dikenal/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("does not report success when the DB rejects a stale concurrent revision", async () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    mocks.rpc.mockResolvedValue({ data: null, error: { code: "40001", message: "stale draft" } });
    expect((await saveStudentResearchResponseAction({}, responseData())).ok).not.toBe(true);
    expect(mocks.revalidate).not.toHaveBeenCalled(); spy.mockRestore();
  });
  it("requires admin access and human review before publishing", async () => {
    const data = new FormData(); data.set("id", researchTestIds.form); data.set("version", "2"); data.set("status", "published");
    expect((await setStudentResearchFormStatusAction({}, data)).error).toMatch(/Konfirmasi/);
    expect(mocks.context).toHaveBeenCalledWith("admin"); expect(mocks.rpc).not.toHaveBeenCalled();
    data.set("reviewed", "on"); expect((await setStudentResearchFormStatusAction({}, data)).ok).toBe(true);
  });
  it("does not allow editing published definitions", async () => {
    const data = new FormData(); data.set("id", researchTestIds.form);
    expect((await saveStudentResearchFormAction({}, data)).error).toMatch(/draft/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("saves lecturer answers using the real lecturer guard and five-point proposal scale", async () => {
    const definition = PROPOSAL_QUESTIONNAIRES[2]!;
    mocks.form.mockResolvedValue({ ...researchTestForm, audience: definition.audience, questions: definition.questions });
    const data = responseData(); data.set("audience", "lecturer"); data.set("intent", "draft"); data.delete("answer_q2"); data.set("answer_q1", "5");
    const result = await saveStudentResearchResponseAction({}, data);
    expect(result.ok).toBe(true);
    expect(result.redirectTo).toBe(`/app/lecturer/research-forms/${researchTestIds.form}`);
    expect(mocks.context).toHaveBeenCalledWith("lecturer");
    expect(mocks.rpc).toHaveBeenCalledWith("student_research_save_response", expect.objectContaining({ p_answers: { q1: 5 } }));
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/lecturer/dashboard");
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/student/dashboard");
  });
  it("does not trust a hidden audience or permit cross-audience answers", async () => {
    const data = responseData(); data.set("audience", "admin");
    expect((await saveStudentResearchResponseAction({}, data)).error).toBeTruthy();
    expect(mocks.context).not.toHaveBeenCalled();
    data.set("audience", "lecturer");
    expect((await saveStudentResearchResponseAction({}, data)).error).toMatch(/peran/);
    expect(mocks.context).toHaveBeenCalledWith("lecturer");
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("stops when the authenticated role guard denies a forged audience", async () => {
    const { AuthorizationError } = await import("@/lib/errors");
    mocks.context.mockRejectedValue(new AuthorizationError());
    const data = responseData(); data.set("audience", "lecturer");
    expect((await saveStudentResearchResponseAction({}, data)).ok).not.toBe(true);
    expect(mocks.form).not.toHaveBeenCalled(); expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("blocks new drafts on closed forms and resubmission after withdrawal", async () => {
    mocks.form.mockResolvedValue({ ...researchTestForm, status: "closed" });
    expect((await saveStudentResearchResponseAction({}, responseData())).error).toMatch(/ditutup/);
    mocks.form.mockResolvedValue(researchTestForm);
    mocks.own.mockResolvedValue({ ...researchTestResponse(), withdrawn_at: "2026-12-03T10:00:00Z" });
    expect((await saveStudentResearchResponseAction({}, responseData())).error).toMatch(/ditarik/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("blocks built-in editing and publication before the database", async () => {
    mocks.form.mockResolvedValue({ ...researchTestForm, system_key: "proposal-student-needs-v1", status: "draft" });
    const data = new FormData(); data.set("id", researchTestIds.form); data.set("status", "published");
    expect((await saveStudentResearchFormAction({}, data)).error).toMatch(/bawaan/);
    expect((await setStudentResearchFormStatusAction({}, data)).error).toMatch(/bawaan/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
});

describe("own-response withdrawal", () => {
  function withdrawalData() {
    const data = new FormData();
    Object.entries({ formId: researchTestIds.form, responseId: researchTestIds.response, audience: "student", confirmed: "on" }).forEach(([key, value]) => data.set(key, value));
    return data;
  }
  it("requires explicit second confirmation and an owned final response", async () => {
    const data = withdrawalData(); data.delete("confirmed");
    expect((await withdrawStudentResearchResponseAction({}, data)).error).toMatch(/Konfirmasikan/);
    data.set("confirmed", "on");
    expect((await withdrawStudentResearchResponseAction({}, data)).error).toMatch(/milik Anda/);
    mocks.own.mockResolvedValue({ ...researchTestResponse(), status: "draft" });
    expect((await withdrawStudentResearchResponseAction({}, data)).error).toMatch(/milik Anda/);
    mocks.own.mockResolvedValue(researchTestResponse()); data.set("responseId", researchTestIds.student);
    expect((await withdrawStudentResearchResponseAction({}, data)).error).toMatch(/milik Anda/);
    expect(mocks.rpc).not.toHaveBeenCalled();
  });
  it("withdraws only the looked-up own response and refreshes admin detail and dashboards", async () => {
    mocks.own.mockResolvedValue(researchTestResponse());
    const data = withdrawalData(); data.set("student_id", "forged");
    expect((await withdrawStudentResearchResponseAction({}, data)).ok).toBe(true);
    expect(mocks.rpc).toHaveBeenCalledWith("student_research_withdraw_response", { p_response_id: researchTestIds.response });
    expect(mocks.revalidate).toHaveBeenCalledWith(`/app/admin/research-forms/submissions/${researchTestIds.response}`);
    expect(mocks.revalidate).toHaveBeenCalledWith("/app/student/dashboard");
  });
  it("supports idempotent lecturer withdrawal on a closed form without editing answers", async () => {
    mocks.form.mockResolvedValue({ ...researchTestForm, audience: "lecturer", status: "closed" });
    mocks.own.mockResolvedValue({ ...researchTestResponse(), withdrawn_at: "2026-12-03T10:00:00Z" });
    const data = withdrawalData(); data.set("audience", "lecturer");
    expect((await withdrawStudentResearchResponseAction({}, data)).redirectTo).toBe(`/app/lecturer/research-forms/${researchTestIds.form}`);
    expect(mocks.context).toHaveBeenCalledWith("lecturer"); expect(mocks.rpc).not.toHaveBeenCalled();
  });
});