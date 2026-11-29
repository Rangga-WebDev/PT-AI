/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { MyTestScores } from "@/features/research/components/my-instrument-entries";
import { TestScoreForm } from "@/features/research/components/test-score-form";
import { TestPaper } from "@/features/research/components/test-score-recap";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { listTestScoreSheets } from "@/server/repositories/critical-thinking-test";
import { listSubmittedSheetCodes } from "@/server/repositories/research-recap";

export const metadata: Metadata = {
  title: "Penyekoran tes",
};

export default async function LecturerCriticalThinkingTestPage() {
  await requireLecturerAccess();
  const [sheets, codes] = await Promise.all([listTestScoreSheets(), listSubmittedSheetCodes()]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Penyekoran tes berpikir kritis"
        description="Sekor lembar jawaban berkode sebagai penilai. Centang unsur U1–U4 yang terpenuhi pada setiap butir; skor dan kode K dihitung otomatis. Anda hanya melihat skor Anda sendiri agar penyekoran tetap mandiri. Kappa, ICC, dan rekap kelompok dikelola peneliti."
      />

      <div className="flex flex-col gap-10">
        <section aria-label="Naskah soal" className="flex flex-col gap-3">
          <TestPaper set="A" />
          <TestPaper set="B" />
        </section>

        <section aria-labelledby="skor-saya" className="flex flex-col gap-3">
          <h2 id="skor-saya" className="font-heading text-h4 font-semibold">
            Lembar yang sudah Anda sekor
          </h2>
          {sheets.length === 0 ? (
            <EmptyState description="Anda belum menyekor lembar jawaban." />
          ) : (
            <MyTestScores sheets={sheets} />
          )}
        </section>

        <section aria-labelledby="sekor-lembar" className="flex flex-col gap-4 border-t border-border pt-8">
          <h2 id="sekor-lembar" className="font-heading text-h4 font-semibold">
            Sekor lembar jawaban
          </h2>
          <TestScoreForm codes={codes} />
        </section>
      </div>
    </PageContainer>
  );
}
