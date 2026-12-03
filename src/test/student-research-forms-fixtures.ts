/** @format */
import type { StudentResearchForm, StudentResearchResponse } from "@/server/repositories/student-research-forms";
import { IDENTIFIED_CONSENT_STATEMENT, IDENTIFIED_CONSENT_VERSION } from "@/lib/research/student-forms";

export const researchTestIds = {
  org: "71000000-0000-4000-8000-000000000001", student: "71000000-0000-4000-8000-000000000002",
  form: "71000000-0000-4000-8000-000000000003", response: "71000000-0000-4000-8000-000000000004",
};
export const researchTestForm: StudentResearchForm = {
  id: researchTestIds.form, organization_id: researchTestIds.org, title: "Kuesioner operasional",
  instructions: "Pilih 1–4, lalu jelaskan pengalaman Anda.", version: 2, status: "published",
  audience: "student", system_key: null, source_metadata: null,
  questions: [
    { id: "q1", text: "Petunjuk mudah dipahami", type: "rating", required: true },
    { id: "q2", text: 'Jelaskan "pengalaman", termasuk kendala', type: "text", required: true },
    { id: "q3", text: "Saran tambahan", type: "text", required: false },
  ],
  created_by: researchTestIds.student, created_at: "2026-12-02T08:00:00Z", updated_at: "2026-12-02T08:00:00Z", published_at: "2026-12-02T08:00:00Z",
};
export function researchTestResponse(): StudentResearchResponse {
  return {
    id: researchTestIds.response, organization_id: researchTestIds.org, form_id: researchTestIds.form,
    student_id: researchTestIds.student, status: "submitted", revision: 2, answers: { q1: 4, q2: 'Baris pertama, "kutipan"\nBaris kedua' },
    affiliation: { university: "Universitas Asal Berbeda", faculty: "Fakultas Responden", program: "Program Responden", provenance: "respondent_reported" },
    form_snapshot: { form_id: researchTestIds.form, title: researchTestForm.title, instructions: researchTestForm.instructions, version: 2, questions: researchTestForm.questions },
    identity_snapshot: { profile_id: researchTestIds.student, full_name: "Mahasiswa Uji", identifier: "0000123", account_institution_id: researchTestIds.org, account_institution_name: "Institusi Akun", provenance: "authenticated_profile" },
    consent_version: IDENTIFIED_CONSENT_VERSION, consent_statement: IDENTIFIED_CONSENT_STATEMENT,
    attested_at: "2026-12-02T09:00:00Z", submitted_at: "2026-12-02T09:00:00Z",
    withdrawn_at: null,
    created_at: "2026-12-02T08:00:00Z", updated_at: "2026-12-02T09:00:00Z",
  };
}