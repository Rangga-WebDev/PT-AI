/** @format */
// @vitest-environment node

import { createClient as createSupabaseClient, type SupabaseClient } from "@supabase/supabase-js";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { Database } from "@/lib/supabase/types";

const { client } = vi.hoisted(() => ({ client: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: client }));
// Reuse only the disposable data fixture, not Playwright's test registration.
vi.mock("@playwright/test", () => ({ expect: vi.fn(), test: { extend: vi.fn() } }));

import { createWorkflowFixture, type WorkflowData } from "../../e2e/fixtures/workflows";
import { localWorkflowEnvironment } from "../../e2e/fixtures/workflows-environment";
import { getClassDetail, listClassesForAdmin, listClassesForLecturer, listClassesForStudent } from "@/server/repositories/classes";

// Opt-in only. The shared fixture rejects non-loopback HTTP/SQL, verifies both
// target the same database, and removes only its UUID-owned rows/auth users.
describe.skipIf(process.env.E2E_WORKFLOWS_LOCAL !== "1")("class repository: local authenticated REST + RLS", () => {
  let own: WorkflowData | undefined;
  let foreign: WorkflowData | undefined;
  let ownClass: string;
  let foreignClass: string;
  let admin: SupabaseClient<Database>;
  let lecturer: SupabaseClient<Database>;
  let student: SupabaseClient<Database>;

  beforeAll(async () => {
    const env = localWorkflowEnvironment();
    own = await createWorkflowFixture();
    foreign = await createWorkflowFixture();
    ownClass = await own.createClass();
    foreignClass = await foreign.createClass();
    async function signIn(role: "admin" | "lecturer" | "student") {
      const api = createSupabaseClient<Database>(env.url, env.anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data, error } = await api.auth.signInWithPassword({
        email: own!.actors[role].email, password: env.password,
      });
      // Never include auth response bodies, credentials or session tokens in failures.
      if (error || data.user?.id !== own!.actors[role].id) {
        throw new Error("Disposable class test authentication failed (credentials withheld).");
      }
      return api;
    }
    admin = await signIn("admin");
    lecturer = await signIn("lecturer");
    student = await signIn("student");
  }, 60_000);

  afterAll(async () => {
    try { await foreign?.dispose(); }
    finally { await own?.dispose(); }
  }, 60_000);

  it("diagnoses parent visibility with read-only actor SQL and real REST", async () => {
    const fixture = own!;
    await fixture.db.query("begin read only");
    try {
      await fixture.db.query("select set_config('request.jwt.claims', $1, true)", [
        JSON.stringify({ sub: fixture.actors.admin.id, role: "authenticated" }),
      ]);
      await fixture.db.query("set local role authenticated");
      const result = await fixture.db.query(`select
        auth.uid() = $1 as correct_actor,
        public.current_organization_id() = $2 as correct_tenant,
        c.id = $3 as own_class,
        course.id is null as course_hidden,
        period.id is null as period_hidden
        from public.classes c
        left join public.courses course on course.id = c.course_id
        left join public.academic_periods period on period.id = c.academic_period_id
        where c.id = any($4::uuid[]) order by c.id = $3 desc`,
      [fixture.actors.admin.id, fixture.organizationId, ownClass, [ownClass, foreignClass]]);
      console.info("Class RLS evidence (booleans only):", result.rows);
      expect(result.rows[0]).toEqual({ correct_actor: true, correct_tenant: true, own_class: true, course_hidden: false, period_hidden: false });
    } finally {
      // RESET ROLE alone does not clear JWT claims. Transaction-local settings
      // plus rollback ensure teardown never inherits an actor identity.
      await fixture.db.query("rollback");
    }
    const result = await admin.from("classes")
      .select("id, courses(code, name), academic_periods(name)")
      .in("id", [ownClass, foreignClass]).is("deleted_at", null);
    expect(result.error).toBeNull();
    console.info("Class REST evidence (booleans only):", result.data?.map((row) => ({
      own_class: row.id === ownClass, course_hidden: row.courses === null, period_hidden: row.academic_periods === null,
    })));
    expect(result.data?.find((row) => row.id === ownClass)?.courses.name).toBe(`${fixture.tag} Mata kuliah`);
  });

  it("admin lists only complete summaries in the authenticated institution", async () => {
    client.mockResolvedValue(admin);
    const rows = await listClassesForAdmin();
    expect(rows.map((row) => row.id)).toEqual([ownClass]);
    expect(rows[0]).toMatchObject({
      courseName: `${own!.tag} Mata kuliah`, academicPeriod: `${own!.tag} Periode`,
      lecturerNames: [own!.actors.lecturer.name], studentCount: 1,
    });
  });

  it("lecturer lists the assigned class with both parent names and membership", async () => {
    client.mockResolvedValue(lecturer);
    const rows = await listClassesForLecturer(own!.actors.lecturer.id);
    expect(rows.map((row) => row.id)).toEqual([ownClass]);
    expect(rows[0]).toMatchObject({
      courseName: `${own!.tag} Mata kuliah`, academicPeriod: `${own!.tag} Periode`,
      lecturerNames: [own!.actors.lecturer.name], studentCount: 1,
    });
  });

  it("student summaries retain visible parent names", async () => {
    client.mockResolvedValue(student);
    const rows = await listClassesForStudent(own!.actors.student.id);
    expect(rows.map((row) => row.id)).toEqual([ownClass]);
    expect(rows[0]).toMatchObject({ courseName: `${own!.tag} Mata kuliah`, academicPeriod: `${own!.tag} Periode` });
  });

  it("class detail cannot expose a foreign row whose parents are hidden", async () => {
    client.mockResolvedValue(admin);
    expect(await getClassDetail(ownClass)).toMatchObject({ id: ownClass, courseName: `${own!.tag} Mata kuliah` });
    expect(await getClassDetail(foreignClass)).toBeNull();
  });

  it.each(["course_id", "academic_period_id"] as const)("excludes a class when only its %s parent belongs to another tenant", async (parent) => {
    // Both classes/parents are disposable fixture records. No authenticated
    // writes or RLS bypass are used by the repository under test.
    const db = own!.db;
    const { rows } = await db.query<{ original: string; replacement: string }>(
      `select c.${parent} as original, f.${parent} as replacement
       from public.classes c cross join public.classes f where c.id = $1 and f.id = $2`,
      [ownClass, foreignClass],
    );
    const parents = rows[0];
    if (!parents) throw new Error("Disposable class parents missing.");
    try {
      await db.query(`update public.classes set ${parent} = $1 where id = $2`, [parents.replacement, ownClass]);
      client.mockResolvedValue(admin);
      expect(await listClassesForAdmin()).toEqual([]);
      expect(await getClassDetail(ownClass)).toBeNull();
      client.mockResolvedValue(lecturer);
      expect(await listClassesForLecturer(own!.actors.lecturer.id)).toEqual([]);
      client.mockResolvedValue(student);
      expect(await listClassesForStudent(own!.actors.student.id)).toEqual([]);
    } finally {
      await db.query(`update public.classes set ${parent} = $1 where id = $2`, [parents.original, ownClass]);
    }
  });
});