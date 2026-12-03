/** @format */

import { randomUUID } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import pg from "pg";
import { deleteOwnedResearchRows } from "./owned-research-cleanup";

/** Fail closed: never borrow the normal E2E accounts or a deployed database. */
export function localAcademicTestEnvironment() {
  if (process.env.E2E_ACADEMICS_LOCAL !== "1") throw new Error("Academic E2E requires an explicitly disposable local database.");
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const database = process.env.E2E_ACADEMICS_DB_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !database || !key || !anonKey) throw new Error("Local Supabase URL, keys and E2E_ACADEMICS_DB_URL are required.");
  for (const address of [url, database]) {
    if (!["127.0.0.1", "localhost", "[::1]"].includes(new URL(address).hostname)) {
      throw new Error("Academic E2E refuses non-loopback hosts.");
    }
  }
  if (new URL(url).protocol !== "http:" || !["postgres:", "postgresql:"].includes(new URL(database).protocol)) {
    throw new Error("Academic E2E requires local HTTP Supabase and PostgreSQL.");
  }
  return { url, database, key, anonKey };
}

export async function createAcademicFixture() {
  const env = localAcademicTestEnvironment();
  const db = new pg.Client({ connectionString: env.database, ssl: false });
  await db.connect();
  const api = createClient(env.url, env.key, { auth: { persistSession: false, autoRefreshToken: false } });
  const organizationId = randomUUID();
  const foreignOrg = randomUUID();
  const foreignFaculty = randomUUID();
  const foreignProgram = randomUUID();
  const email = `academic-${randomUUID()}@test.invalid`;
  const password = `Academic-${randomUUID()}!`;
  let userId: string | undefined;

  async function dispose() {
    // Only this fixture's UUIDs. Append-only audit records need transaction-local
    // trigger bypass during LOCAL teardown; never disable triggers globally.
    try {
      localAcademicTestEnvironment();
      await db.query("begin");
      await db.query("set local session_replication_role = replica");
      // Neither academic tenant creates custom questionnaires or responses.
      // Refuse all authored forms; only their auto-provisioned system rows belong here.
      await deleteOwnedResearchRows(db, { organizationIds: [organizationId, foreignOrg], actorIds: [] });
      if (userId) {
        await db.query("delete from public.audit_logs where actor_id = $1", [userId]);
        await db.query("delete from public.class_lecturers where lecturer_id = $1", [userId]);
        await db.query("delete from public.classes where created_by = $1", [userId]);
        await db.query("delete from public.role_assignments where profile_id = $1", [userId]);
        await db.query("delete from public.profiles where id = $1", [userId]);
      }
      await db.query("delete from public.courses where organization_id = any($1::uuid[])", [[organizationId, foreignOrg]]);
      await db.query("delete from public.academic_periods where organization_id = any($1::uuid[])", [[organizationId, foreignOrg]]);
      await db.query("delete from public.study_programs where faculty_id in (select id from public.faculties where organization_id = any($1::uuid[]))", [[organizationId, foreignOrg]]);
      await db.query("delete from public.faculties where organization_id = any($1::uuid[])", [[organizationId, foreignOrg]]);
      await db.query("delete from public.organizations where id = any($1::uuid[])", [[organizationId, foreignOrg]]);
      await db.query("commit");
      if (userId) {
        const { error } = await api.auth.admin.deleteUser(userId);
        if (error) throw error;
      }
    } catch (error) {
      await db.query("rollback");
      throw error;
    } finally { await db.end(); }
  }

  try {
    const { rows } = await db.query("select to_regprocedure('public.create_lecturer_faculty(text,text)') as rpc");
    if (!rows[0]?.rpc) throw new Error("Apply migration 0052 to the disposable LOCAL database before academic E2E.");
    await db.query("insert into public.organizations (id, name, code) values ($1::uuid, 'Institusi Uji Akademik', $1::text), ($2::uuid, 'Institusi Asing Uji', $2::text)", [organizationId, foreignOrg]);
    const { data, error } = await api.auth.admin.createUser({ email, password, email_confirm: true });
    if (error || !data.user) throw error ?? new Error("Fixture auth user missing");
    userId = data.user.id;
    await db.query("insert into public.profiles (id, organization_id, full_name, identifier) values ($1::uuid, $2, 'Dosen Uji Mandiri', $1::text)", [userId, organizationId]);
    await db.query("insert into public.role_assignments (profile_id, role_id, organization_id, granted_by) select $1, id, $2, $1 from public.roles where key = 'lecturer'", [userId, organizationId]);
    await db.query("insert into public.faculties (id, organization_id, name, code) values ($1, $2, 'FOREIGN-FACULTY', 'FOREIGN')", [foreignFaculty, foreignOrg]);
    await db.query("insert into public.study_programs (id, faculty_id, name, code, degree_level) values ($1, $2, 'FOREIGN-PROGRAM', 'FOREIGN', 's1')", [foreignProgram, foreignFaculty]);
    await db.query("insert into public.courses (organization_id, study_program_id, name, code, credits, created_by) values ($1, $2, 'FOREIGN-COURSE', 'FOREIGN', 2, $3)", [foreignOrg, foreignProgram, userId]);
    await db.query("insert into public.academic_periods (organization_id, name, code, start_date, end_date) values ($1, 'FOREIGN-PERIOD', 'FOREIGN', '2027-01-01', '2027-06-01')", [foreignOrg]);
    return { email, password, organizationId, userId, db, dispose };
  } catch (error) {
    await dispose();
    throw error;
  }
}