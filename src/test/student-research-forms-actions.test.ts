/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { researchTestForm, researchTestIds, researchTestResponse } from "./student-research-forms-fixtures";

const mocks = vi.hoisted(() => ({ context: vi.fn(), form: vi.fn(), own: vi.fn(), rpc: vi.fn(), revalidate: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: mocks.revalidate }));
vi.mock("@/server/repositories/student-research-forms", () => ({ researchContext: mocks.context, getResearchForm: mocks.form, getOwnResearchResponse: mocks.own }));
import { saveStudentResearchFormAction, saveStudentResearchResponseAction, setStudentResearchFormStatusAction } from "@/actions/research/student-forms";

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
});