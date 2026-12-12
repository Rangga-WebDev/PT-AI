/** @format */
import Link from "next/link";
import { z } from "zod";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listSubmittedResearchResponses, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Kiriman angket mahasiswa dan dosen" };
export default async function StudentResearchSubmissionsPage({ searchParams }: { searchParams: Promise<{ after?: string }> }) {
  await requireAdminAccess();
  const params = await searchParams;
  const cursor = z.string().uuid().safeParse(params.after);
  const { rows, next } = await listSubmittedResearchResponses(await researchContext("admin"), cursor.success ? cursor.data : null);
  return <PageContainer>
    <Link href="/app/admin/research-forms" className="mb-6 inline-block text-sm underline underline-offset-4">Kelola formulir</Link>
    <PageHeader eyebrow="Penelitian · akses terbatas" title="Kiriman mahasiswa & dosen" description="Hanya kiriman final dengan persetujuan aktif dari institusi akun Anda. Draft dan kiriman yang persetujuannya ditarik tidak termasuk. Identitas, sasaran responden, dan pertanyaan adalah salinan saat pengiriman." />
    <section className="mb-8 space-y-3 border-y border-border py-5" aria-label="Unduhan lengkap">
      <h2 className="font-semibold">Unduh kiriman dengan persetujuan aktif</h2>
      <div className="space-y-2">
        <p className="text-sm">Data hasil untuk disertasi (Excel): tabulasi per responden, rekap per butir dan indikator (P = X/Y × 100%), dan semua jawaban.</p>
        <div className="flex flex-wrap gap-6 text-sm font-medium"><a href="/api/research/student-forms/export?format=xlsx&privacy=identified" className="underline underline-offset-4">Unduh Excel beridentitas</a><a href="/api/research/student-forms/export?format=xlsx&privacy=analysis" className="underline underline-offset-4">Unduh Excel tersamar</a></div>
      </div>
      <div className="space-y-2">
        <p className="text-sm">Folder PDF (ZIP): satu folder per kampus, subfolder per mahasiswa (NIM - Nama), berisi PDF angket serta pretest (Perangkat A) dan posttest (Perangkat B) yang sudah dikumpulkan.</p>
        <a href="/api/research/student-forms/archive" className="text-sm font-medium underline underline-offset-4">Unduh folder PDF per kampus</a>
      </div>
      <p className="max-w-3xl text-sm text-muted-foreground">Unduhan mencakup angket mahasiswa dan dosen di institusi akun, tidak terbatas halaman ini. CSV memiliki satu baris per pertanyaan; JSON menyimpan skema pertanyaan lengkap. Pilih analisis tersamar untuk berkas analisis. Ekspor lengkap beridentitas terbatas untuk administrasi penelitian; setiap ekspor dicatat. Penarikan mengeluarkan kiriman dari ekspor berikutnya, bukan menghapus berkas yang sudah diunduh.</p>
      <div className="flex flex-wrap gap-6 text-sm"><a href="/api/research/student-forms/export?format=csv&privacy=analysis" className="underline underline-offset-4">Analisis tersamar · CSV</a><a href="/api/research/student-forms/export?format=json&privacy=analysis" className="underline underline-offset-4">Analisis tersamar · JSON</a></div>
      <div className="flex flex-wrap gap-6 text-sm"><a href="/api/research/student-forms/export?format=csv&privacy=identified" className="underline underline-offset-4">Unduh seluruh jawaban beridentitas · CSV</a><a href="/api/research/student-forms/export?format=json&privacy=identified" className="underline underline-offset-4">Unduh seluruh snapshot beridentitas · JSON</a></div>
      <p className="max-w-3xl text-xs text-muted-foreground">Tersamar bukan berarti anonim: nama dapat tertulis dalam saran atau teks bebas. Periksa kembali isi dan kombinasi afiliasi sebelum dipublikasikan. Kode ekspor adalah kode kiriman, bukan jumlah orang unik lintas-angket.</p>
    </section>
    {!rows.length && <p className="py-6 text-sm text-muted-foreground">Belum ada kiriman final pada halaman ini.</p>}
    <ul className="divide-y divide-border">{rows.map((row) => <li key={row.id} className="flex flex-col gap-4 py-6 md:flex-row md:justify-between">
      <div className="space-y-2"><h2 className="font-semibold">{row.identity_snapshot?.full_name} · {row.identity_snapshot?.identifier}</h2>
        <p className="text-sm">{row.form_snapshot.title} · versi {row.form_snapshot.version}</p>
        <p className="text-sm text-muted-foreground">Kiriman {row.form_snapshot.audience === "lecturer" ? "dosen" : "mahasiswa"}{row.form_snapshot.source_metadata ? ` · Lampiran ${row.form_snapshot.source_metadata.appendix} · Skala 1–${row.form_snapshot.source_metadata.ratingMax}` : " · Arsip / formulir tanpa metadata proposal"} · Persetujuan aktif</p>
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