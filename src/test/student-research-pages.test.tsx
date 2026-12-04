/** @format */
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PROPOSAL_QUESTIONNAIRES } from "@/lib/research/proposal-questionnaires";
import { LECTURER_NAV } from "@/lib/navigation";
import { researchTestForm, researchTestIds, researchTestResponse } from "./student-research-forms-fixtures";

const mocks = vi.hoisted(() => ({ context: vi.fn(), forms: vi.fn(), responses: vi.fn(), form: vi.fn(), own: vi.fn(), institution: vi.fn(), submitted: vi.fn(), admin: vi.fn(), push: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/navigation", () => ({ notFound: () => { throw new Error("NOT_FOUND"); }, useRouter: () => ({ push: mocks.push }) }));
vi.mock("@/lib/supabase/auth", () => ({ requireAdminAccess: mocks.admin }));
vi.mock("@/features/research/components/focus-lock", () => ({ FocusLock: ({ children }: { children: React.ReactNode }) => children }));
vi.mock("@/actions/research/student-forms", () => ({ saveStudentResearchResponseAction: vi.fn(), withdrawStudentResearchResponseAction: vi.fn(), saveStudentResearchFormAction: vi.fn(), setStudentResearchFormStatusAction: vi.fn() }));
vi.mock("@/server/repositories/student-research-forms", () => ({ researchContext: mocks.context, listResearchForms: mocks.forms, listOwnResearchResponses: mocks.responses, getResearchForm: mocks.form, getOwnResearchResponse: mocks.own, getAccountInstitution: mocks.institution, listSubmittedResearchResponses: mocks.submitted }));

import { ProposalQuestionnaireDashboard } from "@/features/research/components/proposal-questionnaire-dashboard";
import { ResearchFormPage, ResearchFormsPage } from "@/features/research/components/student-research-pages";
import AdminFormsPage from "@/app/(protected)/app/admin/research-forms/page";
import AdminFormPage from "@/app/(protected)/app/admin/research-forms/[formId]/page";
import AdminSubmissionsPage from "@/app/(protected)/app/admin/research-forms/submissions/page";

const forms = PROPOSAL_QUESTIONNAIRES.map((definition, index) => ({
  ...researchTestForm, id: `71000000-0000-4000-8000-00000000001${index}`,
  title: definition.title, instructions: definition.instructions, questions: definition.questions,
  audience: definition.audience, system_key: definition.systemKey, source_metadata: definition.sourceMetadata,
}));

beforeEach(() => {
  vi.resetAllMocks();
  mocks.context.mockImplementation(async (role) => ({ role, user: { id: researchTestIds.student, fullName: "Responden Uji", identifier: "1234" } }));
  mocks.forms.mockResolvedValue(forms.slice(0, 2)); mocks.responses.mockResolvedValue([]);
  mocks.form.mockResolvedValue(forms[0]); mocks.own.mockResolvedValue(null); mocks.institution.mockResolvedValue("Institusi Akun");
  mocks.submitted.mockResolvedValue({ rows: [], next: null });
});

describe("proposal questionnaire dashboards and pages", () => {
  it("shows both named student instruments, appendices, scales and direct fill links without class/review data", async () => {
    render(await ProposalQuestionnaireDashboard({ audience: "student" }));
    for (const form of forms.slice(0, 2)) {
      const link = screen.getByRole("link", { name: `Isi angket: ${form.title}` });
      expect(link).toHaveAttribute("href", `/app/student/research-forms/${form.id}`);
      const item = link.closest("li")!;
      expect(item).toHaveTextContent(`Lampiran ${form.source_metadata.appendix}`);
      expect(item).toHaveTextContent("Skala 1–5"); expect(item).toHaveTextContent("Belum diisi");
    }
    expect(screen.getByText(/tanpa kelas atau persetujuan dosen/)).toBeVisible();
    expect(mocks.context).toHaveBeenCalledWith("student");
  });
  it("uses actual own response states, including withdrawal, rather than enrollment or all-final claims", async () => {
    mocks.responses.mockResolvedValue([
      { ...researchTestResponse(), form_id: forms[0]!.id, status: "draft" },
      { ...researchTestResponse(), form_id: forms[1]!.id, withdrawn_at: "2026-12-03T10:00:00Z" },
    ]);
    render(await ResearchFormsPage({ audience: "student" }));
    expect(screen.getByText(/2 instrumen tersedia · 0 kiriman final · 1 draft · 1 persetujuan ditarik/)).toBeVisible();
    expect(screen.getByText("Draft tersimpan")).toBeVisible();
    expect(screen.getByText("Persetujuan ditarik")).toBeVisible();
    expect(screen.queryByText("Sudah dikirim final")).toBeNull();
  });
  it("shows only the lecturer's own instrument and keeps expert/upload navigation separate", async () => {
    mocks.forms.mockResolvedValue(forms);
    render(await ProposalQuestionnaireDashboard({ audience: "lecturer" }));
    expect(screen.getByRole("link", { name: "Isi angket: Angket Respons Dosen" })).toHaveAttribute("href", `/app/lecturer/research-forms/${forms[2]!.id}`);
    expect(screen.queryByText("Angket Respons Mahasiswa")).toBeNull();
    expect(screen.getByText(/terpisah dari lembar ahli A–E/)).toBeVisible();
    expect(mocks.context).toHaveBeenCalledWith("lecturer");
    const links = LECTURER_NAV.flatMap((section) => section.items).map((item) => item.href);
    expect(links).toContain("/app/lecturer/research-forms"); expect(links).toContain("/app/lecturer/expert-validation"); expect(links).toContain("/app/lecturer/validator-uploads");
  });
  it("does not pretend an unprovisioned instrument is fillable or answered", async () => {
    mocks.forms.mockResolvedValue([]);
    render(await ProposalQuestionnaireDashboard({ audience: "student" }));
    expect(screen.getAllByText(/Belum tersedia di institusi akun/)).toHaveLength(2);
    expect(screen.queryByRole("link", { name: /^Isi angket:/ })).toBeNull();
  });
  it("opens an empty draft with blank scores and separate account versus reported affiliation", async () => {
    render(await ResearchFormPage({ audience: "student", formId: forms[0]!.id }));
    expect(screen.getByRole("status")).toHaveTextContent("Belum diisi · draft baru, belum tersimpan");
    expect(screen.getByLabelText("Universitas asal")).toHaveValue("");
    expect(screen.getByRole("button", { name: "Kumpulkan jawaban" })).toBeVisible();
    expect(screen.getByText("Institusi akun / tenant: Institusi Akun")).toBeVisible();
    expect(screen.getByRole("button", { name: "Simpan draft dulu" })).toBeVisible();
  });
  it("keeps final/withdrawn snapshots read-only and removes withdrawal/edit controls once withdrawn", async () => {
    const response = { ...researchTestResponse(), withdrawn_at: "2026-12-03T10:00:00Z" };
    mocks.own.mockResolvedValue(response);
    render(await ResearchFormPage({ audience: "student", formId: forms[0]!.id }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(response.form_snapshot.title);
    expect(screen.getByRole("status")).toHaveTextContent("Persetujuan ditarik");
    expect(screen.queryByRole("textbox")).toBeNull(); expect(screen.queryByRole("button")).toBeNull();
  });
  it("shows two-step withdrawal only for an own final response", async () => {
    mocks.own.mockResolvedValue(researchTestResponse());
    render(await ResearchFormPage({ audience: "student", formId: forms[0]!.id }));
    expect(screen.getByRole("button", { name: "Tarik persetujuan penelitian" })).toBeVisible();
    expect(screen.queryByRole("textbox")).toBeNull(); expect(screen.queryByRole("checkbox")).toBeNull();
  });
  it("rejects direct cross-audience URLs and closed forms without history", async () => {
    mocks.form.mockResolvedValue(forms[2]);
    await expect(ResearchFormPage({ audience: "student", formId: forms[2]!.id })).rejects.toThrow("NOT_FOUND");
    mocks.form.mockResolvedValue({ ...forms[0], status: "closed" });
    await expect(ResearchFormPage({ audience: "student", formId: forms[0]!.id })).rejects.toThrow("NOT_FOUND");
  });
  it("retains read-only access to a closed legacy draft", async () => {
    mocks.form.mockResolvedValue({ ...researchTestForm, status: "closed", system_key: "student-platform-feedback-v1" });
    mocks.own.mockResolvedValue({ ...researchTestResponse(), status: "draft", identity_snapshot: null });
    render(await ResearchFormPage({ audience: "student", formId: researchTestIds.form }));
    expect(screen.getByText(/Penerimaan jawaban ditutup/)).toBeVisible();
    expect(screen.getByText(/Baris pertama/)).toBeVisible();
    expect(screen.queryByRole("button")).toBeNull();
  });
});

describe("admin proposal forms", () => {
  it("does not offer edit, publish or close controls for built-in instruments", async () => {
    mocks.form.mockResolvedValue(forms[2]);
    render(await AdminFormPage({ params: Promise.resolve({ formId: forms[2]!.id }) }));
    expect(screen.getByRole("region", { name: "Sumber instrumen" })).toHaveTextContent("Lampiran 8");
    expect(screen.getAllByRole("button")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Salin tautan: Tautan pengisian untuk dosen" })).toBeVisible();
    expect(screen.getAllByRole("textbox")).toHaveLength(1);
    expect(screen.getByRole("textbox")).toHaveAttribute("readonly");
    expect(screen.queryByRole("checkbox")).toBeNull();
    expect(screen.queryByRole("heading", { name: "Publikasi dan penerimaan" })).toBeNull();
    for (const question of forms[2]!.questions) expect(screen.getByText(question.text)).toBeVisible();
  });
  it("shares only published forms in the list, with exact proposal titles and audience-specific destinations", async () => {
    const draft = { ...researchTestForm, id: "71000000-0000-4000-8000-000000000020", status: "draft", title: "Draft admin" };
    const closed = { ...researchTestForm, id: "71000000-0000-4000-8000-000000000021", status: "closed", system_key: "student-platform-feedback-v1", title: "Angket arsip" };
    mocks.forms.mockResolvedValue([...forms, draft, closed]);
    render(await AdminFormsPage());
    expect(mocks.admin).toHaveBeenCalledOnce();
    expect(mocks.context).toHaveBeenCalledWith("admin");
    expect(screen.getAllByRole("textbox")).toHaveLength(3);
    for (const form of forms) {
      const row = within(screen.getByRole("heading", { name: form.title }).closest("li")!);
      expect(row.getByRole("textbox")).toHaveValue(`${window.location.origin}/app/${form.audience}/research-forms/${form.id}`);
      expect(row.getByRole("button", { name: /^Salin tautan:/ })).toBeVisible();
      expect(row.getByRole("link", { name: "Lihat instrumen & sumber" })).toHaveAttribute("href", `/app/admin/research-forms/${form.id}`);
    }
    for (const form of [draft, closed]) {
      const row = within(screen.getByRole("heading", { name: form.title }).closest("li")!);
      expect(row.queryByRole("textbox")).toBeNull();
      expect(row.queryByRole("button", { name: /^Salin tautan:/ })).toBeNull();
      expect(row.getByRole("link")).toHaveAttribute("href", `/app/admin/research-forms/${form.id}`);
    }
    expect(screen.getByText(/Draft belum dapat dibagikan/)).toBeVisible();
    expect(screen.getByText(/Penerimaan ditutup. Tautan pengisian tidak tersedia/)).toBeVisible();
    expect(screen.getByText(/Penerima harus masuk dengan akun sendiri/)).toHaveTextContent("tidak mendaftarkan penerima ke kelas");
  });
  it.each(forms)("shares the published $title detail without changing its title or audience", async (form) => {
    mocks.form.mockResolvedValue(form);
    render(await AdminFormPage({ params: Promise.resolve({ formId: form.id }) }));
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent(form.title);
    const share = within(screen.getByRole("region", { name: "Bagikan angket" }));
    expect(share.getByRole("textbox")).toHaveValue(`${window.location.origin}/app/${form.audience}/research-forms/${form.id}`);
    expect(share.getByText(/Penerima harus masuk dengan akun sendiri/)).toHaveTextContent("Tautan tidak membagikan akun, kredensial, atau jawaban");
  });
  it.each(["draft", "closed"])("does not expose a recipient URL for a %s detail and preserves publication controls", async (status) => {
    mocks.form.mockResolvedValue({ ...researchTestForm, status });
    render(await AdminFormPage({ params: Promise.resolve({ formId: researchTestIds.form }) }));
    const share = within(screen.getByRole("region", { name: "Bagikan angket" }));
    expect(share.queryByRole("textbox")).toBeNull();
    expect(share.queryByRole("button")).toBeNull();
    expect(screen.getByRole("button", { name: "Publikasikan untuk mahasiswa" })).toBeVisible();
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });
  it("keeps a closed legacy built-in read-only without a share link or publication control", async () => {
    mocks.form.mockResolvedValue({ ...researchTestForm, status: "closed", system_key: "student-platform-feedback-v1" });
    render(await AdminFormPage({ params: Promise.resolve({ formId: researchTestIds.form }) }));
    expect(screen.queryByRole("button")).toBeNull();
    expect(screen.queryByRole("textbox")).toBeNull();
    expect(screen.getByText(/Penerimaan ditutup. Tautan pengisian tidak tersedia/)).toBeVisible();
  });
  it("retains the close control for a published custom form alongside sharing", async () => {
    mocks.form.mockResolvedValue(researchTestForm);
    render(await AdminFormPage({ params: Promise.resolve({ formId: researchTestIds.form }) }));
    expect(screen.getByRole("button", { name: "Tutup penerimaan jawaban" })).toBeVisible();
    expect(screen.getByRole("button", { name: /^Salin tautan:/ })).toBeVisible();
  });
  it("does not load admin form data when authorization rejects sharing-page access", async () => {
    mocks.admin.mockRejectedValue(new Error("FORBIDDEN"));
    await expect(AdminFormsPage()).rejects.toThrow("FORBIDDEN");
    await expect(AdminFormPage({ params: Promise.resolve({ formId: researchTestIds.form }) })).rejects.toThrow("FORBIDDEN");
    expect(mocks.forms).not.toHaveBeenCalled(); expect(mocks.form).not.toHaveBeenCalled();
    expect(mocks.context).not.toHaveBeenCalled();
  });
  it("preserves the custom draft builder and publication workflow", async () => {
    mocks.form.mockResolvedValue({ ...researchTestForm, status: "draft" });
    render(await AdminFormPage({ params: Promise.resolve({ formId: researchTestIds.form }) }));
    expect(screen.getByRole("button", { name: "Simpan draft" })).toBeVisible();
    expect(screen.getByRole("button", { name: "Publikasikan untuk mahasiswa" })).toBeVisible();
  });
  it("labels lecturer and legacy student submissions separately and links both privacy modes", async () => {
    const lecturer = { ...researchTestResponse(), id: forms[2]!.id, form_snapshot: { ...researchTestResponse().form_snapshot, audience: "lecturer", source_metadata: forms[2]!.source_metadata } };
    mocks.submitted.mockResolvedValue({ rows: [researchTestResponse(), lecturer], next: null });
    render(await AdminSubmissionsPage({ searchParams: Promise.resolve({}) }));
    expect(screen.getByText(/Kiriman dosen · Lampiran 8/)).toBeVisible();
    expect(screen.getByText(/Kiriman mahasiswa · Arsip/)).toBeVisible();
    const downloads = within(screen.getByRole("region", { name: "Unduhan lengkap" }));
    expect(downloads.getByRole("link", { name: "Analisis tersamar · CSV" })).toHaveAttribute("href", "/api/research/student-forms/export?format=csv&privacy=analysis");
    expect(downloads.getByRole("link", { name: /jawaban beridentitas/ })).toHaveAttribute("href", "/api/research/student-forms/export?format=csv&privacy=identified");
  });
});