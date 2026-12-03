/** @format */
// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationError, AuthorizationError } from "@/lib/errors";

const { authorize, rpc, client, revalidate } = vi.hoisted(() => ({
  authorize: vi.fn(),
  rpc: vi.fn<(name: string, args: Record<string, unknown>) => Promise<{ data: string | null; error: { code: string; message: string } | null }>>(),
  client: vi.fn(), revalidate: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: revalidate }));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: authorize }));
vi.mock("@/lib/supabase/server", () => ({ createClient: client }));

import { createLecturerAcademicPeriodAction, createLecturerCourseAction, createLecturerFacultyAction, createLecturerStudyProgramAction } from "@/actions/academics/lecturer";
import { collectAcademicPages, listLecturerAcademics } from "@/server/repositories/lecturer-academics";
import { listClassesForLecturer } from "@/server/repositories/classes";

const ID = "52000000-0000-4000-8000-000000000001";
const FOREIGN = "52000000-0000-4000-8000-000000000101";
const cases = [
  { action: createLecturerFacultyAction, rpcName: "create_lecturer_faculty", input: { name: " Fakultas Baru ", code: " FB " }, invalid: { name: "", code: "!" } },
  { action: createLecturerStudyProgramAction, rpcName: "create_lecturer_study_program", input: { name: "Prodi Baru", code: "PB", facultyId: ID, degreeLevel: "s1" }, invalid: { facultyId: "bad", degreeLevel: "admin" } },
  { action: createLecturerCourseAction, rpcName: "create_lecturer_course", input: { name: "Kuliah Baru", code: "KB", studyProgramId: ID, credits: "2" }, invalid: { studyProgramId: "bad", credits: "9" } },
  { action: createLecturerAcademicPeriodAction, rpcName: "create_lecturer_academic_period", input: { name: "Periode Baru", code: "2027-1", startDate: "2027-01-01", endDate: "2027-06-01" }, invalid: { startDate: "2027-06-01", endDate: "2027-01-01" } },
];
function form(input: object) {
  const data = new FormData();
  for (const [k, v] of Object.entries(input)) data.set(k, String(v));
  return data;
}
beforeEach(() => {
  vi.resetAllMocks();
  authorize.mockResolvedValue({ id: ID, organizationId: ID });
  rpc.mockResolvedValue({ data: ID, error: null });
  client.mockResolvedValue({ rpc });
});

describe.each(cases)("$rpcName", ({ action, rpcName, input, invalid }) => {
  it.each([new AuthenticationError(), new AuthorizationError()])("requires an active authenticated lecturer", async (error) => {
    authorize.mockRejectedValue(error);
    expect((await action({}, form(input))).error).toBeTruthy();
    expect(authorize).toHaveBeenCalledWith("lecturer");
    expect(client).not.toHaveBeenCalled();
  });
  it("validates before invoking the database", async () => {
    expect((await action({}, form({ ...input, ...invalid }))).fieldErrors).toBeTruthy();
    expect(rpc).not.toHaveBeenCalled();
  });
  it("uses one authenticated RPC; cannot forward a forged tenant, creator or role", async () => {
    const result = await action({}, form({ ...input, organizationId: FOREIGN, created_by: FOREIGN, lecturerId: FOREIGN, role: "admin", status: "published", classId: FOREIGN }));
    expect(result.ok).toBe(true);
    expect(rpc).toHaveBeenCalledTimes(1);
    expect(rpc.mock.calls[0]?.[0]).toBe(rpcName);
    expect(JSON.stringify(rpc.mock.calls[0]?.[1])).not.toContain(FOREIGN);
    expect(JSON.stringify(rpc.mock.calls[0]?.[1])).not.toMatch(/admin|published|created_by|organization/);
    expect(revalidate).toHaveBeenCalledWith("/app/lecturer/academics");
  });
  it("reports duplicate codes in Indonesian without leaking SQL", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "23505", message: "uq_private_detail" } });
    expect((await action({}, form(input))).error).toMatch(/Kode tersebut sudah dipakai/);
    expect(revalidate).not.toHaveBeenCalled();
  });
  it("honors the database rejection of foreign parents", async () => {
    rpc.mockResolvedValue({ data: null, error: { code: "P0002", message: "program_not_found" } });
    const result = await action({}, form(input));
    expect(result.error).toMatch(/tidak tersedia di institusi Anda/);
    expect(result.ok).not.toBe(true);
  });
});

describe("complete institution-scoped selectors", () => {
  it("collects all pages even if the server row cap is smaller than the requested range", async () => {
    const values = Array.from({ length: 1005 }, (_, id) => ({ id }));
    const fetch = vi.fn(async (from: number) => ({ data: values.slice(from, from + 73), count: values.length, error: null }));
    expect(await collectAcademicPages(fetch)).toEqual(values);
    expect(fetch).toHaveBeenCalledTimes(14);
  });
  it("fails rather than quietly truncating a partial list", async () => {
    await expect(collectAcademicPages(async () => ({ data: [], count: 1, error: null }))).rejects.toThrow(/tidak lengkap/);
  });
  it("filters each query to the session institution and classes to the actor", async () => {
    const filters: [string, string, unknown][] = [];
    client.mockResolvedValue({ from(table: string) {
      const query = {
        select: () => query, order: () => query, is: () => query,
        eq: (key: string, value: unknown) => { filters.push([table, key, value]); return query; },
        single: async () => ({ data: { id: ID, name: "Institution", code: "INST" }, error: null }),
        range: async () => ({ data: [], error: null, count: 0 }),
      };
      return query;
    } });
    await listLecturerAcademics();
    await listClassesForLecturer(ID);
    expect(filters).toEqual(expect.arrayContaining([
      ["organizations", "id", ID], ["faculties", "organization_id", ID],
      ["study_programs", "faculties.organization_id", ID], ["courses", "organization_id", ID],
      ["courses", "study_programs.faculties.organization_id", ID], ["academic_periods", "organization_id", ID],
      ["classes", "courses.organization_id", ID], ["classes", "academic_periods.organization_id", ID],
      ["classes", "class_lecturers.lecturer_id", ID],
      ["class_lecturers", "classes.courses.organization_id", ID],
      ["class_lecturers", "classes.academic_periods.organization_id", ID],
    ]));
  });
  it("rejects requests for another lecturer's class list", async () => {
    await expect(listClassesForLecturer(FOREIGN)).rejects.toBeInstanceOf(AuthorizationError);
    expect(client).not.toHaveBeenCalled();
  });
});