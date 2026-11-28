/** @format */

import { AnalyticsCard } from "@/components/cards/insight-cards";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { InterviewNotes } from "@/features/research/components/interview-notes";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { listClassesForLecturer } from "@/server/repositories/classes";
import { listInterviewNotes } from "@/server/research/interviews";

export default async function LecturerInterviewsPage() {
  const user = await requireLecturerAccess();
  const [classes, notes] = await Promise.all([
    listClassesForLecturer(user.id),
    listInterviewNotes(),
  ]);

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Catatan wawancara"
        description="Pedoman wawancara singkat (hari 2) dan akhir (hari 3) diisi langsung di sini, tanpa lembar kertas."
      />
      <AnalyticsCard title="Wawancara dosen pengampu">
        {classes.length === 0 ? (
          <EmptyState title="Belum ada kelas yang Anda ampu" />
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
