/** @format */
// @vitest-environment node

import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthorizationError } from "@/lib/errors";

const { authorize, client } = vi.hoisted(() => ({ authorize: vi.fn(), client: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", () => ({ requireRoleOrThrow: authorize }));
vi.mock("@/lib/supabase/server", () => ({ createClient: client }));

import { getClassDetail, listClassesForAdmin, listClassesForLecturer, listClassesForStudent } from "@/server/repositories/classes";

const ACTOR = "lecturer-id";
const ORG = "session-organization";
const record = {
  id: "class-id", code: "A", name: "Class A", capacity: 30, status: "published",
  courses: { code: "COURSE", name: "Course name", organization_id: ORG },
  academic_periods: { name: "Period name", organization_id: ORG },
  class_lecturers: [{ profiles: { full_name: "Lecturer name" } }],
  enrollments: [{ id: "enrollment-1" }, { id: "enrollment-2" }],
};
const summary = {
  id: "class-id", code: "A", name: "Class A", status: "published",
  courseName: "Course name", academicPeriod: "Period name",
  lecturerNames: ["Lecturer name"], studentCount: 2,
};

function mockQueries() {
  const selects: { table: string; fields: string; options: unknown }[] = [];
  const filters: [string, string, unknown][] = [];
  const ranges: [number, number][] = [];
  const range = vi.fn<(from: number, to: number) => Promise<{ data: { classes: typeof record | null }[]; error: null; count: number }>>()
    .mockResolvedValue({ data: [{ classes: record }], error: null, count: 1 });
  client.mockResolvedValue({ from(table: string) {
    const result = { data: table === "enrollments" ? [{ classes: record }] : [record], error: null };
    const query = {
      select: (fields: string, options?: unknown) => { selects.push({ table, fields, options }); return query; },
      eq: (field: string, value: unknown) => { filters.push([table, field, value]); return query; },
      is: (field: string, value: unknown) => { filters.push([table, field, value]); return query; },
      order: () => query,
      range: (from: number, to: number) => { ranges.push([from, to]); return range(from, to); },
      maybeSingle: async () => ({ data: record, error: null }),
      then: Promise.resolve(result).then.bind(Promise.resolve(result)),
    };
    return query;
  } });
  return { selects, filters, ranges, range };
}

beforeEach(() => {
  vi.resetAllMocks();
  authorize.mockResolvedValue({ id: ACTOR, organizationId: ORG });
});

describe("class summary query contract", () => {
  it.each([
    { name: "admin", list: listClassesForAdmin },
    { name: "lecturer", list: () => listClassesForLecturer(ACTOR) },
    { name: "student", list: () => listClassesForStudent(ACTOR) },
    { name: "detail", list: () => getClassDetail(record.id) },
  ])("$name selects each required parent exactly once as an inner embed", async ({ list }) => {
    const { selects } = mockQueries();
    await list();
    expect(selects).toHaveLength(1);
    const fields = selects[0]!.fields.replace(/\s/g, "");
    expect(fields.match(/\bcourses(?:!inner)?\(/g)).toEqual(["courses!inner("]);
    expect(fields.match(/\bacademic_periods(?:!inner)?\(/g)).toEqual(["academic_periods!inner("]);
    expect(fields).toContain("courses!inner(code,name,organization_id)");
    expect(fields).toContain("academic_periods!inner(name,organization_id)");
    expect(fields).not.toMatch(/scoped_course|scoped_period/);
  });

  it("keeps lecturer identity, both tenant filters, soft-delete and complete pagination", async () => {
    const { selects, filters, ranges, range } = mockQueries();
    range.mockResolvedValueOnce({ data: [{ classes: record }], error: null, count: 2 })
      .mockResolvedValueOnce({ data: [{ classes: { ...record, id: "second-class" } }], error: null, count: 2 });
    expect(await listClassesForLecturer(ACTOR)).toEqual([summary, { ...summary, id: "second-class" }]);
    expect(authorize).toHaveBeenCalledWith("lecturer");
    for (const query of selects) {
      expect(query.fields).toMatch(/^classes!inner\(/);
      expect(query.options).toEqual({ count: "exact" });
    }
    expect(filters).toEqual(expect.arrayContaining([
      ["class_lecturers", "lecturer_id", ACTOR],
      ["class_lecturers", "classes.courses.organization_id", ORG],
      ["class_lecturers", "classes.academic_periods.organization_id", ORG],
      ["class_lecturers", "classes.deleted_at", null],
    ]));
    expect(ranges).toEqual([[0, 199], [1, 200]]);
  });

  it("binds admin class summaries to the authenticated institution, not broad class RLS", async () => {
    const { filters } = mockQueries();
    expect(await listClassesForAdmin()).toEqual([summary]);
    expect(authorize).toHaveBeenCalledWith("admin");
    expect(filters).toEqual(expect.arrayContaining([
      ["classes", "courses.organization_id", ORG],
      ["classes", "academic_periods.organization_id", ORG],
      ["classes", "deleted_at", null],
    ]));
  });

  it("rejects a caller-supplied different lecturer before querying", async () => {
    await expect(listClassesForLecturer("another-lecturer")).rejects.toBeInstanceOf(AuthorizationError);
    expect(client).not.toHaveBeenCalled();
  });

  it("does not run an admin query when role authorization fails", async () => {
    authorize.mockRejectedValue(new AuthorizationError());
    await expect(listClassesForAdmin()).rejects.toBeInstanceOf(AuthorizationError);
    expect(client).not.toHaveBeenCalled();
  });
});