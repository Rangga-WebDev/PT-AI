/** @format */
import { ResearchFormsPage } from "@/features/research/components/student-research-pages";
import { requireStudentAccess } from "@/lib/supabase/auth";

export const metadata = { title: "Angket mahasiswa" };

export default async function StudentResearchFormsPage() {
  await requireStudentAccess();
  return <ResearchFormsPage audience="student" />;
}