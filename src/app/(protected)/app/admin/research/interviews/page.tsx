/** @format */

import { AnalyticsCard } from "@/components/cards/insight-cards";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { InterviewNotes } from "@/features/research/components/interview-notes";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listClassesForAdmin } from "@/server/repositories/classes";
import { listInterviewNotes } from "@/server/research/interviews";

export default async function AdminInterviewsPage() {
  await requireAdminAccess();
  const [classes, notes] = await Promise.all([
    listClassesForAdmin(),
    listInterviewNotes(),
  ]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Catatan wawancara"
        description="Semua catatan wawancara dosen pengampu. Catatan hanya dapat diubah oleh pewawancaranya."
      />
      <AnalyticsCard title="Wawancara dosen pengampu">
        {classes.length === 0 ? (
          <EmptyState title="Belum ada kelas" />
        ) : (
          <InterviewNotes
            classes={classes.map((item) => ({
              id: item.id,
              label: `${item.code} · ${item.name}`,
            }))}
            notes={notes}
          />
        )}
      </AnalyticsCard>
    </PageContainer>
  );
}
