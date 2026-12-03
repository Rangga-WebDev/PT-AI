/** @format */
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { StudentResearchResponseForm } from "@/features/research/components/student-research-response-form";
import { StudentResearchResponseDetail } from "@/features/research/components/student-research-response-detail";
import { requireStudentAccess } from "@/lib/supabase/auth";
import { getAccountInstitution, getOwnResearchResponse, getResearchForm, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Isi formulir penelitian" };

export default async function StudentResearchFormPage({ params }: { params: Promise<{ formId: string }> }) {
  await requireStudentAccess();
  const { formId } = await params;
  if (!z.string().uuid().safeParse(formId).success) notFound();
  const context = await researchContext("student");
  const [form, response, institution] = await Promise.all([
    getResearchForm(context, formId), getOwnResearchResponse(context, formId), getAccountInstitution(context),
  ]);
  if (!form) notFound();
  return <PageContainer>
    <Link href="/app/student/research-forms" className="mb-6 inline-block text-sm underline underline-offset-4">Semua formulir</Link>
    <PageHeader eyebrow={`Kuesioner mahasiswa · versi ${form.version}`} title={response?.form_snapshot.title ?? form.title}
      description={response?.status === "submitted" ? "Kiriman final tersimpan. Semua jawaban di bawah merupakan salinan saat pengiriman." : "Draft belum terlihat oleh admin. Hanya kiriman final dengan persetujuan beridentitas yang dapat dilihat dan diunduh admin."} />
    {response?.status === "submitted" ? <StudentResearchResponseDetail response={response} /> : <div className="max-w-3xl space-y-8">
      <section className="space-y-2 border-y border-border py-5 text-sm" aria-label="Identitas akun">
        <h2 className="font-semibold">Identitas dari akun terautentikasi</h2>
        <p>{context.user.fullName} · {context.user.identifier}</p>
        <p>Institusi akun / tenant: {institution}</p>
        <p className="text-muted-foreground">Bukan penetapan universitas asal. Nama dan nomor identitas disalin otomatis dari profil saat kirim final; tidak dapat diisi atas nama orang lain.</p>
      </section>
      {response && <p role="status" className="text-sm">Draft tersimpan · revisi {response.revision} · {response.updated_at}</p>}
      <p className="whitespace-pre-wrap text-sm">{form.instructions}</p>
      {form.status === "published" ? <StudentResearchResponseForm key={response?.revision ?? 0} form={form} response={response} /> : <>
        <p className="border-t border-border pt-4 text-sm">Penerimaan jawaban ditutup. Draft tidak dapat diubah atau dikirim sampai admin membuka kembali.</p>
        {response && <StudentResearchResponseDetail response={response} />}
      </>}
    </div>}
  </PageContainer>;
}