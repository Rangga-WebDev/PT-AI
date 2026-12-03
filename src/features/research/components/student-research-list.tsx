/** @format */
import Link from "next/link";
import { ratingMaximum, type QuestionnaireAudience } from "@/lib/research/questionnaire-source";
import type { StudentResearchForm, StudentResearchResponse } from "@/server/repositories/student-research-forms";

export function researchResponseStatus(response: StudentResearchResponse | undefined | null) {
  if (response?.withdrawn_at) return "Persetujuan ditarik";
  if (response?.status === "submitted") return "Sudah dikirim final";
  return response ? "Draft tersimpan" : "Belum diisi";
}

export function StudentResearchList({ forms, responses, audience, headingLevel = "h2" }: {
  forms: StudentResearchForm[]; responses: StudentResearchResponse[]; audience: QuestionnaireAudience; headingLevel?: "h2" | "h3";
}) {
  const byForm = new Map(responses.map((response) => [response.form_id, response]));
  const Heading = headingLevel;
  return <ul className="divide-y divide-border border-y border-border">
    {forms.map((form) => {
      const response = byForm.get(form.id);
      const maximums = [...new Set(form.questions.filter((q) => q.type === "rating").map(ratingMaximum))];
      const label = response?.withdrawn_at ? "Lihat status penarikan" : response?.status === "submitted" ? "Lihat kiriman final" : form.status === "closed" ? "Lihat draft tersimpan" : response ? "Lanjutkan draft" : "Isi angket";
      return <li key={form.id} className="flex flex-col gap-3 py-5 sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-2">
          <Heading className="font-semibold">{form.title}</Heading>
          <p className="text-sm text-muted-foreground">{form.source_metadata && <>Lampiran {form.source_metadata.appendix} · </>}Versi {form.version} · {form.questions.length} pertanyaan{maximums.map((max) => ` · Skala 1–${max}`)}</p>
          <p className="text-sm">{researchResponseStatus(response)}{form.status === "closed" ? " · Penerimaan ditutup" : ""}</p>
        </div>
        <Link className="inline-flex min-h-11 shrink-0 items-center text-sm underline underline-offset-4" href={`/app/${audience}/research-forms/${form.id}`} aria-label={`${label}: ${form.title}`}>
          {label}
        </Link>
      </li>;
    })}
  </ul>;
}