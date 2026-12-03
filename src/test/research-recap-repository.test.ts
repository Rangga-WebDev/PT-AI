/** @format */
// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/errors";
import { ITEMS } from "@/lib/research/critical-thinking-test";
import { makeMarks } from "./research-recap-fixtures";

type Row = Record<string, unknown>;
const authorize = vi.fn();
let tables: Record<string, Row[]>;
let failAt: { table: string; from: number } | null;
const queries: Query[] = [];

// Query double applies real filtering BEFORE ranges, including SQL IS NOT NULL.
class Query {
  selection = "";
  filters: [string, unknown][] = [];
  notNull: string[] = [];
  orders: string[] = [];
  bounds: [number, number] | null = null;
  constructor(readonly table: string) {}
  select(value: string) { this.selection = value; return this; }
  eq(key: string, value: unknown) { this.filters.push([key, value]); return this; }
  not(key: string, operator: string, value: unknown) {
    expect([operator, value]).toEqual(["is", null]);
    this.notNull.push(key); return this;
  }
  order(key: string) { this.orders.push(key); return this; }
  private rows() {
    return (tables[this.table] ?? []).filter((row) =>
      this.filters.every(([key, value]) => row[key] === value)
      && this.notNull.every((key) => row[key] !== null && row[key] !== undefined))
      .sort((a, b) => {
        for (const key of this.orders) {
          const result = String(a[key]).localeCompare(String(b[key]));
          if (result) return result;
        }
        return 0;
      });
  }
  async range(from: number, to: number) {
    this.bounds = [from, to]; queries.push(this);
    if (failAt?.table === this.table && failAt.from === from) return { data: null, error: { message: "unavailable", code: "08006" } };
    return { data: this.rows().slice(from, Math.min(to + 1, from + 1000)), error: null };
  }
  async maybeSingle() {
    queries.push(this);
    if (failAt?.table === this.table) return { data: null, error: { message: "unavailable", code: "08006" } };
    return { data: this.rows()[0] ?? null, error: null };
  }
}
const from = vi.fn((table: string) => new Query(table));
const createClient = vi.fn(async () => ({ from }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: (...args: unknown[]) => authorize(...args) }));
vi.mock("@/lib/supabase/server", () => ({ createClient: () => createClient() }));
const { getResearchRecap } = await import("@/server/repositories/research-recap");

function respondent(index: number, overrides: Row = {}): Row {
  return {
    id: `response-${String(index).padStart(5, "0")}`, organization_id: "org-1", student_id: `student-${index}`,
    sheet_code: `A-${String(index).padStart(5, "0")}`, test_set: "A", study_group: "uji coba",
    submitted_at: "2026-12-01T10:00:00Z", answers: { "1": `Jawaban ${index}` },
    profiles: {
      full_name: `Mahasiswa ${index}`, identifier: `NIM-${index}`, organization_id: "org-1",
      organizations: { id: "org-1", name: "Universitas Akun" },
      study_programs: { name: "Program Profil", faculties: { name: "Fakultas Profil", organization_id: "org-1" } },
    },
    classes: { name: "Kelas", code: "K", courses: { study_programs: { name: "Bukan Program Mahasiswa" } } },
    ...overrides,
  };
}

function score(index: number, raterNo = 1, overrides: Row = {}): Row {
  return {
    id: `score-${String(index).padStart(5, "0")}-${raterNo}`, organization_id: "org-1",
    test_set: "A", sheet_code: respondent(index).sheet_code, rater_no: raterNo, rater_name: `Penilai ${raterNo}`,
    marks: makeMarks(raterNo === 1 ? 4 : 2), note: "Catatan asli", created_by: `rater-${raterNo}`,
    profiles: { full_name: "Dosen", identifier: "NIDN" }, ...overrides,
  };
}

function validation(index: number, overrides: Row = {}): Row {
  return {
    id: `validation-${String(index).padStart(5, "0")}`, organization_id: "org-1", sheet: "A",
    validator_name: `Ahli ${index}`, expertise: "Dosen", institution: "Institusi", validated_on: "2026-12-01",
    scores: { A1: 2, A18: 4 }, suggestions: "Saran", conclusion: "minor_revision", created_by: "admin-1",
    profiles: { full_name: "Admin", identifier: "ADM" }, ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks(); queries.length = 0; failAt = null;
  authorize.mockResolvedValue({ id: "admin-1", organizationId: "org-1", mustChangePassword: false });
  tables = {
    ct_test_status: [{ organization_id: "other-org", open_set: "B" }, { organization_id: "org-1", open_set: "A" }],
    ct_respondents: [respondent(1)], ct_test_scores: [score(1), score(1, 2)], expert_validations: [validation(1)],
  };
});

describe("research recap repository", () => {
  it("loads 1001+ submitted responses, both ratings, and expert sheets without a 1000-row cap", async () => {
    tables.ct_respondents = Array.from({ length: 1001 }, (_, index) => respondent(index));
    tables.ct_test_scores = Array.from({ length: 1001 }, (_, index) => [score(index), score(index, 2)]).flat();
    tables.expert_validations = Array.from({ length: 1001 }, (_, index) => validation(index));
    tables.ct_respondents.push(respondent(2000, { submitted_at: null }), respondent(2001, { organization_id: "other-org" }));
    tables.ct_test_scores.push(score(1000, 1, { organization_id: "other-org", marks: makeMarks(0, true) }));
    tables.expert_validations.push(validation(2001, { organization_id: "other-org" }));
    const recap = await getResearchRecap();
    expect(recap.students).toHaveLength(1001);
    expect(new Set(recap.students.map((s) => s.id)).size).toBe(1001);
    expect(recap.validators).toHaveLength(1001);
    expect(recap.students[1000]).toMatchObject({ finalGrade: 100, rater1: { score: 48 }, rater2: { score: 24 } });
    expect(recap.validators[1000]?.scores).toEqual({ A1: 2, A18: 4 });
    expect(recap.openSet).toBe("A");
    for (const query of queries) {
      expect(query.filters).toContainEqual(["organization_id", "org-1"]);
      if (query.bounds) expect(query.orders.at(-1)).toBe("id");
      if (query.table === "ct_respondents") expect(query.notNull).toEqual(["submitted_at"]);
    }
    expect(queries.filter((q) => q.table === "ct_respondents").map((q) => q.bounds)).toEqual([[0, 499], [500, 999], [1000, 1499]]);
    expect(queries.filter((q) => q.table === "ct_test_scores")).toHaveLength(5);
  });

  it("includes genuine submitted blank sheets but excludes answered/scored drafts and score-only records", async () => {
    tables.ct_respondents = [respondent(1, { answers: {} }), respondent(2, { submitted_at: null })];
    tables.ct_test_scores = [score(2), score(999)];
    const { students } = await getResearchRecap();
    expect(students).toHaveLength(1);
    expect(students[0]?.studentId).toBe("student-1");
    expect(students[0]?.answers).toEqual(Object.fromEntries(ITEMS.map((i) => [String(i.no), ""])));
    expect(students[0]?.finalGrade).toBeNull();
  });

  it.each([
    { primary: true, secondary: true, blank: false, expected: 100 },
    { primary: true, secondary: false, blank: false, expected: 100 },
    { primary: false, secondary: true, blank: false, expected: null },
    { primary: false, secondary: false, blank: false, expected: null },
    { primary: true, secondary: true, blank: true, expected: 0 },
  ])("uses only primary rater: %o", async ({ primary, secondary, blank, expected }) => {
    tables.ct_test_scores = [...(primary ? [score(1, 1, { marks: makeMarks(blank ? 0 : 4, blank) })] : []), ...(secondary ? [score(1, 2)] : [])];
    expect((await getResearchRecap()).students[0]?.finalGrade).toBe(expected);
  });

  it("preserves item marks and K rules, and matches ratings by set as well as code", async () => {
    const marks = makeMarks(); marks["5"]!.blank = true;
    tables.ct_test_scores = [score(1, 1, { marks }), score(1, 1, { test_set: "B", marks: makeMarks(0, true) })];
    const student = (await getResearchRecap()).students[0]!;
    expect(student.rater1).toMatchObject({ marks, itemScores: { 5: 0, 6: 0 }, kCodes: [6], score: 40, note: "Catatan asli" });
    expect(student.finalGrade).toBeCloseTo(40 / 48 * 100);
  });

  it("uses account university and actual profile academics, never course inference", async () => {
    tables.ct_respondents!.push(respondent(2, {
      profiles: { full_name: "Tanpa prodi", identifier: "2", organization_id: "org-1", organizations: { id: "org-1", name: "Universitas Akun" }, study_programs: null },
    }));
    const { students } = await getResearchRecap();
    expect(students[0]).toMatchObject({ accountUniversity: "Universitas Akun", universitySource: "account", studyProgram: "Program Profil", faculty: "Fakultas Profil", academicSource: "profile" });
    expect(students[1]).toMatchObject({ studyProgram: null, faculty: null });
    const selection = queries.find((q) => q.table === "ct_respondents")!.selection;
    expect(selection).toContain("study_programs(name, faculties(name, organization_id))");
    expect(selection).not.toContain("courses");
  });

  it.each([null, "", "password-reset"])("rejects absent tenant/reset before creating a data client (%s)", async (value) => {
    authorize.mockResolvedValue({ id: "admin-1", organizationId: value === "password-reset" ? "org-1" : value, mustChangePassword: value === "password-reset" });
    await expect(getResearchRecap()).rejects.toBeInstanceOf(AuthorizationError);
    expect(createClient).not.toHaveBeenCalled();
  });

  it("denies non-admins before queries", async () => {
    authorize.mockRejectedValue(new AuthorizationError());
    await expect(getResearchRecap()).rejects.toBeInstanceOf(AuthorizationError);
    expect(authorize).toHaveBeenCalledWith("admin");
    expect(createClient).not.toHaveBeenCalled();
  });

  it.each(["ct_respondents", "ct_test_scores", "expert_validations", "ct_test_status"])("fails closed on %s read errors", async (table) => {
    failAt = { table, from: table === "ct_test_status" ? 0 : 500 };
    tables.ct_respondents = Array.from({ length: 501 }, (_, i) => respondent(i));
    tables.ct_test_scores = Array.from({ length: 501 }, (_, i) => score(i));
    tables.expert_validations = Array.from({ length: 501 }, (_, i) => validation(i));
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try { await expect(getResearchRecap()).rejects.toMatchObject({ code: "DATABASE" }); }
    finally { log.mockRestore(); }
  });
});