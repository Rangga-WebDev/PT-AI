/** @format */
import { ResearchFormPage } from "@/features/research/components/student-research-pages";
import { requireLecturerAccess } from "@/lib/supabase/auth";

export const metadata = { title: "Isi angket dosen" };
export default async function LecturerResearchFormPage({ params }: { params: Promise<{ formId: string }> }) {
  await requireLecturerAccess();
  return <ResearchFormPage audience="lecturer" formId={(await params).formId} />;
}