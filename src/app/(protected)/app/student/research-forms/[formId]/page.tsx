/** @format */
import { ResearchFormPage } from "@/features/research/components/student-research-pages";
import { requireStudentAccess } from "@/lib/supabase/auth";

export const metadata = { title: "Isi angket mahasiswa" };

export default async function StudentResearchFormPage({ params }: { params: Promise<{ formId: string }> }) {
  await requireStudentAccess();
  return <ResearchFormPage audience="student" formId={(await params).formId} />;
}