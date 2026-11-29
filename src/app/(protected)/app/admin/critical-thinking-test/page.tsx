/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { TestScoreForm } from "@/features/research/components/test-score-form";
import { TestPaper, TestScoreRecap } from "@/features/research/components/test-score-recap";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listTestScoreSheets } from "@/server/repositories/critical-thinking-test";
import { listSubmittedSheetCodes } from "@/server/repositories/research-recap";

export const metadata: Metadata = {
  title: "Tes berpikir kritis",
};

export default async function AdminCriticalThinkingTestPage() {
  await requireAdminAccess();
  const [sheets, codes] = await Promise.all([listTestScoreSheets(), listSubmittedSheetCodes()]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Tes berpikir kritis (Instrumen 1)"
        description="Tes uraian 12 butir, dua perangkat paralel (A pratest, B pascates), skor 0–4 per butir, maksimum 48. Penilai mencentang unsur U1–U4; skor, kode K, Kappa Cohen, dan ICC(2,1) dihitung otomatis. Masukkan hanya kode lembar, bukan nama mahasiswa."
      />

      <div className="flex flex-col gap-10">
        <section aria-label="Naskah soal" className="flex flex-col gap-3">
          <TestPaper set="A" />
          <TestPaper set="B" />
        </section>

        <section aria-labelledby="rekap-tes" className="flex flex-col gap-3">
          <h2 id="rekap-tes" className="sr-only">
            Rekap penyekoran
          </h2>
          {sheets.length === 0 ? (
            <EmptyState description="Belum ada lembar jawaban yang disekor." />
          ) : (
            <TestScoreRecap sheets={sheets} />
          )}
        </section>

        <section aria-labelledby="input-skor" className="flex flex-col gap-4 border-t border-border pt-8">
          <h2 id="input-skor" className="font-heading text-h4 font-semibold">
            Sekor lembar jawaban
          </h2>
          <p className="text-sm text-muted-foreground">
            Menyimpan kode lembar dan penilai yang sama akan memperbarui skor sebelumnya. Penilai kedua menyekor secara
            mandiri; Kappa dan ICC dihitung atas skor mandiri ini sebelum diskusi.
          </p>
          <TestScoreForm codes={codes} />
        </section>
      </div>
    </PageContainer>
  );
}
