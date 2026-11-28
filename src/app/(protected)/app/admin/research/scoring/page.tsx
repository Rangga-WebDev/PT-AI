/** @format */

import Link from "next/link";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { ScoringAdminSession } from "@/features/research/components/scoring-admin";
import type {
  AdminSessionsView,
  ScoringDetail,
} from "@/lib/research/instrument-types";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export default async function AdminScoringPage() {
  await requireAdminAccess();

  const supabase = await createClient();
  const { data } = await supabase.rpc("research_admin_sessions");
  const view = (data as unknown as AdminSessionsView | null) ?? {
    sessions: [],
    lecturers: [],
  };

  const details = new Map<string, ScoringDetail>();
  await Promise.all(
    view.sessions
      .filter((session) => session.sampleDrawnAt)
      .map(async (session) => {
        const { data: detail } = await supabase.rpc("research_scoring_detail", {
          p_session_id: session.id,
        });
        if (detail) {
          details.set(session.id, detail as unknown as ScoringDetail);
        }
      }),
  );

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Penyekoran dan reliabilitas"
        description="Tetapkan dua penilai per sesi tes, undi sampel skor ganda setelah sesi ditutup, selesaikan selisih butir, lalu finalkan skor."
        actions={
          <Link
            href="/app/admin/research/rundown"
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Rundown lapangan
          </Link>
        }
      />

      {view.sessions.length === 0 ? (
        <EmptyState
          title="Belum ada sesi tes"
          description="Sesi pratest dan pascates dibuat dosen pengampu dari halaman Instrumen pada kelasnya."
        />
      ) : (
        <ul className="flex flex-col divide-y divide-border border-y border-border">
          {view.sessions.map((session) => (
            <ScoringAdminSession
              key={session.id}
              session={session}
              lecturers={view.lecturers}
              detail={details.get(session.id) ?? null}
            />
          ))}
        </ul>
      )}
    </PageContainer>
  );
}
