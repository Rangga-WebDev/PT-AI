/** @format */
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { StudentResearchResponseDetail } from "@/features/research/components/student-research-response-detail";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { getSubmittedResearchResponse, researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Detail kiriman angket" };
export default async function StudentResearchSubmissionDetailPage({ params }: { params: Promise<{ responseId: string }> }) {
  await requireAdminAccess();
  const { responseId } = await params;
  if (!z.string().uuid().safeParse(responseId).success) notFound();
  const response = await getSubmittedResearchResponse(await researchContext("admin"), responseId);
  if (!response) notFound();
  return <PageContainer>
    <Link href="/app/admin/research-forms/submissions" className="mb-6 inline-block text-sm underline underline-offset-4">Semua kiriman</Link>
    <PageHeader eyebrow={`Kiriman ${response.form_snapshot.audience === "lecturer" ? "dosen" : "mahasiswa"} · ${response.withdrawn_at ? "persetujuan ditarik" : "final"} · identitas terbatas admin`} title={response.form_snapshot.title} description="Salinan pertanyaan, identitas, afiliasi, dan seluruh jawaban saat pengiriman. Data tidak dapat disunting. Kiriman dengan persetujuan ditarik tidak disertakan pada ekspor berikutnya." />
    <div className="max-w-3xl"><StudentResearchResponseDetail response={response} /></div>
  </PageContainer>;
}