/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { CtStartForm } from "@/features/research/components/ct-start-form";
import { CtTestRunner } from "@/features/research/components/ct-test-runner";
import { OwnCtScores } from "@/features/research/components/own-ct-scores";
import { TEST_SETS } from "@/lib/research/critical-thinking-test";
import { requireStudentAccess } from "@/lib/supabase/auth";
import { listClassesForStudent } from "@/server/repositories/classes";
import { getOwnCtScores, getOwnCtSheets } from "@/server/repositories/research-recap";

export const metadata: Metadata = { title: "Tes berpikir kritis" };
export const dynamic = "force-dynamic";

export default async function StudentCtTestPage() {
  const user = await requireStudentAccess();
  const [{ openSet, sheets }, classes, scores] = await Promise.all([
    getOwnCtSheets(user.id),
    listClassesForStudent(user.id),
    getOwnCtScores().catch(() => []),
  ]);
  // Uji coba terbatas (AB): kedua perangkat dikerjakan berurutan; urutan diatur server.
  const inScope = openSet === "AB" ? sheets : sheets.filter((s) => s.testSet === openSet);
  const current = inScope.find((s) => !s.submittedAt);
  const finished = openSet === "AB" ? inScope.filter((s) => s.submittedAt).length >= 2 : inScope.some((s) => s.submittedAt);
  const startLabel =
    openSet === "AB"
      ? inScope.length === 0
        ? "Mulai uji coba terbatas (lembar pertama)"
        : "Lanjut ke lembar kedua"
      : openSet
        ? `Mulai ${TEST_SETS[openSet].label}`
        : "";

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian · Instrumen 1"
        title="Tes kemampuan berpikir kritis"
        description="Tes uraian 12 butir. Lembar Anda diberi kode acak; penilai hanya melihat kode, bukan nama Anda."
      />
      <div className="flex flex-col gap-6">
        <OwnCtScores scores={scores} />
        {sheets.filter((s) => s.submittedAt).map((s) => (
          <p key={s.id} className="text-sm text-muted-foreground">
            {TEST_SETS[s.testSet].label} sudah dikumpulkan · kode <span className="font-mono">{s.sheetCode}</span>
          </p>
        ))}

        {!openSet ? (
          <p className="border-y border-border py-6 text-sm">Tes belum dibuka. Admin dapat membukanya pada menu Tes berpikir kritis.</p>
        ) : finished ? null : current ? (
          <CtTestRunner id={current.id} sheetCode={current.sheetCode} testSet={current.testSet} initialAnswers={current.answers} />
        ) : (
          <CtStartForm label={startLabel} classes={classes.map((c) => ({ id: c.id, name: c.name, courseName: c.courseName }))} />
        )}
      </div>
    </PageContainer>
  );
}
