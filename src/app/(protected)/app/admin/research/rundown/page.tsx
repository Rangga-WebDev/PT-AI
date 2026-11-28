/** @format */

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { RUNDOWN_TITLE } from "@/content/instruments/field-rundown";
import {
  FieldRundown,
  RUNDOWN_PDF_HREF,
} from "@/features/research/components/field-rundown";
import { requireAdminAccess } from "@/lib/supabase/auth";

export default async function AdminRundownPage() {
  await requireAdminAccess();

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title={RUNDOWN_TITLE}
        description="Jadwal lapangan tanpa kertas: tes, angket, penyekoran, dan wawancara dijalankan di PT-AI."
        actions={
          <a
            href={RUNDOWN_PDF_HREF}
            download
            className="text-sm text-primary underline-offset-4 hover:underline"
          >
            Unduh PDF
          </a>
        }
      />
      <FieldRundown
        links={{
          admin_scoring: {
            href: "/app/admin/research/scoring",
            label: "Penyekoran dan reliabilitas",
          },
          scoring: {
            href: "/app/admin/research/scoring",
            label: "Penyekoran dan reliabilitas",
          },
          admin_interviews: {
            href: "/app/admin/research/interviews",
            label: "Catatan wawancara",
          },
          admin_validation: {
            href: "/app/admin/research/validation",
            label: "Validasi ahli",
          },
        }}
      />
    </PageContainer>
  );
}
