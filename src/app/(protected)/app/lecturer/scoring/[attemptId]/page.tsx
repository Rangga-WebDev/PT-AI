/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ScoringSheet } from "@/features/research/components/scoring-sheet";
import {
  PURPOSE_LABEL,
  type RaterSheetView,
} from "@/lib/research/instrument-types";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default async function RaterSheetPage({
  params,
}: PageProps<"/app/lecturer/scoring/[attemptId]">) {
  const { attemptId } = await params;

  await requireLecturerAccess();

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("research_rater_sheet", {
    p_attempt_id: attemptId,
  });
  const sheet = data as unknown as RaterSheetView | null;

  // Bukan penilai lembar ini atau sesi sudah difinalkan.
  if (error || !sheet) notFound();

  return (
    <PageContainer>
      <PageHeader
        eyebrow={`${PURPOSE_LABEL[sheet.purpose]} · Perangkat ${sheet.form} · Penilai ${sheet.slot}`}
        title={`Lembar ${sheet.sheetCode}`}
        description="Tandai unsur yang terpenuhi pada setiap butir. Skor dihitung otomatis dengan tabel konversi dan aturan kode K."
        actions={
          <Link
            href="/app/lecturer/scoring"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Kembali ke antrean
          </Link>
        }
      />
      <ScoringSheet sheet={sheet} />
    </PageContainer>
  );
}
