/** @format */
import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { researchTestForm, researchTestResponse } from "./student-research-forms-fixtures";
import { PROPOSAL_QUESTIONNAIRES } from "@/lib/research/proposal-questionnaires";
import { IDENTIFIED_CONSENT_STATEMENT } from "@/lib/research/student-forms";
const mocks = vi.hoisted(() => ({ save: vi.fn(async () => ({ error: "Lengkapi jawaban wajib." })), withdraw: vi.fn(async () => ({ error: "Konfirmasikan penarikan." })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/features/research/components/focus-lock", () => ({ FocusLock: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/actions/research/student-forms", () => ({ saveStudentResearchResponseAction: mocks.save, saveStudentResearchFormAction: mocks.save, setStudentResearchFormStatusAction: vi.fn(), withdrawStudentResearchResponseAction: mocks.withdraw }));
import { StudentResearchResponseForm } from "@/features/research/components/student-research-response-form";
import { StudentResearchResponseDetail } from "@/features/research/components/student-research-response-detail";
import { StudentResearchBuilder } from "@/features/research/components/student-research-builder";
import { StudentResearchWithdrawal } from "@/features/research/components/student-research-withdrawal";

describe("student research UI", () => {
  it("offers a direct submit button and lists missing items next to it", async () => {
    mocks.save.mockClear();
    render(<StudentResearchResponseForm form={researchTestForm} response={null} />);
    expect(screen.getByRole("button", { name: "Simpan draft dulu" })).toBeVisible();
    const consent = screen.getByRole("checkbox"); expect(consent).not.toBeChecked();
    await userEvent.click(screen.getByRole("button", { name: "Kumpulkan jawaban" }));
    expect(await screen.findByText(/Belum bisa dikumpulkan/)).toBeVisible();
    expect(screen.getByText(/Universitas asal · Fakultas/)).toBeVisible();
    expect(mocks.save).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(/nama akun/i)).toBeNull();
  });
  it("shows every final answer and distinguishes account institution from reported university", () => {
    render(<StudentResearchResponseDetail response={researchTestResponse()} />);
    expect(screen.getByText("Institusi Akun")).toBeVisible();
    expect(screen.getByText("Universitas Asal Berbeda")).toBeVisible();
    expect(screen.getByText("Mahasiswa Uji")).toBeVisible();
    expect(screen.getByText("Tidak dijawab")).toBeVisible();
    expect(screen.getByText(/Baris pertama/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
  it("starts with an empty draft and explicitly disclaims scientific validation", () => {
    render(<StudentResearchBuilder />);
    expect(screen.getByLabelText("Pertanyaan, satu per baris")).toHaveValue("");
    expect(screen.getByText(/bukan klaim instrumen tervalidasi ilmiah/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Simpan draft" })).toBeVisible();
  });
  it("preserves unsaved answers and affiliation after a server validation error", async () => {
    render(<StudentResearchResponseForm form={researchTestForm} response={null} />);
    const user = userEvent.setup();
    const university = screen.getByLabelText("Universitas asal");
    const answer = screen.getByRole("textbox", { name: researchTestForm.questions[1]!.text });
    await user.type(university, "Universitas saya");
    await user.type(answer, "Jawaban yang belum tersimpan");
    await user.click(screen.getByRole("button", { name: "Simpan draft dulu" }));
    expect(await screen.findByText("Lengkapi jawaban wajib.")).toBeVisible();
    expect(university).toHaveValue("Universitas saya");
    expect(answer).toHaveValue("Jawaban yang belum tersimpan");
  });
  it("preserves the administrator's question text when a save fails", async () => {
    render(<StudentResearchBuilder />);
    const user = userEvent.setup();
    const questions = screen.getByLabelText("Pertanyaan, satu per baris");
    await user.type(questions, "text | wajib | Pertanyaan saya");
    await user.click(screen.getByRole("button", { name: "Simpan draft" }));
    expect(await screen.findByText("Lengkapi jawaban wajib.")).toBeVisible();
    expect(questions).toHaveValue("text | wajib | Pertanyaan saya");
  });
  it.each(PROPOSAL_QUESTIONNAIRES)("renders exact $title questions with five labelled options and no preselected score", (definition) => {
    const form = { ...researchTestForm, audience: definition.audience, questions: definition.questions };
    render(<StudentResearchResponseForm form={form} response={null} />);
    for (const question of definition.questions) {
      if (question.type === "rating") {
        const group = screen.getByRole("group", { name: new RegExp(question.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")) });
        const radios = within(group).getAllByRole("radio");
        expect(radios).toHaveLength(5);
        radios.forEach((radio) => expect(radio).not.toBeChecked());
        expect(within(group).getByLabelText("3 · Ragu-ragu")).toBeVisible();
        expect(within(group).getByLabelText("5 · Sangat setuju")).toBeVisible();
      } else expect(screen.getByRole("textbox", { name: question.text })).toHaveValue("");
    }
    expect(screen.getByLabelText("Universitas asal")).toHaveValue("");
    expect(screen.getByText(IDENTIFIED_CONSENT_STATEMENT)).toBeVisible();
  });
  it("groups response indicators and keeps legacy four-point scales", () => {
    const { rerender } = render(<StudentResearchResponseForm form={{ ...researchTestForm, questions: PROPOSAL_QUESTIONNAIRES[1]!.questions }} response={null} />);
    for (const name of ["Kognitif", "Afektif", "Konatif"]) expect(screen.getByRole("heading", { name })).toBeVisible();
    rerender(<StudentResearchResponseForm form={researchTestForm} response={null} />);
    const radios = within(screen.getByRole("group", { name: /Petunjuk mudah/ })).getAllByRole("radio");
    expect(radios).toHaveLength(4);
    expect(screen.getByLabelText("3 · Setuju")).toBeVisible();
  });
  it("shows withdrawn final answers read-only, with source and the actual five-point label", () => {
    const definition = PROPOSAL_QUESTIONNAIRES[1]!;
    const response = researchTestResponse();
    response.form_snapshot = { ...response.form_snapshot, questions: definition.questions, source_metadata: definition.sourceMetadata };
    response.answers = { q1: 5 }; response.withdrawn_at = "2026-12-03T10:00:00Z";
    render(<StudentResearchResponseDetail response={response} />);
    expect(screen.getByRole("status")).toHaveTextContent("Persetujuan ditarik");
    expect(screen.getByText("Sangat setuju")).toBeVisible();
    expect(screen.getByRole("region", { name: "Sumber instrumen" })).toHaveTextContent("Lampiran 9");
    expect(screen.queryByRole("textbox")).toBeNull(); expect(screen.queryByRole("button")).toBeNull();
  });
  it("opens a separate unselected confirmation step before withdrawing and allows cancellation", async () => {
    const response = researchTestResponse();
    render(<StudentResearchWithdrawal formId={response.form_id} responseId={response.id} audience="lecturer" />);
    expect(screen.queryByRole("checkbox")).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Tarik persetujuan penelitian" }));
    expect(screen.getByRole("checkbox")).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Konfirmasi penarikan persetujuan" })).toBeVisible();
    expect(screen.getByText(/tanpa dampak terhadap nilai/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: /Batal/ }));
    expect(screen.queryByRole("checkbox")).toBeNull(); expect(mocks.withdraw).not.toHaveBeenCalled();
  });
});