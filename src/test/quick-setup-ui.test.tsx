/** @format */

import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { FormState } from "@/actions/administration/accounts";
import type { QuickSetupDraftView } from "@/server/repositories/ai-drafts";

const mocks = vi.hoisted(() => ({
  generate: vi.fn<(previous: FormState, data: FormData) => Promise<FormState>>(),
  update: vi.fn(), approve: vi.fn(), discard: vi.fn(), push: vi.fn(), refresh: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: mocks.push, refresh: mocks.refresh }) }));
vi.mock("@/actions/courses/quick-setup", () => ({
  generateQuickSetupDraftAction: mocks.generate,
  updateQuickSetupDraftAction: mocks.update,
  approveQuickSetupDraftAction: mocks.approve,
  discardQuickSetupDraftAction: mocks.discard,
}));
vi.mock("@/features/quick-setup/components/apply-panel", () => ({ ApplyPanel: () => null }));

import { QuickSetupLauncher } from "@/features/quick-setup/components/quick-setup-launcher";
import { DraftReview } from "@/features/quick-setup/components/draft-review";
import { MANDIRI_MODEL } from "@/lib/agents/engine";
import { localQuickSetup } from "@/lib/agents/local-drafts";

const classId = "11111111-1111-4111-8111-111111111111";
const resourceId = "22222222-2222-4222-8222-222222222222";
const documents = [{ id: resourceId, title: "RPS", extractedAt: null }];
const view: QuickSetupDraftView = {
  id: "33333333-3333-4333-8333-333333333333", status: "draft", model: MANDIRI_MODEL,
  promptVersion: 1, createdAt: "2026-12-03T00:00:00Z", updatedAt: "2026-12-03T00:00:00Z",
  provenance: {
    resourceId, resourceTitle: "RPS", checksum: null, extractedAt: null,
    documentType: "rps", instruction: null, truncated: false,
  },
  draft: localQuickSetup("CPMK-1: Menilai bukti dalam kebijakan publik.\nPertemuan 1: Kedudukan warga negara dalam konstitusi.", "rps"),
};

beforeEach(() => {
  vi.clearAllMocks();
  mocks.generate.mockResolvedValue({ ok: true, message: "Draf tersimpan." });
});

describe("pilihan mesin dan tinjauan RPS", () => {
  it("mandiri default dikirim dan batas instruksi bebas terlihat", async () => {
    render(<QuickSetupLauncher classId={classId} documents={documents} />);
    expect(screen.getByLabelText("Mesin penyusun")).toHaveValue("mandiri");
    expect(screen.getByText(/Instruksi bebas tidak ditafsirkan/)).toBeVisible();
    await userEvent.click(screen.getByRole("button", { name: "Susun draf dari sumber" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledOnce());
    const data = mocks.generate.mock.calls[0]![1];
    expect(data.get("preferredEngine")).toBe("mandiri");
    expect(data.get("resourceId")).toBe(resourceId);
  });

  it("otomatis dikirim hanya setelah dipilih; reset formulir kembali ke mandiri", async () => {
    mocks.generate.mockResolvedValue({ error: "Gagal menyimpan draf." });
    render(<QuickSetupLauncher classId={classId} documents={documents} />);
    await userEvent.selectOptions(screen.getByLabelText("Mesin penyusun"), "auto");
    await userEvent.click(screen.getByRole("button", { name: "Susun draf dari sumber" }));
    expect(await screen.findByText("Gagal menyimpan draf.")).toBeVisible();
    expect(mocks.generate.mock.calls[0]![1].get("preferredEngine")).toBe("auto");
    expect(screen.getByLabelText("Mesin penyusun")).toHaveValue("mandiri");
    await userEvent.click(screen.getByRole("button", { name: "Susun draf dari sumber" }));
    await waitFor(() => expect(mocks.generate).toHaveBeenCalledTimes(2));
    expect(mocks.generate.mock.calls[1]![1].get("preferredEngine")).toBe("mandiri");
  });

  it("dokumen kosong tidak menyediakan jalur generasi", () => {
    render(<QuickSetupLauncher classId={classId} documents={[]} />);
    expect(screen.queryByRole("button", { name: "Susun draf dari sumber" })).not.toBeInTheDocument();
    expect(mocks.generate).not.toHaveBeenCalled();
  });

  it("tinjauan menampilkan kategori kegagalan tanpa menyetujui atau mengubah draf", () => {
    render(<DraftReview classId={classId} view={{ ...view, provenance: {
      ...view.provenance, preferredEngine: "auto", fallbackReason: "external_rejected", externalFailureCategory: "authorization",
    } }} />);
    expect(screen.getByLabelText("Penjelasan mesin penyusun")).toHaveTextContent("HTTP 401/403");
    expect(screen.getByLabelText("Penjelasan mesin penyusun")).toHaveTextContent("Draf disusun dengan Mandiri");
    expect(mocks.approve).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });

  it("draf lama yang disetujui tetap dapat dilihat tanpa dugaan kuota atau perubahan data", () => {
    render(<DraftReview classId={classId} view={{ ...view, status: "approved", provenance: { ...view.provenance, fallbackReason: "external_rejected" } }} />);
    expect(screen.getByLabelText("Penjelasan mesin penyusun")).toHaveTextContent("penyebab rinci tidak tercatat");
    expect(screen.queryByRole("button", { name: "Setujui draf" })).not.toBeInTheDocument();
    expect(mocks.approve).not.toHaveBeenCalled();
    expect(mocks.update).not.toHaveBeenCalled();
  });
});