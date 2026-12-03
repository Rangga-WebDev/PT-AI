/** @format */
import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { recapFixture } from "./research-recap-fixtures";

const load = vi.fn(async () => recapFixture());
const authorize = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireAdminAccess: () => authorize() }));
vi.mock("@/server/repositories/research-recap", () => ({ getResearchRecap: () => load() }));
vi.mock("@/features/research/components/respondent-form", () => ({ OpenTestSetForm: () => null }));
const { default: ResearchRecapPage } = await import("@/app/(protected)/app/admin/research-recap/page");

beforeEach(() => { vi.clearAllMocks(); load.mockResolvedValue(recapFixture()); });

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
});