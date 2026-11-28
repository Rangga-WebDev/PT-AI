/** @format */

import Link from "next/link";

import { AnalyticsCard } from "@/components/cards/insight-cards";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { EmptyState } from "@/components/shared/states/empty-state";
import {
  PURPOSE_LABEL,
  type RaterQueueGroup,
} from "@/lib/research/instrument-types";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const STATUS = {
  todo: { label: "Belum", badge: "draft" },
  draft: { label: "Draf", badge: "in-progress" },
  submitted: { label: "Terkirim", badge: "verified" },
} as const;

export default async function RaterQueuePage() {
  await requireLecturerAccess();

  const supabase = await createClient();
  const { data } = await supabase.rpc("research_rater_queue");
  const groups = (data as unknown as RaterQueueGroup[] | null) ?? [];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Penyekoran tersamar"
        description="Lembar ditampilkan hanya dengan kode. Kelas, kelompok, dan nama mahasiswa sengaja disembunyikan agar skor tidak dipengaruhi pengetahuan tentang perlakuan."
      />

      {groups.length === 0 ? (
        <EmptyState
          title="Belum ada lembar untuk Anda"
          description="Lembar muncul setelah admin menetapkan Anda sebagai penilai dan sesi tes ditutup. Penilai 2 hanya menerima lembar sampel hasil undian."
        />
      ) : (
        <div className="flex flex-col gap-5">
          {groups.map((group) => {
            const done = group.sheets.filter(
              (sheet) => sheet.status === "submitted",
            ).length;
            return (
              <AnalyticsCard
                key={`${group.form}-${group.purpose}-${group.slot}`}
                title={`${PURPOSE_LABEL[group.purpose]} · Perangkat ${group.form} · Penilai ${group.slot}`}
                description={`${done} dari ${group.sheets.length} lembar terkirim.`}
              >
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {group.sheets.map((sheet) => (
                    <li key={sheet.attemptId}>
                      <Link
                        href={`/app/lecturer/scoring/${sheet.attemptId}`}
                        data-slot="rater-sheet-link"
                        className="flex flex-col gap-1 rounded-lg border border-border px-3 py-2 transition-colors hover:bg-surface-active focus-visible:ring-2 focus-visible:ring-ring/60 focus-visible:outline-none"
                      >
                        <span className="font-mono text-sm">
                          {sheet.sheetCode}
                        </span>
                        <StatusBadge status={STATUS[sheet.status].badge}>
                          {STATUS[sheet.status].label}
                        </StatusBadge>
                      </Link>
                    </li>
                  ))}
                </ul>
              </AnalyticsCard>
            );
          })}
        </div>
      )}
    </PageContainer>
  );
}
