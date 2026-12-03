/** @format */
import Link from "next/link";
import { z } from "zod";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listSubmittedResearchResponses, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Kiriman penelitian mahasiswa" };
export default async function StudentResearchSubmissionsPage({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  await requireAdminAccess();
  const params = await searchParams;
  const cursor = z.string().uuid().safeParse(params.after);
  const { rows, next } = await listSubmittedResearchResponses(await researchContext("admin"), cursor.success ? cursor.data : null);
  return <PageContainer>
    <Link href="/app/admin/research-forms" className="mb-6 inline-block text-sm underline underline-offset-4">Kelola formulir</Link>
    <PageHeader eyebrow="Penelitian · akses terbatas" title="Kiriman mahasiswa" description="Hanya kiriman final dengan persetujuan beridentitas dari institusi akun Anda. Draft tidak termasuk. Identitas dan pertanyaan adalah salinan saat pengiriman." />
    <section className="mb-8 space-y-3 border-y border-border py-5" aria-label="Unduhan lengkap">
      <h2 className="font-semibold">Unduh seluruh mahasiswa yang sudah mengirim</h2>
      <p className="max-w-3xl text-sm text-muted-foreground">Unduhan mencakup semua formulir dan seluruh jawaban final, tidak terbatas halaman ini. CSV memiliki satu baris per pertanyaan; JSON menyimpan skema pertanyaan lengkap. Nama dan afiliasi bersifat pribadi; setiap ekspor dicatat.</p>
      <div className="flex flex-wrap gap-6 text-sm"><a href="/api/research/student-forms/export?format=csv" className="underline underline-offset-4">Unduh seluruh jawaban · CSV</a><a href="/api/research/student-forms/export?format=json" className="underline underline-offset-4">Unduh seluruh snapshot · JSON</a></div>
    </section>
    {!rows.length && <p className="py-6 text-sm text-muted-foreground">Belum ada kiriman final pada halaman ini.</p>}
    <ul className="divide-y divide-border">{rows.map((row) => <li key={row.id} className="flex flex-col gap-4 py-6 md:flex-row md:justify-between">
      <div className="space-y-2"><h2 className="font-semibold">{row.identity_snapshot?.full_name} · {row.identity_snapshot?.identifier}</h2>
        <p className="text-sm">{row.form_snapshot.title} · versi {row.form_snapshot.version}</p>
        <dl className="space-y-1 text-sm text-muted-foreground"><div><dt className="inline">Universitas asal (dilaporkan): </dt><dd className="inline">{row.affiliation.university}</dd></div>
          <div><dt className="inline">Fakultas / program (dilaporkan): </dt><dd className="inline">{row.affiliation.faculty} / {row.affiliation.program}</dd></div>
          <div><dt className="inline">Institusi akun: </dt><dd className="inline">{row.identity_snapshot?.account_institution_name}</dd></div></dl>
        <p className="text-xs text-muted-foreground">Dikirim {row.submitted_at}</p>
      </div>
      <Link href={`/app/admin/research-forms/submissions/${row.id}`} className="shrink-0 text-sm underline underline-offset-4">Lihat seluruh jawaban</Link>
    </li>)}</ul>
    <nav className="mt-6 flex gap-6 border-t border-border pt-4 text-sm" aria-label="Halaman kiriman">
      {cursor.success && <Link href="/app/admin/research-forms/submissions" className="underline underline-offset-4">Kembali ke awal</Link>}
      {next && <Link href={`/app/admin/research-forms/submissions?after=${next}`} className="underline underline-offset-4">50 kiriman berikutnya</Link>}
    </nav>
  </PageContainer>;
}