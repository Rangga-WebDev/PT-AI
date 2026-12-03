/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { OpenTestSetForm } from "@/features/research/components/respondent-form";
import { ResearchShareLink, ResearchShareNotice } from "@/features/research/components/research-share-link";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { getResearchRecap } from "@/server/repositories/research-recap";

export const metadata: Metadata = { title: "Rekap instrumen" };
export const dynamic = "force-dynamic";

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2 align-top";

function fmt(n: number | null | undefined, d = 1) {
  return n === null || n === undefined ? "—" : n.toFixed(d).replace(".", ",");
}

export default async function ResearchRecapPage() {
  await requireAdminAccess();
  const recap = await getResearchRecap();

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Rekap instrumen dan identitas pengisi"
        description="Gabungan hasil Instrumen 1 (tes mahasiswa) dan Instrumen 3 (validasi ahli) beserta identitas pengisinya. Hanya admin yang dapat melihat halaman ini; penilai tetap hanya melihat kode lembar."
        actions={
          <div className="flex flex-wrap gap-2">
            <a href="/api/research/recap?type=students" className={buttonVariants({ variant: "outline" })}>CSV mahasiswa</a>
            <a href="/api/research/recap?type=experts" className={buttonVariants({ variant: "outline" })}>CSV ahli</a>
            <a href="/api/research/recap?format=json" className={buttonVariants({ variant: "outline" })}>JSON lengkap</a>
          </div>
        }
      />

      <div className="flex flex-col gap-12">
        <section aria-labelledby="buka-tes" className="flex flex-col gap-3">
          <h2 id="buka-tes" className="font-heading text-h4 font-semibold">
            Pelaksanaan tes mahasiswa
          </h2>
          <p className="text-sm text-muted-foreground">
            Mahasiswa mengerjakan di menu “Tes berpikir kritis”. Saat ini:{" "}
            {recap.openSet === "AB" ? "uji coba terbatas (Perangkat A dan B) dibuka." : recap.openSet ? `Perangkat ${recap.openSet} dibuka.` : "ditutup."}
          </p>
          <OpenTestSetForm openSet={recap.openSet} />
        </section>

        <section aria-labelledby="bagikan-instrumen" className="max-w-3xl space-y-6 border-y border-border py-6">
          <h2 id="bagikan-instrumen" className="font-heading text-h4 font-semibold">Bagikan tautan mahasiswa</h2>
          <ResearchShareNotice />
          <div className="space-y-3">
            <ResearchShareLink label="Tes berpikir kritis · mahasiswa" destination={{ kind: "critical-thinking-test" }} />
            <p className="text-sm text-muted-foreground">Tautan tes tidak membuka pelaksanaan secara otomatis. Status mengikuti pengaturan di atas; saat ditutup mahasiswa tidak dapat memulai tes.</p>
          </div>
          <div className="space-y-3">
            <ResearchShareLink label="Daftar angket mahasiswa" destination={{ kind: "student-research-forms" }} />
            <p className="text-sm text-muted-foreground">Daftar angket mengikuti akses akun penerima, bukan tautan ke jawaban atau rekap admin.</p>
          </div>
        </section>

        <section aria-labelledby="rekap-mahasiswa" className="flex flex-col gap-3">
          <h2 id="rekap-mahasiswa" className="font-heading text-h4 font-semibold">
            Instrumen 1 · lembar terkumpul ({recap.students.length})
          </h2>
          <p className="text-sm text-muted-foreground">
            Hanya lembar yang sudah dikumpulkan, bukan draf. Nilai akhir menggunakan penilai 1 (primer).
            Penilai 2 digunakan untuk pemeriksaan reliabilitas, bukan rerata otomatis; rekap ini tidak memuat nilai adjudikasi.
          </p>
          <p className="text-sm text-muted-foreground">
            Universitas bersumber dari akun, bukan isian asal universitas responden. Program studi dan fakultas berasal dari profil,
            bukan mata kuliah; tanda — berarti belum tersedia. Unduhan mencakup seluruh lembar terkumpul beserta 12 pertanyaan,
            jawaban lengkap (termasuk yang kosong), dan rincian penilaian. CSV disusun satu baris per butir.
          </p>
          {recap.students.length === 0 ? (
            <EmptyState description="Belum ada lembar tes mahasiswa yang dikumpulkan." />
          ) : (
            <div className="overflow-x-auto border-y border-border">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className={TH}>Mahasiswa</th>
                    <th className={TH}>Universitas (akun) · profil</th>
                    <th className={TH}>Kelas · kelompok</th>
                    <th className={TH}>Perangkat · kode</th>
                    <th className={TH}>Dikumpulkan</th>
                    <th className={TH}>Penilai 1 · primer</th>
                    <th className={TH}>Penilai 2 · reliabilitas</th>
                    <th className={TH}>Nilai primer (0–100)</th>
                  </tr>
                </thead>
                <tbody>
                  {recap.students.map((s) => (
                    <tr key={`${s.testSet}-${s.sheetCode}`} className="border-b border-border last:border-b-0">
                      <td className={TD}>
                        {s.studentName}
                        <span className="block font-mono text-xs text-muted-foreground">{s.identifier}</span>
                      </td>
                      <td className={TD}>
                        {s.accountUniversity ?? "—"}
                        <span className="block text-xs text-muted-foreground">Program studi: {s.studyProgram ?? "—"}</span>
                        <span className="block text-xs text-muted-foreground">Fakultas: {s.faculty ?? "—"}</span>
                      </td>
                      <td className={TD}>
                        {s.className}
                        <span className="block text-xs text-muted-foreground">{s.group}</span>
                      </td>
                      <td className={TD}>
                        {s.testSet} <span className="font-mono text-xs">{s.sheetCode}</span>
                      </td>
                      <td className={`${TD} text-xs`}>
                        {s.submittedAt ? new Date(s.submittedAt).toLocaleString("id-ID") : "Belum"}
                      </td>
                      {[s.rater1, s.rater2].map((r, i) => (
                        <td key={i} className={TD}>
                          {r ? (
                            <>
                              <span className="tabular-nums">{r.score}/48</span>
                              <span className="block text-xs text-muted-foreground">
                                {r.rater}
                                {r.account ? ` · ${r.account}` : ""}
                              </span>
                            </>
                          ) : (
                            "—"
                          )}
                        </td>
                      ))}
                      <td className={`${TD} font-semibold tabular-nums`}>{fmt(s.finalGrade)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="rekap-validator" className="flex flex-col gap-3">
          <h2 id="rekap-validator" className="font-heading text-h4 font-semibold">
            Instrumen 3 · per validator ({recap.validators.length})
          </h2>
          <p className="text-sm text-muted-foreground">CSV ahli dan JSON lengkap menyertakan seluruh butir lembar validasi beserta skor, kesimpulan, dan saran.</p>
          {recap.validators.length === 0 ? (
            <EmptyState description="Belum ada lembar validasi ahli yang diisi." />
          ) : (
            <div className="overflow-x-auto border-y border-border">
              <table className="w-full text-sm">
                <thead className="text-muted-foreground">
                  <tr className="border-b border-border">
                    <th className={TH}>Validator</th>
                    <th className={TH}>Jabatan · instansi</th>
                    <th className={TH}>Lembar</th>
                    <th className={TH}>Tanggal</th>
                    <th className={TH}>Rerata (1–4)</th>
                    <th className={TH}>Kesimpulan</th>
                    <th className={TH}>Diisi oleh akun</th>
                  </tr>
                </thead>
                <tbody>
                  {recap.validators.map((v, i) => (
                    <tr key={i} className="border-b border-border last:border-b-0">
                      <td className={TD}>{v.validatorName}</td>
                      <td className={TD}>
                        {v.position}
                        <span className="block text-xs text-muted-foreground">{v.institution}</span>
                      </td>
                      <td className={TD}>{v.sheet}</td>
                      <td className={`${TD} text-xs`}>{v.validatedOn}</td>
                      <td className={`${TD} tabular-nums`}>{fmt(v.mean, 2)}</td>
                      <td className={TD}>
                        {v.conclusion}
                        {v.suggestions ? <span className="block text-xs text-muted-foreground">{v.suggestions}</span> : null}
                      </td>
                      <td className={`${TD} text-xs`}>{v.enteredBy}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
