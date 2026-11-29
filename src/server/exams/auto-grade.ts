/** @format */

import "server-only";

import { gradeWithValidator, skillFromPrompt } from "@/lib/assessment/validator-grader";
import { gradeEssay } from "@/lib/exams/essay-grader";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import type { Json } from "@/lib/supabase/types";

/**
 * Agen pemeriksa: menilai lembar yang sudah dikumpulkan dan belum dinilai.
 * Pilihan ganda sudah dinilai database saat pengumpulan; agen ini menilai
 * uraian. Lembar yang sudah dinilai dosen tidak disentuh.
 * Memakai klien service role karena mahasiswa tidak boleh membaca kunci jawaban.
 */
export async function autoGradeExam(examId: string, actorId: string, attemptId?: string): Promise<number> {
  try {
    return await withAuditedAdmin(
      { actorId, action: "exam.auto_grade", subjectTable: "exam_attempts", subjectId: attemptId ?? examId },
      async (admin) => {
        let query = admin
          .from("exam_attempts")
          .select("id, answers")
          .eq("exam_id", examId)
          .not("submitted_at", "is", null)
          .is("graded_by", null);
        if (attemptId) query = query.eq("id", attemptId);
        const { data: attempts } = await query;
        if (!attempts?.length) return 0;

        const { data: questions } = await admin
          .from("exam_questions")
          .select("id, prompt, points, exam_answer_keys(guidance)")
          .eq("exam_id", examId)
          .eq("kind", "uraian");
        const essays = (questions ?? []).map((q) => {
          const key = q.exam_answer_keys as unknown as { guidance: string } | { guidance: string }[] | null;
          const guidance = Array.isArray(key) ? (key[0]?.guidance ?? "") : (key?.guidance ?? "");
          return { id: q.id, prompt: q.prompt, points: Number(q.points), guidance };
        });

        for (const a of attempts) {
          const answers = (a.answers ?? {}) as Record<string, string>;
          const scores: Record<string, number> = {};
          const feedback: Record<string, string> = {};
          for (const q of essays) {
            const answer = answers[q.id] ?? "";
            const g = gradeEssay({ answer, points: q.points, prompt: q.prompt, guidance: q.guidance });
            // Fokus validator (Instrumen 1): 70% unsur keterampilan, 30% cakupan pedoman soal.
            const v = gradeWithValidator({ answer, skill: skillFromPrompt(q.prompt) });
            const ratio = v.blank ? 0 : 0.7 * (v.itemScore / 4) + 0.3 * g.ratio;
            scores[q.id] = Math.round(ratio * q.points * 2) / 2;
            feedback[q.id] = `${v.feedback} ${g.feedback}`;
          }
          await admin
            .from("exam_attempts")
            .update({
              essay_scores: scores as unknown as Json,
              essay_feedback: feedback as unknown as Json,
              graded_by: "agen",
              graded_at: new Date().toISOString(),
              updated_at: new Date().toISOString(),
            })
            .eq("id", a.id)
            .is("graded_by", null);
        }
        return attempts.length;
      },
    );
  } catch (error) {
    console.error("[exams] auto-grade", { examId, message: error instanceof Error ? error.message : "unknown" });
    return 0;
  }
}
