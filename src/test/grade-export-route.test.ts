/** @format */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/errors";
const authorize = vi.fn();
const load = vi.fn();
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireLecturerOfClass: (id: string) => authorize(id) }));
vi.mock("@/server/repositories/gradebook", () => ({ getClassGradebook: (...args: unknown[]) => load(...args) }));
vi.mock("@/server/repositories/classes", () => ({ getClassDetail: async () => ({ courseName: "PKN", name: "A" }) }));
const { GET } = await import("@/app/api/lecturer/grades/route");
const CLASS = "11111111-1111-4111-8111-111111111111";
const STUDENT = "22222222-2222-4222-8222-222222222222";
beforeEach(() => { vi.clearAllMocks(); authorize.mockResolvedValue({}); load.mockResolvedValue({ columns: [], rows: [] }); });
describe("CSV nilai", () => {
  it("menolak kelas tidak valid", async () => {
    expect((await GET(new Request("https://example.com/api/lecturer/grades?classId=bad"))).status).toBe(400);
    expect(load).not.toHaveBeenCalled();
  });
  it("menolak sebelum memuat data jika tidak berwenang", async () => {
    authorize.mockRejectedValue(new AuthorizationError());
    expect((await GET(new Request(`https://example.com/api/lecturer/grades?classId=${CLASS}`))).status).toBe(403);
    expect(load).not.toHaveBeenCalled();
  });
  it("rekap mahasiswa memfilter ID dan tidak memberi berkas palsu untuk bukan anggota", async () => {
    const response = await GET(new Request(`https://example.com/api/lecturer/grades?classId=${CLASS}&studentId=${STUDENT}`));
    expect(load).toHaveBeenCalledWith(CLASS, { studentId: STUDENT });
    expect(response.status).toBe(404);
  });
  it("unduhan tidak dicache dan berformat CSV", async () => {
    const response = await GET(new Request(`https://example.com/api/lecturer/grades?classId=${CLASS}`));
    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toContain("no-store");
    expect(response.headers.get("Content-Type")).toContain("text/csv");
    expect(await response.text()).toContain("Poin diperoleh");
  });
});