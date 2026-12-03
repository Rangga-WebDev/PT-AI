/** @format */
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { requireStudentAccess } from "@/lib/supabase/auth";
import { listOwnResearchResponses, listResearchForms, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Formulir penelitian mahasiswa" };

export default async function StudentResearchFormsPage() {
  await requireStudentAccess();
  const context = await researchContext("student");
  const [forms, responses] = await Promise.all([listResearchForms(context), listOwnResearchResponses(context)]);
  const byForm = new Map(responses.map((response) => [response.form_id, response]));
  return <PageContainer>
    <PageHeader eyebrow="Penelitian" title="Formulir mahasiswa" description="Isi kuesioner yang dipublikasikan admin. Simpan draft untuk melanjutkan nanti, lalu kirim final dengan persetujuan beridentitas." />
    <p className="mb-8 text-sm text-muted-foreground">Ini bukan lembar validasi ahli A–E. <Link className="underline underline-offset-4" href="/app/student/critical-thinking-test">Buka tes berpikir kritis (Instrumen 1)</Link>.</p>
    {!forms.length && <p className="border-t border-border py-8 text-sm text-muted-foreground">Belum ada kuesioner mahasiswa yang dipublikasikan. Status pengisian hanya berasal dari jawaban yang tersimpan, bukan keanggotaan kelas.</p>}
    <ul className="divide-y divide-border border-y border-border">
      {forms.map((form) => {
        const response = byForm.get(form.id);
        const status = response?.status === "submitted" ? "Sudah dikirim final" : response ? "Draft tersimpan" : "Belum diisi";
        return <li key={form.id} className="flex flex-col gap-3 py-6 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-2"><h2 className="font-semibold">{form.title}</h2><p className="text-sm text-muted-foreground">Versi {form.version} · {form.questions.length} pertanyaan · {status}{form.status === "closed" ? " · Penerimaan ditutup" : ""}</p></div>
          <Link className="shrink-0 text-sm underline underline-offset-4" href={`/app/student/research-forms/${form.id}`}>{response?.status === "submitted" ? "Lihat kiriman final" : response ? "Buka draft" : "Buka formulir"}</Link>
        </li>;
      })}
    </ul>
  </PageContainer>;
}