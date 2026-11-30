/** @format */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/errors";

const CLASS = "11111111-1111-4111-8111-111111111111";
const STUDENT = "22222222-2222-4222-8222-222222222222";
const OTHER = "33333333-3333-4333-8333-333333333333";
const results: Record<string, Record<string, unknown>[]> = {};
const filters: { table: string; column: string; value: unknown }[] = [];
const ranges: { table: string; from: number }[] = [];
let roles = ["lecturer"];
let errorTable = "";
const client = {
  from(table: string) {
    let start = 0, end = Number.MAX_SAFE_INTEGER;
    const equals: { column: string; value: unknown }[] = [];
    const chain = {
      select: () => chain,
      is: () => chain,
      eq: (column: string, value: unknown) => { equals.push({ column, value }); filters.push({ table, column, value }); return chain; },
      order: () => chain,
      range: (from: number, to: number) => { start = from; end = to; ranges.push({ table, from }); return chain; },
      then: (resolve: (result: unknown) => unknown) => {
        const data = (results[table] ?? []).filter((row) => equals.every(({ column, value }) => !(column in row) || row[column] === value));
        return resolve({ data: data.slice(start, end + 1), error: errorTable === table ? { message: "test failure" } : null });
      },
    };
    return chain;
  },
};
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => client }));
vi.mock("@/lib/supabase/auth", () => ({
  requireRoleOrThrow: async () => ({ id: STUDENT, organizationId: "org-1", roles }),
  hasRole: (user: { roles: string[] }, ...required: string[]) => required.some((r) => user.roles.includes(r)),
}));
const { getClassGradebook } = await import("@/server/repositories/gradebook");

beforeEach(() => {
  filters.length = 0; ranges.length = 0; roles = ["lecturer"]; errorTable = "";
  for (const key of Object.keys(results)) delete results[key];
  results.classes = [{ id: CLASS }];
  results.class_lecturers = [{ id: "assigned", lecturer_id: STUDENT }];
  results.enrollments = [STUDENT, OTHER].map((id) => ({ student_id: id, profiles: { full_name: id, identifier: id } }));
  results.exams = [{ id: "exam1", title: "Tugas 1", kind: "tugas", status: "archived" }];
  results.exam_questions = [{ id: "pg", exam_id: "exam1", kind: "pilihan_ganda", points: 10 }];
  results.activities = [{ id: "act1", title: "Analisis", sequence: 1, status: "published", learning_stages: { sequence: 2, learning_units: { id: "unit", title: "Unit 1" } } }];
});

describe("rekap lengkap dan konsisten", () => {
  it("tetap menampilkan semua mahasiswa dan tugas termasuk arsip/tanpa skor", async () => {
    const book = await getClassGradebook(CLASS);
    expect(book.rows).toHaveLength(2);
    expect(book.columns).toHaveLength(2);
    expect(book.columns[0]?.archived).toBe(true);
    expect(book.rows[0]?.cells["e:exam1"]?.status).toBe("not_started");
  });
  it("mengambil lebih dari 1000 nilai dengan pagination, dosen mengalahkan agen", async () => {
    results.mastery_results = Array.from({ length: 1001 }, (_, i) => ({ id: `m${i}`, activity_id: "act1", student_id: STUDENT, score: 95, evaluator_kind: "system", decided_at: "2026-11-29" }));
    results.mastery_results.push({ id: "teacher", activity_id: "act1", student_id: STUDENT, score: 70, evaluator_kind: "lecturer", decided_at: "2026-11-28" });
    const book = await getClassGradebook(CLASS);
    expect(ranges).toContainEqual({ table: "mastery_results", from: 1000 });
    expect(book.rows[0]?.cells["a:act1"]).toMatchObject({ score: 70, by: "dosen" });
  });
  it("nilai dosen null terbaru tidak memunculkan angka dosen lama", async () => {
    results.mastery_results = [
      { id: "old", activity_id: "act1", student_id: STUDENT, score: 80, evaluator_kind: "lecturer", decided_at: "2026-11-28" },
      { id: "new", activity_id: "act1", student_id: STUDENT, score: null, evaluator_kind: "lecturer", decided_at: "2026-11-29" },
    ];
    expect((await getClassGradebook(CLASS)).rows[0]?.cells["a:act1"]).toMatchObject({ score: null, status: "pending" });
  });
  it("kegagalan query tidak ditampilkan sebagai kelas kosong", async () => {
    errorTable = "mastery_results";
    await expect(getClassGradebook(CLASS)).rejects.toThrow();
  });
});

describe("pembatasan akses nilai", () => {
  it("mahasiswa hanya memuat baris miliknya dari setiap sumber", async () => {
    roles = ["student"];
    const book = await getClassGradebook(CLASS);
    expect(book.rows.map((r) => r.studentId)).toEqual([STUDENT]);
    for (const table of ["enrollments", "exam_attempts", "attempts", "mastery_results"]) {
      expect(filters).toContainEqual({ table, column: "student_id", value: STUDENT });
    }
  });
  it("menolak mahasiswa meminta identitas mahasiswa lain", async () => {
    roles = ["student"];
    await expect(getClassGradebook(CLASS, { studentId: OTHER })).rejects.toBeInstanceOf(AuthorizationError);
  });
  it("menolak dosen yang tidak mengampu kelas", async () => {
    results.class_lecturers = [];
    await expect(getClassGradebook(CLASS)).rejects.toBeInstanceOf(AuthorizationError);
  });
  it("menolak mahasiswa bukan anggota", async () => {
    roles = ["student"]; results.enrollments = [];
    await expect(getClassGradebook(CLASS)).rejects.toBeInstanceOf(AuthorizationError);
  });
  it("admin tidak melompati filter organisasi", async () => {
    roles = ["admin"]; results.classes = [];
    await expect(getClassGradebook(CLASS)).rejects.toBeInstanceOf(AuthorizationError);
    expect(filters).toContainEqual({ table: "classes", column: "courses.organization_id", value: "org-1" });
  });
});