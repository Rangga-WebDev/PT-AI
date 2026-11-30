/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { LecturerAgentLauncher } from "@/features/agents/components/lecturer-agent-launcher";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { providerMode } from "@/server/ai/provider";
import { listClassesForLecturer } from "@/server/repositories/classes";

export const metadata: Metadata = { title: "Pusat Agen AI dosen" };

export default async function LecturerAgentsPage() {
  const user = await requireLecturerAccess();
  const classes = await listClassesForLecturer(user.id);
  return <PageContainer>
    <PageHeader title="Pusat Agen AI" eyebrow="Perkakas dosen" description="Pilih kelas, lalu gunakan agen atau alat mandiri. Tidak ada jaminan layanan eksternal tersedia tanpa batas; draf dan penilaian tetap perlu ditinjau." />
    <LecturerAgentLauncher classes={classes} mode={providerMode()} />
  </PageContainer>;
}