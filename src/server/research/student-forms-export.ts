/** @format */
import "server-only";
import { z } from "zod";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { assertSubmittedResearchResponse, readResearchManifest } from "@/lib/research/student-forms-export";
import { decodeResearchResponse, researchContext } from "@/server/repositories/student-research-forms";

export async function exportStudentResearchResponses() {
  const { user, client } = await researchContext("admin");
  return withAuditedAdmin({ actorId: user.id, action: "research.student_forms_export", subjectTable: "student_research_responses" }, async (auditClient) => {
    // Data reads use the session/RLS client, not the service-role client.
    const { data, error } = await client.rpc("student_research_export_manifest");
    if (error) throw error;
    const manifest = z.object({ captured_at: z.string(), ids: z.array(z.string().uuid()) }).parse(data);
    const rows = await readResearchManifest(manifest.ids, async (ids) => {
      const { data: page, error: pageError } = await client.from("student_research_responses").select("*")
        .eq("organization_id", user.organizationId).eq("status", "submitted").is("withdrawn_at", null).in("id", ids).order("id").limit(100);
      if (pageError) throw pageError;
      return (page ?? []).map(decodeResearchResponse);
    });
    rows.forEach(assertSubmittedResearchResponse);
    // The shared wrapper does not check audit insert errors. Fail closed on this
    // checked completion record instead of releasing an unaudited download.
    const { error: auditError } = await auditClient.from("audit_logs").insert({
      actor_id: user.id, action: "research.student_forms_export.completed", subject_table: "student_research_responses",
      after: { organization_id: user.organizationId, captured_at: manifest.captured_at, submissions: rows.length, questions: rows.reduce((count, row) => count + row.form_snapshot.questions.length, 0) },
    });
    if (auditError) throw auditError;
    return { captured_at: manifest.captured_at, count: rows.length, submissions: rows };
  });
}