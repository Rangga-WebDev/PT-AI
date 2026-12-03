/** @format */
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { StudentResearchBuilder } from "@/features/research/components/student-research-builder";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { researchContext } from "@/server/repositories/student-research-forms";

export const metadata = { title: "Draft kuesioner mahasiswa" };
export default async function NewStudentResearchFormPage() {
  await requireAdminAccess();
  await researchContext("admin");
  return <PageContainer>
    <Link href="/app/admin/research-forms" className="mb-6 inline-block text-sm underline underline-offset-4">Semua formulir</Link>
    <PageHeader eyebrow="Penelitian" title="Susun draft kuesioner" description="Draft tidak terlihat oleh mahasiswa. Publikasi dilakukan terpisah setelah isi diperiksa." />
    <div className="max-w-3xl"><StudentResearchBuilder /></div>
  </PageContainer>;
}