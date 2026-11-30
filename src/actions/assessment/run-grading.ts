/** @format */

"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";

import { runClassGrading, type ClassGradingResult } from "@/server/exams/auto-grade";
import { requireLecturerOfClass } from "@/lib/supabase/auth";

const inputSchema = z.object({
  classId: z.string().uuid(), acknowledged: z.literal(true),
  cursors: z.object({ assessmentAfterAttemptId: z.string().uuid().optional(), examAfterAttemptId: z.string().uuid().optional() }).strict().optional(),
}).strict();

export async function runGradingAction(input: unknown): Promise<{result: ClassGradingResult} | {error: string}> {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return {error:"Pilih kelas dan setujui bahwa hasil agen merupakan estimasi yang perlu ditinjau."};
  try {
    const {classId, cursors} = parsed.data;
    await requireLecturerOfClass(classId);
    const result = await runClassGrading(classId, {
      ...(cursors?.assessmentAfterAttemptId ? {assessmentAfterAttemptId:cursors.assessmentAfterAttemptId} : {}),
      ...(cursors?.examAfterAttemptId ? {examAfterAttemptId:cursors.examAfterAttemptId} : {}),
    });
    // Partial confirmed writes must be visible even if a later operation fails.
    revalidatePath(`/app/lecturer/classes/${classId}`, "layout");
    revalidatePath("/app/lecturer/review");
    revalidatePath("/app/lecturer/dashboard");
    revalidatePath("/app/student", "layout");
    return {result};
  } catch {
    return {error:"Pemrosesan tidak berhasil atau kelas tidak dapat diakses. Nilai yang sudah tersimpan tidak dihapus."};
  }
}