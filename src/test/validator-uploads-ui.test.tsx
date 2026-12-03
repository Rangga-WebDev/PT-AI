/** @format */

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ValidatorUploadForm } from "@/features/research/components/validator-upload-form";
import { ValidatorUploadList } from "@/features/research/components/validator-upload-list";

const router = vi.hoisted(() => ({ refresh: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));

const fetchMock = vi.fn<typeof fetch>();
const uploader = { name: "Dosen Pemilik Akun", identifier: "NIDN-123", id: "profile-account", organizationId: "tenant-account" };

beforeEach(() => { vi.clearAllMocks(); vi.stubGlobal("fetch", fetchMock); });
afterEach(() => vi.unstubAllGlobals());

function fillForm() {
  render(<ValidatorUploadForm uploader={uploader} />);
  fireEvent.change(screen.getByLabelText("Judul dokumen"), { target: { value: "Hasil validasi lembar A" } });
  fireEvent.change(screen.getByLabelText("Nama / kode instrumen"), { target: { value: "Instrumen A" } });
  fireEvent.change(screen.getByLabelText("Nama ahli / validator pada dokumen"), { target: { value: "Ahli Eksternal" } });
  fireEvent.change(screen.getByLabelText("Institusi ahli / validator"), { target: { value: "Institusi Ahli" } });
  fireEvent.change(screen.getByLabelText("Tanggal pada dokumen"), { target: { value: "2026-12-02" } });
  fireEvent.change(screen.getByLabelText("Deskripsi / konteks dokumen"), { target: { value: "Dokumen dari validator." } });
  fireEvent.change(screen.getByLabelText("Dokumen hasil validator"), { target: { files: [new File(["%PDF-1.7"], "hasil.pdf", { type: "application/pdf" })] } });
}

describe("validator upload UI", () => {
  it("clearly separates actual account from expert and optional affiliation", () => {
    render(<ValidatorUploadForm uploader={uploader} />);
    expect(screen.getByText(/Diunggah oleh akun Dosen Pemilik Akun/)).toBeInTheDocument();
    expect(screen.getByLabelText("Nama ahli / validator pada dokumen")).toHaveValue("");
    expect(screen.getByLabelText("Asal universitas pengunggah (opsional)")).not.toBeRequired();
    expect(screen.getByText(/Unggahan dokumen, isi belum diverifikasi/)).toBeInTheDocument();
  });

  it("rejects oversized file locally, preserving metadata", async () => {
    fillForm();
    const file = new File(["large"], "hasil.pdf", { type: "application/pdf" });
    Object.defineProperty(file, "size", { value: 3145729 });
    fireEvent.change(screen.getByLabelText("Dokumen hasil validator"), { target: { files: [file] } });
    fireEvent.submit(screen.getByRole("button", { name: "Unggah dokumen" }).closest("form")!);
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("3 MiB"));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Judul dokumen")).toHaveValue("Hasil validasi lembar A");
  });

  it("shows account identity and complete metadata without exposing Storage URLs", () => {
    const { container } = render(<ValidatorUploadList scope="admin" page={1} hasNext={false} rows={[{
      id: "upload-id", organization_id: "tenant-id", uploader_id: "profile-id",
      uploader_name: "Dosen Pengunggah", uploader_identifier: "NIDN-456", account_organization_name: "Organisasi Akun",
      home_university: "Universitas Pernyataan", document_title: "Dokumen Validator A", instrument_name: "Instrumen A",
      expert_name: "Ahli Eksternal", expert_institution: "Institusi Ahli", document_date: "2026-12-02",
      description: "Deskripsi lengkap", original_filename: "hasil.pdf", mime_type: "application/pdf", size_bytes: 32,
      created_at: "2026-12-02T10:00:00Z",
    }]} />);
    fireEvent.click(screen.getByText("Metadata lengkap"));
    expect(screen.getByText("Organisasi Akun")).toBeInTheDocument();
    expect(screen.getByText("Universitas Pernyataan")).toBeInTheDocument();
    expect(screen.getByText("profile-id")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Unduh dokumen Dokumen Validator A" })).toHaveAttribute("href", "/api/validator-uploads/upload-id/download");
    expect(container.innerHTML).not.toContain("storage/v1");
    expect(screen.getByText("Unggahan dokumen, isi belum diverifikasi.")).toBeInTheDocument();
  });
});