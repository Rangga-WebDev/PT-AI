/** @format */
import "server-only";
import { z } from "zod";
import { AuthorizationError } from "@/lib/errors";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import { questionnaireAudienceSchema, questionnaireSourceSchema } from "@/lib/research/questionnaire-source";
import {
  researchAffiliationSchema, researchAnswersSchema, researchIdentitySchema,
  researchQuestionsSchema, researchSnapshotSchema,
} from "@/lib/research/student-forms";

type FormRow = Database["public"]["Tables"]["student_research_forms"]["Row"];
type ResponseRow = Database["public"]["Tables"]["student_research_responses"]["Row"];
export function decodeResearchForm(row: FormRow) {
  return {
    ...row, status: z.enum(["draft", "published", "closed"]).parse(row.status), questions: researchQuestionsSchema.parse(row.questions),
    audience: questionnaireAudienceSchema.parse(row.audience),
    source_metadata: row.source_metadata == null ? null : questionnaireSourceSchema.parse(row.source_metadata),
  };
}
export function decodeResearchResponse(row: ResponseRow) {
  return {
    ...row, status: z.enum(["draft", "submitted"]).parse(row.status),
    answers: researchAnswersSchema.parse(row.answers), affiliation: researchAffiliationSchema.parse(row.affiliation),
    form_snapshot: researchSnapshotSchema.parse(row.form_snapshot),
    identity_snapshot: row.identity_snapshot === null ? null : researchIdentitySchema.parse(row.identity_snapshot),
  };
}
export type StudentResearchForm = ReturnType<typeof decodeResearchForm>;
export type StudentResearchResponse = ReturnType<typeof decodeResearchResponse>;

export async function researchContext(role: "student" | "lecturer" | "admin") {
  const user = await requireRoleOrThrow(role);
  if (user.mustChangePassword) throw new AuthorizationError("Ganti kata sandi sementara sebelum mengakses formulir penelitian.");
  const client = await createClient();
  const { data: allowed, error } = await client.rpc("student_research_has_role", { p_org: user.organizationId, p_role: role });
  if (error) throw error;
  if (!allowed) throw new AuthorizationError();
  return { user, client, role };
}
export type ResearchContext = Awaited<ReturnType<typeof researchContext>>;

/** UUID keyset paging: never silently stop at PostgREST's default row limit. */
export async function collectResearchPages<T extends { id: string }>(fetchPage: (after: string | null) => Promise<T[]>): Promise<T[]> {
  const result: T[] = [];
  let after: string | null = null;
  for (;;) {
    const page = await fetchPage(after);
    if (!page.length) return result;
    for (const row of page) {
      if (after !== null && row.id <= after) throw new Error("Urutan paginasi formulir tidak valid.");
      result.push(row);
      after = row.id;
    }
  }
}
export async function listResearchForms(context: ResearchContext) {
  const forms = await collectResearchPages(async (after) => {
    let query = context.client.from("student_research_forms").select("*").eq("organization_id", context.user.organizationId).order("id").limit(200);
    if (context.role !== "admin") query = query.eq("audience", context.role).in("status", ["published", "closed"]);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(decodeResearchForm);
  });
  if (context.role === "admin" || !forms.some((form) => form.status === "closed")) return forms;
  const ownForms = new Set((await listOwnResearchResponses(context)).map((response) => response.form_id));
  // Retired instruments remain accessible only when the respondent has a history.
  return forms.filter((form) => form.status !== "closed" || ownForms.has(form.id));
}
export async function getResearchForm(context: ResearchContext, id: string) {
  let query = context.client.from("student_research_forms").select("*").eq("organization_id", context.user.organizationId).eq("id", z.string().uuid().parse(id));
  if (context.role !== "admin") query = query.eq("audience", context.role).in("status", ["published", "closed"]);
  const { data, error } = await query.maybeSingle();
  if (error) throw error;
  return data ? decodeResearchForm(data) : null;
}
export async function listOwnResearchResponses(context: ResearchContext) {
  return collectResearchPages(async (after) => {
    let query = context.client.from("student_research_responses").select("*").eq("organization_id", context.user.organizationId).eq("student_id", context.user.id).order("id").limit(200);
    if (after) query = query.gt("id", after);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(decodeResearchResponse);
  });
}
export async function getOwnResearchResponse(context: ResearchContext, formId: string) {
  const { data, error } = await context.client.from("student_research_responses").select("*").eq("organization_id", context.user.organizationId).eq("student_id", context.user.id).eq("form_id", formId).maybeSingle();
  if (error) throw error;
  return data ? decodeResearchResponse(data) : null;
}
export async function getSubmittedResearchResponse(context: ResearchContext, id: string) {
  if (context.role !== "admin") throw new AuthorizationError();
  const { data, error } = await context.client.from("student_research_responses").select("*").eq("organization_id", context.user.organizationId).eq("status", "submitted").is("withdrawn_at", null).eq("id", z.string().uuid().parse(id)).maybeSingle();
  if (error) throw error;
  return data ? decodeResearchResponse(data) : null;
}
export async function listSubmittedResearchResponses(context: ResearchContext, after: string | null) {
  if (context.role !== "admin") throw new AuthorizationError();
  let query = context.client.from("student_research_responses").select("*").eq("organization_id", context.user.organizationId).eq("status", "submitted").is("withdrawn_at", null).order("id").limit(51);
  if (after) query = query.gt("id", z.string().uuid().parse(after));
  const { data, error } = await query;
  if (error) throw error;
  const rows = (data ?? []).map(decodeResearchResponse);
  return { rows: rows.slice(0, 50), next: rows.length > 50 ? rows[49]!.id : null };
}
export async function getAccountInstitution(context: ResearchContext) {
  const { data, error } = await context.client.from("organizations").select("name").eq("id", context.user.organizationId).single();
  if (error) throw error;
  return data.name;
}