/** @format */
import { ResearchFormsPage } from "@/features/research/components/student-research-pages";
import { requireLecturerAccess } from "@/lib/supabase/auth";

export const metadata = { title: "Angket dosen" };
export default async function LecturerResearchFormsPage() {
  await requireLecturerAccess();
  return <ResearchFormsPage audience="lecturer" />;
}