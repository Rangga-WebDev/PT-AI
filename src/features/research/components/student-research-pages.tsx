/** @format */
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import type { QuestionnaireAudience } from "@/lib/research/questionnaire-source";
import { PROPOSAL_TEMPLATE_KEYS } from "@/lib/research/proposal-questionnaires";
import {
  getAccountInstitution, getOwnResearchResponse, getResearchForm, listOwnResearchResponses, listResearchForms, researchContext,
} from "@/server/repositories/student-research-forms";
import { QuestionnaireSourceInfo } from "./questionnaire-source-info";
import { StudentResearchList } from "./student-research-list";
import { StudentResearchResponseDetail } from "./student-research-response-detail";
import { StudentResearchResponseForm } from "./student-research-response-form";
import { StudentResearchWithdrawal } from "./student-research-withdrawal";

export async function ResearchFormsPage({ audience }: { audience: QuestionnaireAudience }) {
  const context = await researchContext(audience);
  const [forms, responses] = await Promise.all([listResearchForms(context), listOwnResearchResponses(context)]);
  const order = (key: string | null) => {
    const index = PROPOSAL_TEMPLATE_KEYS.findIndex((candidate) => candidate === key);
    return index < 0 ? PROPOSAL_TEMPLATE_KEYS.length : index;
  };
  forms.sort((a, b) => order(a.system_key) - order(b.system_key));
  const visibleIds = new Set(forms.map((form) => form.id));
  const own = responses.filter((response) => visibleIds.has(response.form_id));
  const submitted = own.filter((response) => response.status === "submitted" && !response.withdrawn_at).length;
  const drafts = own.filter((response) => response.status === "draft").length;
  const withdrawn = own.filter((response) => response.withdrawn_at).length;
  return <PageContainer>
    <PageHeader eyebrow="Penelitian · sukarela" title={audience === "student" ? "Angket mahasiswa" : "Angket dosen"}
      description={audience === "student" ? "Angket Analisis Kebutuhan diisi sebelum pengalaman penggunaan; Angket Respons diisi setelah pengalaman pembelajaran dengan model. Tidak memerlukan kelas atau persetujuan dosen." : "Respons Anda sendiri setelah menerapkan model pada pembelajaran. Bukan lembar validasi ahli A–E dan bukan akses ke jawaban mahasiswa."} />
    <p className="mb-4 max-w-3xl text-sm text-muted-foreground">Simpan draft untuk melanjutkan nanti. Kiriman final terkunci dan hanya dapat diakses oleh Anda serta admin institusi. Menolak atau menarik persetujuan tidak memengaruhi nilai atau kedudukan akademik. Jangan mengarang pengalaman yang belum dijalani.</p>
    <p className="mb-6 text-sm">{forms.length} instrumen tersedia · {submitted} kiriman final · {drafts} draft · {withdrawn} persetujuan ditarik. Berdasarkan jawaban tersimpan, bukan keanggotaan kelas.</p>
    {!forms.length && <p className="border-t border-border py-8 text-sm text-muted-foreground">Belum ada angket tersedia. Tidak ada jawaban atau skor yang dibuat otomatis.</p>}
    <StudentResearchList forms={forms} responses={responses} audience={audience} />
    <nav aria-label="Instrumen lain" className="mt-6 flex flex-wrap gap-6 text-sm">
      {audience === "student" ? <Link className="underline underline-offset-4" href="/app/student/critical-thinking-test">Tes berpikir kritis · Instrumen 1</Link> : <>
        <Link className="underline underline-offset-4" href="/app/lecturer/expert-validation">Lembar validasi ahli A–E · terpisah</Link>
        <Link className="underline underline-offset-4" href="/app/lecturer/validator-uploads">Unggah dokumen hasil validator · terpisah</Link>
      </>}
    </nav>
  </PageContainer>;
}

export async function ResearchFormPage({ audience, formId }: { audience: QuestionnaireAudience; formId: string }) {
  if (!z.string().uuid().safeParse(formId).success) notFound();
  const context = await researchContext(audience);
  const [form, response, institution] = await Promise.all([
    getResearchForm(context, formId), getOwnResearchResponse(context, formId), getAccountInstitution(context),
  ]);
  if (!form || form.audience !== audience || (form.status === "closed" && !response)) notFound();
  const final = response?.status === "submitted";
  return <PageContainer>
    <Link href={`/app/${audience}/research-forms`} className="mb-6 inline-block text-sm underline underline-offset-4">Semua angket</Link>
    <PageHeader eyebrow={`Angket ${audience === "student" ? "mahasiswa" : "dosen"} · versi ${final ? response.form_snapshot.version : form.version}`}
      title={final ? response.form_snapshot.title : form.title}
      description={response?.withdrawn_at ? "Persetujuan ditarik. Salinan kiriman tetap terkunci dan tidak masuk ekspor berikutnya." : final ? "Kiriman final tersimpan. Semua jawaban di bawah merupakan salinan saat pengiriman." : "Draft belum terlihat oleh admin. Hanya kiriman final dengan persetujuan yang dapat dilihat dan diunduh admin institusi."} />
    <div className="max-w-3xl space-y-8">
      {final ? <>
        <StudentResearchResponseDetail response={response} />
        {!response.withdrawn_at && <StudentResearchWithdrawal formId={form.id} responseId={response.id} audience={audience} />}
      </> : <>
        <QuestionnaireSourceInfo source={form.source_metadata} />
        <section className="space-y-2 border-b border-border pb-5 text-sm" aria-label="Identitas akun">
          <h2 className="font-semibold">Identitas dari akun terautentikasi</h2>
          <p>{context.user.fullName} · {context.user.identifier}</p>
          <p>Institusi akun / tenant: {institution}</p>
          <p className="text-muted-foreground">Bukan penetapan universitas asal. Nama dan nomor identitas disalin dari profil saat kirim final; tidak dapat diisi atas nama orang lain.</p>
        </section>
        <p role="status" className="text-sm">{response ? `Draft tersimpan · revisi ${response.revision} · ${response.updated_at}` : "Belum diisi · draft baru, belum tersimpan. Tidak ada nilai yang dipilih otomatis."}</p>
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{form.instructions}</p>
        {form.status === "published" ? <StudentResearchResponseForm key={response?.revision ?? 0} form={form} response={response} /> : <>
          <p className="border-t border-border pt-4 text-sm">Penerimaan jawaban ditutup. Draft tersimpan hanya dapat dibaca, tidak dapat diubah atau dikirim.</p>
          {response && <StudentResearchResponseDetail response={response} />}
        </>}
      </>}
    </div>
  </PageContainer>;
}