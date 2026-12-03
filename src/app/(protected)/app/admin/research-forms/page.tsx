/** @format */
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listResearchForms, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Kelola formulir mahasiswa" };

export default async function AdminResearchFormsPage() {
  await requireAdminAccess();
  const forms = await listResearchForms(await researchContext("admin"));
  return <PageContainer>
    <PageHeader eyebrow="Penelitian" title="Formulir mahasiswa" description="Susun kuesioner mahasiswa, tinjau draft, lalu publikasikan. Definisi terpublikasi terkunci agar versi jawaban tetap dapat ditelusuri." />
    <nav aria-label="Pengelolaan formulir" className="mb-8 flex flex-wrap gap-6 text-sm">
      <Link href="/app/admin/research-forms/new" className="underline underline-offset-4">Buat draft baru</Link>
      <Link href="/app/admin/research-forms/submissions" className="underline underline-offset-4">Kiriman mahasiswa dan unduhan lengkap</Link>
      <Link href="/app/admin/critical-thinking-test" className="underline underline-offset-4">Instrumen 1 · Tes berpikir kritis</Link>
    </nav>
    <p className="mb-6 max-w-3xl text-sm text-muted-foreground">Masukkan pertanyaan dari naskah yang telah Anda tinjau. Membuat kuesioner di sini tidak otomatis menjadikannya Instrumen 2 yang tervalidasi ilmiah. Lembar ahli A–E tetap terpisah dan tidak diberikan kepada mahasiswa.</p>
    {!forms.length && <p className="border-t border-border py-8 text-sm">Belum ada formulir. Buat draft untuk mulai menyusun pertanyaan.</p>}
    <ul className="divide-y divide-border border-y border-border">{forms.map((form) => <li key={form.id} className="flex flex-col gap-3 py-5 sm:flex-row sm:items-center sm:justify-between">
      <div><h2 className="font-semibold">{form.title}</h2><p className="mt-1 text-sm text-muted-foreground">Versi {form.version} · {form.questions.length} pertanyaan · {({ draft: "Draft", published: "Terpublikasi", closed: "Ditutup" })[form.status]}</p></div>
      <Link className="text-sm underline underline-offset-4" href={`/app/admin/research-forms/${form.id}`}>Kelola formulir</Link>
    </li>)}</ul>
  </PageContainer>;
}