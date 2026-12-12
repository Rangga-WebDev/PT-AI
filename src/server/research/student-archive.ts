/** @format */
import "server-only";

import type { ArchiveCtSheet } from "@/lib/research/student-archive";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { researchContext } from "@/server/repositories/student-research-forms";
import { readAllRows } from "@/server/repositories/paginated";
import { exportStudentResearchResponses } from "@/server/research/student-forms-export";

/** Data arsip PDF: angket final (ekspor beraudit) dan lembar tes yang sudah dikumpulkan. */
export async function loadStudentArchiveData() {
  const { user, client } = await researchContext("admin");
  const exported = await exportStudentResearchResponses();
  const rows = await readAllRows((from, to) => client
    .from("ct_respondents")
    .select("sheet_code, test_set, study_group, answers, submitted_at, student_id, profiles!ct_respondents_student_id_fkey(full_name, identifier)")
    .eq("organization_id", user.organizationId)
    .not("submitted_at", "is", null)
    .order("id").range(from, to), "studentArchive.ctSheets");
  const sheets: ArchiveCtSheet[] = rows.map((r) => ({
    sheetCode: r.sheet_code,
    testSet: r.test_set as "A" | "B",
    studyGroup: r.study_group,
    answers: (r.answers ?? {}) as Record<string, string>,
    submittedAt: r.submitted_at!,
    studentId: r.student_id,
    fullName: r.profiles?.full_name ?? "Tanpa nama",
    identifier: r.profiles?.identifier ?? "Tanpa NIM",
  }));
  await withAuditedAdmin({ actorId: user.id, action: "research.student_archive_export", subjectTable: "ct_respondents" }, async () => undefined);
  return { responses: exported.submissions, sheets };
}
