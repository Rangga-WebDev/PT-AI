/** @format */

import type pg from "pg";
import { PROPOSAL_TEMPLATE_KEYS } from "../../src/lib/research/proposal-questionnaires";

const BUILTIN_KEYS = new Set<string>(["student-platform-feedback-v1", ...PROPOSAL_TEMPLATE_KEYS]);
type Scope = { organizationIds: string[]; actorIds: string[] };
type FormOwner = { id: string; organization_id: string; created_by: string | null; system_key: string | null };
type ResponseOwner = { id: string; organization_id: string; student_id: string };

/** NULL authorship is NOT ownership. Only this known system form is exempt.
 * Pure policy shared by both local fixtures and tested without a database.
 */
export function ownedResearchRowIds(scope: Scope, forms: FormOwner[], responses: ResponseOwner[]) {
  if (!scope.organizationIds.length) throw new Error("Research cleanup requires an explicit owned organization scope.");
  const organizations = new Set(scope.organizationIds);
  const actors = new Set(scope.actorIds);
  for (const form of forms) {
    const ownCustom = form.system_key === null && form.created_by !== null && actors.has(form.created_by);
    const ownBuiltin = form.system_key !== null && BUILTIN_KEYS.has(form.system_key) && form.created_by === null;
    if (!organizations.has(form.organization_id) || (!ownCustom && !ownBuiltin)) {
      throw new Error("Refusing research cleanup: non-fixture or unknown system form detected.");
    }
  }
  for (const response of responses) {
    if (!organizations.has(response.organization_id) || !actors.has(response.student_id)) {
      throw new Error("Refusing research cleanup: non-fixture response detected.");
    }
  }
  return { formIds: forms.map((form) => form.id), responseIds: responses.map((response) => response.id) };
}

export async function inspectOwnedResearchRows(db: pg.Client, scope: Scope) {
  // JSON projection also permits cleanup of older local schemas (0051–0053),
  // where custom forms exist but the system_key column has not been added yet.
  const forms = await db.query<FormOwner>(`select f.id, f.organization_id, f.created_by,
    to_jsonb(f)->>'system_key' as system_key from public.student_research_forms f
    where f.organization_id = any($1::uuid[]) for update of f`, [scope.organizationIds]);
  const responses = await db.query<ResponseOwner>(`select r.id, r.organization_id, r.student_id
    from public.student_research_responses r
    where r.organization_id = any($1::uuid[]) or r.form_id in (
      select id from public.student_research_forms where organization_id = any($1::uuid[])
    ) for update of r`, [scope.organizationIds]);
  return ownedResearchRowIds(scope, forms.rows, responses.rows);
}

/** Caller must already have verified loopback-only configuration and opened its
 * transaction-local replica teardown. Never use this for real/shared tenants.
 */
export async function deleteOwnedResearchRows(db: pg.Client, scope: Scope) {
  const mode = await db.query<{ mode: string }>("select current_setting('session_replication_role') as mode");
  if (mode.rows[0]?.mode !== "replica") throw new Error("Research cleanup requires the fixture's replica transaction.");
  // Recheck inside the transaction, before any deletes. Locks keep these rows
  // stable, and both UUID and organization predicates constrain every deletion.
  const { formIds, responseIds } = await inspectOwnedResearchRows(db, scope);
  await db.query(`delete from public.student_research_responses
    where organization_id = any($1::uuid[]) and id = any($2::uuid[]) and student_id = any($3::uuid[])`,
  [scope.organizationIds, responseIds, scope.actorIds]);
  await db.query(`delete from public.student_research_forms
    where organization_id = any($1::uuid[]) and id = any($2::uuid[])`, [scope.organizationIds, formIds]);
}