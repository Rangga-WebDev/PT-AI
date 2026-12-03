/** @format */

import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import { expect, test as base, type BrowserContext, type Page, type TestInfo } from "@playwright/test";
import pg from "pg";
import { localWorkflowEnvironment } from "./workflows-environment";

type Role = "admin" | "lecturer" | "student";
export type WorkflowActor = { id: string; email: string; name: string; identifier: string };

export async function createWorkflowFixture() {
  const env = localWorkflowEnvironment();
  const db = new pg.Client({ connectionString: env.database, ssl: false, connectionTimeoutMillis: 10_000 });
  await db.connect();
  const api = createClient(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const organizationId = randomUUID();
  const tag = `E2E-SYNTHETIC-${organizationId.slice(0, 8)}`;
  const organizationName = `${tag} Institusi akun (bukan penelitian nyata)`;
  const actors = {} as Record<Role, WorkflowActor>;
  const actorIds: string[] = [];
  const classId = randomUUID();
  const courseId = randomUUID();
  const facultyId = randomUUID();
  const programId = randomUUID();
  const periodId = randomUUID();
  let createdOrganization = false;

  /** RLS/RPC assertions with the real actor and authenticated database role.
   * Never bypass triggers here. Only local teardown below has that capability.
   */
  async function asActor<T>(role: Role, operation: (client: pg.Client) => Promise<T>): Promise<T> {
    await db.query("begin");
    try {
      await db.query("select set_config('request.jwt.claims', $1, true)", [JSON.stringify({ sub: actors[role].id, role: "authenticated" })]);
      await db.query("set local role authenticated");
      const result = await operation(db);
      await db.query("commit");
      return result;
    } catch (error) {
      await db.query("rollback");
      throw error;
    }
  }

  async function dispose() {
    // Same transaction-local approach as lecturer-academics.ts. No migration,
    // ALTER TRIGGER, TRUNCATE, demo account, or pre-existing enrollment touched.
    localWorkflowEnvironment();
    try {
      if (createdOrganization) {
        // Even a concurrent/manual visitor must never lose their work. Refuse
        // cleanup if anyone outside the fixture entered its otherwise private scope.
        const foreign = await db.query<{ present: boolean }>(`select
          exists(select 1 from public.profiles where organization_id = $1 and not (id = any($3::uuid[])))
          or exists(select 1 from public.enrollments where class_id = $2 and not (student_id = any($3::uuid[])))
          or exists(select 1 from public.class_lecturers where class_id = $2 and not (lecturer_id = any($3::uuid[])))
          or exists(select 1 from public.exams where class_id = $2 and not (created_by = any($3::uuid[])))
          or exists(select 1 from public.exam_attempts a join public.exams e on e.id = a.exam_id where e.class_id = $2 and not (a.student_id = any($3::uuid[])))
          or exists(select 1 from public.learning_resources where class_id = $2 and not (created_by = any($3::uuid[])))
          or exists(select 1 from public.student_research_forms where organization_id = $1 and not (created_by = any($3::uuid[])))
          or exists(select 1 from public.student_research_responses where organization_id = $1 and not (student_id = any($3::uuid[])))
          or exists(select 1 from public.validator_uploads where organization_id = $1 and not (uploader_id = any($3::uuid[]))) as present`, [organizationId, classId, actorIds]);
        if (foreign.rows[0]?.present) throw new Error(`Refusing cleanup of ${tag}: non-fixture data detected. No other person's submissions will be removed.`);
        const uploads = await db.query<{ storage_path: string }>(
          "select storage_path from public.validator_uploads where organization_id = $1 and uploader_id = any($2::uuid[])", [organizationId, actorIds]);
        const materials = await db.query<{ storage_path: string }>(
          "select storage_path from public.learning_resources where class_id = $1 and created_by = any($2::uuid[]) and storage_path is not null", [classId, actorIds]);
        for (const [bucket, paths] of [
          ["validator-uploads", uploads.rows.map((row) => row.storage_path)],
          ["materials", materials.rows.map((row) => row.storage_path)],
        ] as const) {
          if (!paths.length) continue;
          const { error } = await api.storage.from(bucket).remove(paths);
          if (error) throw new Error("Owned workflow Storage cleanup failed; no broad deletion attempted.");
        }
        await db.query("begin");
        try {
          await db.query("set local session_replication_role = replica");
          // FK cascades are disabled with replica, so remove children explicitly.
          await db.query("delete from public.exam_events where attempt_id in (select a.id from public.exam_attempts a join public.exams e on e.id = a.exam_id where e.class_id = $1)", [classId]);
          await db.query("delete from public.exam_attempts where exam_id in (select id from public.exams where class_id = $1)", [classId]);
          await db.query("delete from public.exam_answer_keys where question_id in (select q.id from public.exam_questions q join public.exams e on e.id = q.exam_id where e.class_id = $1)", [classId]);
          await db.query("delete from public.exam_questions where exam_id in (select id from public.exams where class_id = $1)", [classId]);
          await db.query("delete from public.exams where class_id = $1", [classId]);
          await db.query("delete from public.exam_agent_feedback where class_id = $1", [classId]);
          await db.query("delete from public.learning_resources where class_id = $1 and created_by = any($2::uuid[])", [classId, actorIds]);
          await db.query("delete from public.student_research_responses where organization_id = $1 and student_id = any($2::uuid[])", [organizationId, actorIds]);
          await db.query("delete from public.student_research_forms where organization_id = $1 and created_by = any($2::uuid[])", [organizationId, actorIds]);
          await db.query("delete from public.validator_uploads where organization_id = $1 and uploader_id = any($2::uuid[])", [organizationId, actorIds]);
          await db.query("delete from public.enrollments where class_id = $1 and student_id = any($2::uuid[])", [classId, actorIds]);
          await db.query("delete from public.class_lecturers where class_id = $1 and lecturer_id = any($2::uuid[])", [classId, actorIds]);
          await db.query("delete from public.classes where id = $1", [classId]);
          await db.query("delete from public.courses where id = $1 and organization_id = $2", [courseId, organizationId]);
          await db.query("delete from public.academic_periods where id = $1 and organization_id = $2", [periodId, organizationId]);
          await db.query("delete from public.study_programs where id = $1 and faculty_id = $2", [programId, facultyId]);
          await db.query("delete from public.faculties where id = $1 and organization_id = $2", [facultyId, organizationId]);
          await db.query("delete from public.audit_logs where actor_id = any($1::uuid[])", [actorIds]);
          await db.query("delete from public.notifications where recipient_id = any($1::uuid[])", [actorIds]);
          await db.query("delete from public.rate_limit_counters where actor_id = any($1::uuid[])", [actorIds]);
          await db.query("delete from public.role_assignments where profile_id = any($1::uuid[])", [actorIds]);
          await db.query("delete from public.profiles where organization_id = $1 and id = any($2::uuid[])", [organizationId, actorIds]);
          await db.query("delete from public.organizations where id = $1", [organizationId]);
          await db.query("commit");
        } catch { await db.query("rollback"); throw new Error(`Local owned-row cleanup failed for ${tag}; inspect this fixture only.`); }
      }
      for (const id of actorIds) {
        const { error } = await api.auth.admin.deleteUser(id);
        if (error) throw new Error(`Local auth cleanup failed for ${tag}; inspect only its actor IDs.`);
      }
    } finally { await db.end(); }
  }

  try {
    const prerequisites = await db.query<{ ready: boolean }>(`select
      to_regclass('public.student_research_forms') is not null
      and to_regclass('public.validator_uploads') is not null
      and to_regprocedure('public.create_lecturer_faculty(text,text)') is not null
      and to_regclass('public.exam_agent_feedback') is not null
      and (select count(*) = 2 from storage.buckets where id in ('materials', 'validator-uploads') and not public)
      as ready`);
    if (!prerequisites.rows[0]?.ready) throw new Error("Apply migrations through 0053 to LOCAL Supabase first; private materials/validator buckets are required.");
    // Fail before creating any rows if immutable-record teardown is unavailable.
    await db.query("begin");
    try { await db.query("set local session_replication_role = replica"); }
    finally { await db.query("rollback"); }
    await db.query("insert into public.organizations (id, name, code) values ($1, $2, $3)", [organizationId, organizationName, tag]);
    createdOrganization = true;
    // Check HTTP Supabase and SQL target the SAME local database before auth writes.
    const check = await api.from("organizations").select("id").eq("id", organizationId).single();
    if (check.error || check.data?.id !== organizationId) throw new Error("Local Supabase HTTP and PostgreSQL do not resolve to the same database.");
    for (const role of ["admin", "lecturer", "student"] as const) {
      const email = `e2e-workflow-${role}-${organizationId}@test.invalid`;
      const { data, error } = await api.auth.admin.createUser({ email, password: env.password, email_confirm: true });
      if (error || !data.user) throw new Error("Creating local disposable workflow account failed (credentials withheld).");
      actorIds.push(data.user.id);
      const actor = { id: data.user.id, email, name: `${tag} Demo ${role}`, identifier: `${tag}-${role}` };
      actors[role] = actor;
      await db.query("insert into public.profiles (id, organization_id, full_name, identifier) values ($1, $2, $3, $4)", [actor.id, organizationId, actor.name, actor.identifier]);
      const assignment = await db.query("insert into public.role_assignments (profile_id, role_id, organization_id, granted_by) select $1, id, $2, $1 from public.roles where key = $3", [actor.id, organizationId, role]);
      if (assignment.rowCount !== 1) throw new Error("Missing local role seed.");
    }
  } catch (error) {
    await dispose();
    throw error;
  }

  return {
    tag, organizationId, organizationName, actors, db, asActor, dispose,
    async createClass() {
      // INSERT only: own student + own new class. Never discover/borrow seed classes.
      await db.query("insert into public.faculties (id, organization_id, name, code) values ($1, $2, $3, 'E2E')", [facultyId, organizationId, `${tag} Fakultas kelas`]);
      await db.query("insert into public.study_programs (id, faculty_id, name, code, degree_level) values ($1, $2, $3, 'E2E', 's1')", [programId, facultyId, `${tag} Program kelas`]);
      await db.query("insert into public.academic_periods (id, organization_id, name, code, start_date, end_date) values ($1, $2, $3, 'E2E', current_date - 1, current_date + 30)", [periodId, organizationId, `${tag} Periode`]);
      await db.query("insert into public.courses (id, organization_id, study_program_id, code, name, credits, created_by) values ($1, $2, $3, 'E2E', $4, 2, $5)", [courseId, organizationId, programId, `${tag} Mata kuliah`, actors.lecturer.id]);
      await db.query("insert into public.classes (id, course_id, academic_period_id, code, name, status, created_by) values ($1, $2, $3, 'E2E', $4, 'published', $5)", [classId, courseId, periodId, `${tag} Kelas`, actors.lecturer.id]);
      await db.query("insert into public.class_lecturers (class_id, lecturer_id, role_in_class, assigned_by) values ($1, $2, 'coordinator', $2)", [classId, actors.lecturer.id]);
      await db.query("insert into public.enrollments (class_id, student_id, enrolled_by, status) values ($1, $2, $3, 'active')", [classId, actors.student.id, actors.admin.id]);
      return classId;
    },
    async seedExportBoundary() {
      // Bulk fixture ONLY, after the main questionnaire is submitted through UI.
      // 1001 additional final responses + one private draft prove exports exceed
      // UI (50) / PostgREST (1000) caps without leaking drafts. Original RPCs only.
      const ids = await asActor("admin", async (client) => {
        const rows = await client.query<{ id: string }>(`select f.id from generate_series(1, 1002) n
          cross join lateral public.student_research_manage_form(null, 0, $1 || ' EXPORT BOUNDARY ' || n,
            'E2E synthetic export pagination, not real research.',
            '[{"id":"q1","type":"text","required":true,"text":"E2E boundary answer"}]'::jsonb, 'draft') f`, [tag]);
        for (const { id } of rows.rows) {
          await client.query(`select public.student_research_manage_form(id, version, title, instructions, questions, 'published')
            from public.student_research_forms where id = $1`, [id]);
        }
        return rows.rows.map((row) => row.id);
      });
      await asActor("student", async (client) => {
        await client.query(`select public.student_research_save_response(id, 0,
          jsonb_build_object('q1', 'E2E boundary ' || id),
          '{"university":"E2E Boundary University","faculty":"E2E Faculty","program":"E2E Program"}'::jsonb,
            ordinal <= 1001, ordinal <= 1001) from unnest($1::uuid[]) with ordinality as boundary(id, ordinal)`, [ids]);
      });
          return ids.length - 1;
    },
  };
}

export type WorkflowData = Awaited<ReturnType<typeof createWorkflowFixture>>;
type Workflow = WorkflowData & { open: (role: Role) => Promise<Page> };

export const test = base.extend<{ workflow: Workflow }>({
  workflow: [async ({ browser, baseURL }, runWithFixture) => {
    const env = localWorkflowEnvironment();
    const fixture = await createWorkflowFixture();
    const contexts: BrowserContext[] = [];
    const blockedOrigins = new Set<string>();
    try {
      await runWithFixture({ ...fixture, async open(role) {
        const context = await browser.newContext({ baseURL: baseURL ?? env.baseURL, storageState: { cookies: [], origins: [] }, serviceWorkers: "block", viewport: { width: 1440, height: 1000 }, timezoneId: "UTC" });
        contexts.push(context);
        context.setDefaultNavigationTimeout(60_000);
        context.setDefaultTimeout(30_000);
        await context.route("**/*", async (route) => {
          const url = new URL(route.request().url());
          if (["http:", "https:"].includes(url.protocol) && ![env.baseURL, env.url].includes(url.origin)) {
            blockedOrigins.add(url.origin);
            await route.abort("blockedbyclient");
          } else await route.continue();
        });
        const page = await context.newPage();
        // No auth state files, HAR, video or trace containing login credentials.
        try {
          await page.goto("/login");
          await page.getByLabel("Surel institusi").fill(fixture.actors[role].email);
          await page.getByLabel("Kata sandi", { exact: true }).fill(env.password);
          await page.getByRole("button", { name: "Masuk", exact: true }).click();
          await expect(page).toHaveURL(new RegExp(`/app/${role}/dashboard$`));
        } catch {
          await page.close().catch(() => undefined);
          throw new Error(`Disposable ${role} browser login failed; credentials withheld.`);
        }
        return page;
      } });
      expect([...blockedOrigins], "No browser requests may escape the local app/Supabase").toEqual([]);
    } finally {
      try { for (const context of contexts) await context.close(); }
      finally { await fixture.dispose(); }
    }
  }, { timeout: 180_000 }],
});

export { expect };

export async function checkpoint(page: Page, info: TestInfo, name: string) {
  const path = info.outputPath(`${name}.png`);
  // Capture the visible viewport: paginated lists can be tens of thousands of
  // pixels high; full-page rasterization exhausts the small demo container.
  await page.screenshot({ path, fullPage: false, animations: "disabled" });
  await info.attach(name, { path, contentType: "image/png" });
}

export async function downloadBytes(page: Page, name: string, info: TestInfo, filename: string): Promise<Buffer> {
  const waiting = page.waitForEvent("download");
  await page.getByRole("link", { name, exact: true }).click();
  const download = await waiting;
  expect(await download.failure()).toBeNull();
  const path = info.outputPath(filename);
  await download.saveAs(path);
  return readFile(path);
}