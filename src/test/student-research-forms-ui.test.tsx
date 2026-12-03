/** @format */
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { researchTestForm, researchTestResponse } from "./student-research-forms-fixtures";
const mocks = vi.hoisted(() => ({ save: vi.fn(async () => ({ error: "Lengkapi jawaban wajib." })) }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn() }) }));
vi.mock("@/actions/research/student-forms", () => ({ saveStudentResearchResponseAction: mocks.save, saveStudentResearchFormAction: mocks.save, setStudentResearchFormStatusAction: vi.fn() }));
import { StudentResearchResponseForm } from "@/features/research/components/student-research-response-form";
import { StudentResearchResponseDetail } from "@/features/research/components/student-research-response-detail";
import { StudentResearchBuilder } from "@/features/research/components/student-research-builder";

describe("student research UI", () => {
  it("defaults to draft and makes final submission an explicit choice with attestation", async () => {
    render(<StudentResearchResponseForm form={researchTestForm} response={null} />);
    expect(screen.getByRole("button", { name: "Simpan draft" })).toBeVisible();
    const consent = screen.getByRole("checkbox"); expect(consent).not.toBeChecked();
    await userEvent.click(screen.getByLabelText(/Kirim final —/));
    expect(screen.getByRole("button", { name: "Kirim final dan kunci jawaban" })).toBeVisible();
    expect(consent).toBeRequired();
    expect(screen.getByLabelText("Universitas asal")).toBeRequired();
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
    await user.click(screen.getByRole("button", { name: "Simpan draft" }));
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
});