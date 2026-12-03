/** @format */
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { StudentResearchBuilder, StudentResearchPublication } from "@/features/research/components/student-research-builder";
import { QuestionnaireSourceInfo } from "@/features/research/components/questionnaire-source-info";
import { ResearchShareLink, ResearchShareNotice } from "@/features/research/components/research-share-link";
import { ratingMaximum } from "@/lib/research/questionnaire-source";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { getResearchForm, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Definisi angket penelitian" };
export default async function ManageStudentResearchFormPage({ params }: { params: Promise<{ formId: string }> }) {
  await requireAdminAccess();
  const { formId } = await params;
  if (!z.string().uuid().safeParse(formId).success) notFound();
  const form = await getResearchForm(await researchContext("admin"), formId);
  if (!form) notFound();
  return <PageContainer>
    <Link href="/app/admin/research-forms" className="mb-6 inline-block text-sm underline underline-offset-4">Semua formulir</Link>
    <PageHeader eyebrow={`${form.audience === "lecturer" ? "Dosen" : "Mahasiswa"} · Versi ${form.version} · ${form.status}`} title={form.title} description={form.system_key ? "Instrumen bawaan: sumber, versi, sasaran responden, dan definisi terkunci. Tidak memerlukan publikasi atau persetujuan dosen." : "Publikasi mengunci judul, petunjuk, dan pertanyaan. Menutup penerimaan tidak menghapus jawaban; membuka kembali tetap memakai versi yang sama."} />
    <div className="max-w-3xl space-y-10">
      <section aria-labelledby="bagikan-angket" className="space-y-4 border-y border-border py-6">
        <h2 id="bagikan-angket" className="font-semibold">Bagikan angket</h2>
        <ResearchShareNotice />
        {form.status === "published"
          ? <ResearchShareLink label={`Tautan pengisian untuk ${form.audience === "lecturer" ? "dosen" : "mahasiswa"}`} destination={{ kind: "research-form", audience: form.audience, formId: form.id }} />
          : <p className="text-sm text-muted-foreground">{form.status === "draft" ? "Draft belum dapat dibagikan. Tinjau dan publikasikan terlebih dahulu." : "Penerimaan ditutup. Tautan pengisian tidak tersedia untuk dibagikan."}</p>}
      </section>
      <QuestionnaireSourceInfo source={form.source_metadata} />
      {form.status === "draft" && !form.system_key ? <StudentResearchBuilder key={form.version} form={form} /> : <section className="space-y-6" aria-label="Definisi terpublikasi">
        <p className="whitespace-pre-wrap text-sm">{form.instructions}</p>
        <ol className="list-inside list-decimal space-y-4">{form.questions.map((q) => <li key={q.id} className="border-b border-border pb-4 text-sm">{q.text}<span className="mt-1 block text-xs text-muted-foreground">{q.type === "rating" ? `Skala 1–${ratingMaximum(q)}` : "Teks · tidak diberi skor"} · {q.required ? "Wajib" : "Opsional"}{q.indicator ? ` · ${q.indicator}` : ""}{q.sourceParagraph ? ` · ${q.sourceParagraph}` : ""}</span></li>)}</ol>
        {!form.system_key && <Link href="/app/admin/research-forms/new" className="text-sm underline underline-offset-4">Buat formulir baru untuk revisi pertanyaan</Link>}
      </section>}
      {!form.system_key && <section className="space-y-4 border-t border-border pt-6"><h2 className="font-semibold">Publikasi dan penerimaan</h2><StudentResearchPublication key={`${form.status}-${form.version}`} form={form} /></section>}
      <Link href="/app/admin/research-forms/submissions" className="inline-block text-sm underline underline-offset-4">Lihat kiriman mahasiswa / dosen</Link>
    </div>
  </PageContainer>;
}