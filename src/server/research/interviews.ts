/** @format */

import "server-only";

import type { InterviewNoteView } from "@/lib/research/instrument-types";
import { createClient } from "@/lib/supabase/server";

export async function listInterviewNotes(): Promise<InterviewNoteView[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("research_interview_list");
  return (data as unknown as InterviewNoteView[] | null) ?? [];
}
