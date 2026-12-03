/** @format */
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ResearchShareLink, ResearchShareNotice } from "@/features/research/components/research-share-link";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listResearchForms, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Angket mahasiswa dan dosen" };

export default async function AdminResearchFormsPage() {
  await requireAdminAccess();
  const forms = await listResearchForms(await researchContext("admin"));
  return <PageContainer>
    <PageHeader eyebrow="Penelitian" title="Angket mahasiswa & dosen" description="Instrumen bawaan proposal tersedia otomatis untuk sasaran respondennya. Formulir operasional buatan admin tetap melalui tinjau draft dan publikasi." />
    <nav aria-label="Pengelolaan formulir" className="mb-8 flex flex-wrap gap-6 text-sm">
      <Link href="/app/admin/research-forms/new" className="underline underline-offset-4">Buat draft baru</Link>
      <Link href="/app/admin/research-forms/submissions" className="underline underline-offset-4">Kiriman mahasiswa / dosen dan unduhan</Link>
      <Link href="/app/admin/critical-thinking-test" className="underline underline-offset-4">Instrumen 1 · Tes berpikir kritis</Link>
    </nav>
    <p className="mb-6 max-w-3xl text-sm text-muted-foreground">Butir bawaan ditranskripsikan dari proposal, bukan klaim validitas atau reliabilitas empiris. Sumber, versi, dan sasaran responden bawaan terkunci. Lembar ahli A–E serta unggahan hasil validator tetap terpisah. Keanggotaan kelas bukan status pengisian.</p>
    <div className="mb-6"><ResearchShareNotice /></div>
    {!forms.length && <p className="border-t border-border py-8 text-sm">Belum ada formulir. Buat draft untuk mulai menyusun pertanyaan.</p>}
    <ul className="divide-y divide-border border-y border-border">{forms.map((form) => <li key={form.id} className="space-y-4 py-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div><h2 className="font-semibold">{form.title}</h2><p className="mt-1 text-sm text-muted-foreground">{form.audience === "lecturer" ? "Dosen" : "Mahasiswa"} · Versi {form.version} · {form.questions.length} pertanyaan · {({ draft: "Draft", published: "Terpublikasi", closed: "Ditutup" })[form.status]}</p><p className="mt-1 text-xs text-muted-foreground">{form.source_metadata ? `Lampiran ${form.source_metadata.appendix} · Skala 1–${form.source_metadata.ratingMax} · ${form.source_metadata.paragraphRange}` : "Tanpa sumber proposal"} · {form.system_key ? "Bawaan terkunci" : "Formulir admin"}</p></div>
        <Link className="text-sm underline underline-offset-4" href={`/app/admin/research-forms/${form.id}`}>{form.system_key ? "Lihat instrumen & sumber" : "Kelola formulir"}</Link>
      </div>
      {form.status === "published" ? <div className="max-w-3xl">
        <ResearchShareLink label={`Tautan pengisian untuk ${form.audience === "lecturer" ? "dosen" : "mahasiswa"}`} destination={{ kind: "research-form", audience: form.audience, formId: form.id }} />
      </div> : <p className="text-sm text-muted-foreground">{form.status === "draft" ? "Draft belum dapat dibagikan. Tinjau dan publikasikan terlebih dahulu." : "Penerimaan ditutup. Tautan pengisian tidak tersedia untuk dibagikan."}</p>}
    </li>)}</ul>
  </PageContainer>;
}