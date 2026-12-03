/** @format */
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { StudentResearchBuilder, StudentResearchPublication } from "@/features/research/components/student-research-builder";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { getResearchForm, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Kelola kuesioner mahasiswa" };
export default async function ManageStudentResearchFormPage({ params }: { params: Promise<{ formId: string }> }) {
  await requireAdminAccess();
  const { formId } = await params;
  if (!z.string().uuid().safeParse(formId).success) notFound();
  const form = await getResearchForm(await researchContext("admin"), formId);
  if (!form) notFound();
  return <PageContainer>
    <Link href="/app/admin/research-forms" className="mb-6 inline-block text-sm underline underline-offset-4">Semua formulir</Link>
    <PageHeader eyebrow={`Versi ${form.version} · ${form.status}`} title={form.title} description="Publikasi mengunci judul, petunjuk, dan pertanyaan. Menutup penerimaan tidak menghapus jawaban; membuka kembali tetap memakai versi yang sama." />
    <div className="max-w-3xl space-y-10">
      {form.status === "draft" ? <StudentResearchBuilder key={form.version} form={form} /> : <section className="space-y-6" aria-label="Definisi terpublikasi">
        <p className="whitespace-pre-wrap text-sm">{form.instructions}</p>
        <ol className="list-inside list-decimal space-y-4">{form.questions.map((q) => <li key={q.id} className="border-b border-border pb-4 text-sm">{q.text}<span className="mt-1 block text-xs text-muted-foreground">{q.type === "rating" ? "Skala 1–4" : "Teks"} · {q.required ? "Wajib" : "Opsional"}</span></li>)}</ol>
        <Link href="/app/admin/research-forms/new" className="text-sm underline underline-offset-4">Buat formulir baru untuk revisi pertanyaan</Link>
      </section>}
      <section className="space-y-4 border-t border-border pt-6"><h2 className="font-semibold">Publikasi dan penerimaan</h2><StudentResearchPublication key={`${form.status}-${form.version}`} form={form} /></section>
      <Link href="/app/admin/research-forms/submissions" className="inline-block text-sm underline underline-offset-4">Lihat seluruh kiriman mahasiswa</Link>
    </div>
  </PageContainer>;
}