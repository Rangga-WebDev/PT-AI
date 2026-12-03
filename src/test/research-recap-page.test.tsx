/** @format */
import { render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recapFixture } from "./research-recap-fixtures";

const load = vi.fn(async () => recapFixture());
const authorize = vi.fn();
const openTestSet = vi.hoisted(() => vi.fn(() => null));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireAdminAccess: () => authorize() }));
vi.mock("@/server/repositories/research-recap", () => ({ getResearchRecap: () => load() }));
vi.mock("@/features/research/components/respondent-form", () => ({ OpenTestSetForm: openTestSet }));
const { default: ResearchRecapPage } = await import("@/app/(protected)/app/admin/research-recap/page");

beforeEach(() => { vi.clearAllMocks(); authorize.mockReset(); load.mockResolvedValue(recapFixture()); });

describe("existing research recap page", () => {
  it("offers complete separated downloads and explains account provenance/primary grades", async () => {
    render(await ResearchRecapPage());
    expect(authorize).toHaveBeenCalledOnce();
    expect(screen.getByRole("link", { name: "CSV mahasiswa" })).toHaveAttribute("href", "/api/research/recap?type=students");
    expect(screen.getByRole("link", { name: "CSV ahli" })).toHaveAttribute("href", "/api/research/recap?type=experts");
    expect(screen.getByRole("link", { name: "JSON lengkap" })).toHaveAttribute("href", "/api/research/recap?format=json");
    expect(screen.getByText("Universitas Akun")).toBeInTheDocument();
    expect(screen.getByText("Program studi: Program Profil")).toBeInTheDocument();
    expect(screen.getByText("Fakultas: Fakultas Profil")).toBeInTheDocument();
    expect(screen.getByText(/bukan rerata otomatis/)).toBeInTheDocument();
    expect(screen.getByText(/bukan isian asal universitas responden/)).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Nilai primer (0–100)" })).toBeInTheDocument();
    expect(screen.getByText("100,0")).toBeInTheDocument();
  });

  it("describes the empty state as no submitted sheets, not no enrollment", async () => {
    load.mockResolvedValue({ openSet: null, students: [], validators: [] });
    render(await ResearchRecapPage());
    expect(screen.getByText("Belum ada lembar tes mahasiswa yang dikumpulkan.")).toBeInTheDocument();
  });

  it.each([
    { openSet: null, state: "ditutup." },
    { openSet: "A" as const, state: "Perangkat A dibuka." },
    { openSet: "B" as const, state: "Perangkat B dibuka." },
    { openSet: "AB" as const, state: "uji coba terbatas (Perangkat A dan B) dibuka." },
  ])("shares fixed student routes without changing the $openSet test state", async ({ openSet, state }) => {
    load.mockResolvedValue({ ...recapFixture(), openSet });
    render(await ResearchRecapPage());
    expect(within(screen.getByRole("region", { name: "Pelaksanaan tes mahasiswa" })).getByText(/Saat ini:/)).toHaveTextContent(state);
    expect(openTestSet).toHaveBeenCalledWith({ openSet }, undefined);
    const share = within(screen.getByRole("region", { name: "Bagikan tautan mahasiswa" }));
    expect(share.getByRole("textbox", { name: "Tes berpikir kritis · mahasiswa" })).toHaveValue(`${window.location.origin}/app/student/critical-thinking-test`);
    expect(share.getByRole("textbox", { name: "Daftar angket mahasiswa" })).toHaveValue(`${window.location.origin}/app/student/research-forms`);
    expect(share.getAllByRole("button", { name: /^Salin tautan:/ })).toHaveLength(2);
    expect(share.getByText(/Penerima harus masuk dengan akun sendiri/)).toHaveTextContent("Tautan tidak membagikan akun, kredensial, atau jawaban, dan tidak mendaftarkan penerima ke kelas.");
    expect(share.getByText(/Tautan tes tidak membuka pelaksanaan secara otomatis/)).toHaveTextContent("saat ditutup mahasiswa tidak dapat memulai tes");
    expect(share.queryByText(/Mahasiswa Satu|Jawaban lengkap|A-1/)).toBeNull();
    expect(share.queryByRole("link")).toBeNull();
  });

  it("keeps recap authorization ahead of any data loading or sharing UI", async () => {
    authorize.mockRejectedValue(new Error("FORBIDDEN"));
    await expect(ResearchRecapPage()).rejects.toThrow("FORBIDDEN");
    expect(load).not.toHaveBeenCalled();
  });
});