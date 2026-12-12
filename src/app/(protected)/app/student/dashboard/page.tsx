/** @format */

import type { Metadata } from "next";
import Link from "next/link";

import { EvidenceCard } from "@/components/cards/evidence-cards";
import { AnalyticsCard, DimensionBars } from "@/components/cards/insight-cards";
import { HeroLearningCard } from "@/components/cards/learning-cards";
import { LockedCard } from "@/components/cards/pathway-cards";
import { BentoGrid } from "@/components/layout/bento-grid";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { buttonVariants } from "@/components/ui/button";
import { ProposalQuestionnaireDashboard } from "@/features/research/components/proposal-questionnaire-dashboard";
import { OwnCtScores } from "@/features/research/components/own-ct-scores";
import { summarizeDimensions } from "@/lib/analytics/aggregate";
import { formatGrade } from "@/lib/grades/recap";
import { requireStudentAccess } from "@/lib/supabase/auth";
import { listDimensionMeasurements } from "@/server/repositories/analytics";
import { listStudentUnits } from "@/server/repositories/content";
import { listStudentGrades } from "@/server/repositories/grades";
import { listPendingSourcesForStudent } from "@/server/repositories/sources";
import { getOwnCtScores } from "@/server/repositories/research-recap";

export const metadata: Metadata = {
  title: "Dashboard mahasiswa",
};

function fmtScore(n: number) {
  return formatGrade(n);
}

export default async function StudentDashboardPage() {
  const user = await requireStudentAccess();

  const [units, pendingSources, measurements, grades, ctScores] = await Promise.all([
    listStudentUnits(undefined, 64),
    listPendingSourcesForStudent(user.id),
    listDimensionMeasurements(user.id),
    listStudentGrades(user.id),
    getOwnCtScores().catch(() => []),
  ]);
  const activeUnit = units[0] ?? null;
  const dimensions = summarizeDimensions(measurements);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Beranda"
        title="Lanjutkan belajar"
        description="Baca kasus, susun argumen, periksa bukti, lalu revisi berdasarkan alasan."
        actions={
          <Link
            href="/app/student/classes"
            className={buttonVariants({ variant: "outline" })}
          >
            Kelas saya
          </Link>
        }
      />

      <div className="flex flex-col gap-5">
        <BentoGrid>
          {activeUnit ? (
            <HeroLearningCard
              className="md:col-span-8 lg:col-span-7"
              moduleTitle={activeUnit.moduleTitle}
              unitTitle={activeUnit.title}
              stageTitle="Interpretasi"
              stageFocus={activeUnit.objective}
              dueLabel={
                activeUnit.caseTitle
                  ? `Kasus: ${activeUnit.caseTitle}`
                  : "Kasus belum tersedia"
              }
              progressPercent={0}
              href={`/app/student/learn/${activeUnit.id}`}
            />
          ) : (
            <LockedCard
              className="md:col-span-8 lg:col-span-7"
              title="Belum ada unit pembelajaran"
              reason="Unit akan muncul setelah dosen menerbitkannya pada kelas yang Anda ikuti."
            />
          )}

          <AnalyticsCard
            className="md:col-span-4 lg:col-span-5"
            title="Enam dimensi berpikir kritis"
            description="Berdasarkan penilaian rubrik oleh dosen."
          >
            {dimensions.length === 0 ? (
              <EmptyState description="Belum ada pengukuran. Skor muncul setelah dosen menilai respons Anda dengan rubrik." />
            ) : (
              <DimensionBars items={dimensions} />
            )}
          </AnalyticsCard>

          {pendingSources.slice(0, 2).map((source) => (
            <EvidenceCard
              key={source.sourceId}
              className="md:col-span-4 lg:col-span-6"
              item={{
                id: source.sourceId,
                title: source.title,
                publisher: source.publisher,
                sourceType: source.sourceType,
                isRequired: source.isRequired,
                isVerified: false,
              }}
              href={`/app/student/sources/${source.sourceId}?activity=${source.activityId}`}
            />
          ))}
        </BentoGrid>

        <section aria-labelledby="instrumen-mahasiswa" className="space-y-3 border-y border-border py-5">
          <h2 id="instrumen-mahasiswa" className="font-heading text-h4 font-semibold">Instrumen mahasiswa</h2>
          <ProposalQuestionnaireDashboard audience="student" />
          {ctScores.length > 0 ? (
            <div className="space-y-2 pt-2">
              <h3 className="text-sm font-semibold">Nilai tes berpikir kritis</h3>
              <OwnCtScores scores={ctScores} />
            </div>
          ) : null}
          <div className="flex flex-col items-start gap-3 text-sm sm:flex-row sm:gap-6">
            <Link href="/app/student/critical-thinking-test" className="underline underline-offset-4">Tes berpikir kritis · Instrumen 1</Link>
          </div>
        </section>

        <section aria-labelledby="nilai-saya" className="flex flex-col gap-3 pt-4">
          <div className="flex items-baseline justify-between gap-3">
            <h2 id="nilai-saya" className="font-heading text-h4 font-semibold">
              Nilai saya
            </h2>
            <Link href="/app/student/grades" className="text-sm font-medium underline underline-offset-4">Lihat semua nilai & rekap per tugas</Link>
          </div>
          <p className="text-xs text-muted-foreground">12 nilai lengkap terbaru. Rekap lengkap juga menampilkan tugas yang belum dikerjakan atau belum selesai dinilai.</p>
          {grades.length === 0 ? (
            <EmptyState description="Belum ada nilai. Nilai muncul begitu tugas, ujian, atau respons PINTARA Anda dinilai." />
          ) : (
            <ul className="flex flex-col border-t border-border">
              {grades.map((g) => (
                <li key={g.key} className="border-b border-border">
                  <Link
                    href={g.href}
                    className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1 py-3 hover:bg-surface-active focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <span className="flex min-w-0 flex-col">
                      <span className="text-sm">
                        {user.fullName} mendapatkan nilai{" "}
                        <span className="font-semibold tabular-nums">{fmtScore(g.score)}</span>
                        {g.max ? <span className="text-muted-foreground"> / {fmtScore(g.max)}</span> : null} di {g.kind.toLowerCase()} “{g.title}”
                      </span>
                      <span className="text-xs text-muted-foreground">
                        {g.kind}
                        {g.context ? ` · ${g.context}` : ""} · dinilai {g.gradedBy}
                      </span>
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
