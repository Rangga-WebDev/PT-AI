/** @format */

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { RUNDOWN_TITLE } from "@/content/instruments/field-rundown";
import {
  FieldRundown,
  RUNDOWN_PDF_HREF,
} from "@/features/research/components/field-rundown";
import { requireLecturerAccess } from "@/lib/supabase/auth";

export default async function LecturerRundownPage() {
  await requireLecturerAccess();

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
          class_instruments: {
            href: "/app/lecturer/classes",
            label: "Buka kelas → Instrumen",
          },
          ptai: { href: "/app/lecturer/classes", label: "Buka kelas" },
          scoring: { href: "/app/lecturer/scoring", label: "Antrean penyekoran" },
          admin_interviews: {
            href: "/app/lecturer/research/interviews",
            label: "Catatan wawancara",
          },
        }}
      />
    </PageContainer>
  );
}
