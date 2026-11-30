/** @format */

import "server-only";

import { z } from "zod";

import { gradeWithValidator, skillFromPrompt } from "@/lib/assessment/validator-grader";
import { gradeEssay } from "@/lib/exams/essay-grader";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import {
  autoAssessAttemptsDetailed,
  GRADING_BATCH_LIMIT,
  HEURISTIC_GRADING_LABEL,
  type GradingBatchResult,
} from "@/server/assessment/auto-assess";

/** Compatibility API; deterministic heuristic estimates, NOT trained AI. */
export async function autoGradeExam(examId: string, actorId: string, attemptId?: string): Promise<number> {
  return (await autoGradeExamDetailed(examId, actorId, attemptId)).graded;
}

/** A single submitted student attempt or at most 50 attempts for an assigned lecturer. */
export async function autoGradeExamDetailed(
  examId: string,
  actorId: string,
  attemptId?: string,
): Promise<GradingBatchResult> {
  return gradeExamBatch(actorId, { examId, attemptId });
}

export type ClassGradingCursors = { assessmentAfterAttemptId?: string; examAfterAttemptId?: string };
export type ClassGradingResult = {
  ok: boolean;
  assessment: GradingBatchResult;
  /** Not started if authorization or the assessment batch failed. */
  exams: GradingBatchResult | null;
};

/**
 * For an explicit lecturer run-grading action, never a render-time backfill.
 * Derives the actor from the session; at most 50 baselines + 50 exam attempts.
 * Pass each batch's nextCursor to continue; errors retain confirmed partial counts.
 * AiProvider/fake mode is not involved in either heuristic grader.
 */
export async function runClassGrading(
  classId: string,
  cursors: ClassGradingCursors = {},
): Promise<ClassGradingResult> {
  let assessment = emptyResult();
  try {
    const user = await getCurrentUser();
    if (!user || !user.roles.includes("lecturer")) {
      assessment.error = user ? "forbidden" : "unauthenticated";
      return { ok: false, assessment, exams: null };
    }
    const parsed = z.object({
      assessmentAfterAttemptId: z.string().uuid().optional(),
      examAfterAttemptId: z.string().uuid().optional(),
    }).strict().safeParse(cursors);
    if (!parsed.success || !z.string().uuid().safeParse(classId).success) {
      return { ok: false, assessment: { ...assessment, error: "invalid_request" }, exams: null };
    }
    assessment = await autoAssessAttemptsDetailed(user.id, {
      classId,
      ...(cursors.assessmentAfterAttemptId ? { afterAttemptId: cursors.assessmentAfterAttemptId } : {}),
    });
    if (!assessment.ok) return { ok: false, assessment, exams: null };
    const exams = await gradeExamBatch(user.id, { classId, afterAttemptId: cursors.examAfterAttemptId });
    return { ok: exams.ok, assessment, exams };
  } catch {
    return { ok: false, assessment: { ...assessment, error: "read_failed" }, exams: null };
  }
}

function emptyResult(): GradingBatchResult {
  return {
    ok: false, method: "heuristic_estimate", examined: 0, graded: 0, skipped: 0,
    hasMore: false, nextCursor: null, error: null,
  };
}

const batchSchema = z.object({
  examId: z.string().uuid().optional(),
  classId: z.string().uuid().optional(),
  attemptId: z.string().uuid().optional(),
  afterAttemptId: z.string().uuid().optional(),
}).strict().refine((f) => Boolean(f.examId || f.classId) && !(f.attemptId && f.afterAttemptId));

type ExamAttempt = {
  id: string;
  exam_id: string;
  student_id: string;
  answers: Json;
  essay_scores: Json;
  essay_feedback: Json;
  graded_by: string | null;
  graded_at: string | null;
  updated_at: string;
};

const emptyObject = (value: Json) => value !== null && typeof value === "object" && !Array.isArray(value) && Object.keys(value).length === 0;

async function gradeExamBatch(
  actorId: string,
  filter: z.infer<typeof batchSchema>,
): Promise<GradingBatchResult> {
  const result = emptyResult();
  let failure: GradingBatchResult["error"] = "read_failed";
  try {
    const user = await getCurrentUser();
    if (!user) return { ...result, error: "unauthenticated" };
    if (actorId !== user.id || !user.organizationId || user.mustChangePassword) return { ...result, error: "forbidden" };
    if (!batchSchema.safeParse(filter).success) return { ...result, error: "invalid_request" };
    result.nextCursor = filter.afterAttemptId ?? null;
    const lecturer = user.roles.includes("lecturer");
    if (!lecturer && (!user.roles.includes("student") || !filter.examId || !filter.attemptId)) return { ...result, error: "forbidden" };

    const session = await createClient();
    const membership = lecturer ? "class_lecturers!inner(lecturer_id)" : "enrollments!inner(student_id, status)";
    const memberColumn = lecturer ? "class_lecturers.lecturer_id" : "enrollments.student_id";
    const classSelect = `courses!inner(organization_id), ${membership}`;
    // Validate the requested exam/class through the session, BEFORE service role.
    const prefix = filter.examId ? "classes." : "";
    let scope = filter.examId
      ? session.from("exams").select(`id, classes!inner(${classSelect})`).eq("id", filter.examId)
      : session.from("classes").select(`id, ${classSelect}`).eq("id", filter.classId!);
    scope = scope.eq(`${prefix}courses.organization_id`, user.organizationId)
      .eq(`${prefix}${memberColumn}`, user.id).is(`${prefix}deleted_at`, null);
    if (!lecturer) scope = scope.eq(`${prefix}enrollments.status`, "active");
    const { data: allowed, error: scopeError } = await scope.maybeSingle();
    if (scopeError) throw new Error("scope read failed");
    if (!allowed) return { ...result, error: "forbidden" };

    let query = session.from("exam_attempts")
      .select(`id, exam_id, student_id, answers, essay_scores, essay_feedback, graded_by, graded_at, updated_at,
        exams!inner(class_id, classes!inner(${classSelect}))`)
      .not("submitted_at", "is", null)
      .eq("exams.classes.courses.organization_id", user.organizationId)
      .eq(`exams.classes.${memberColumn}`, user.id).is("exams.classes.deleted_at", null)
      .order("id", { ascending: true }).limit(GRADING_BATCH_LIMIT);
    if (filter.examId) query = query.eq("exam_id", filter.examId);
    if (filter.classId) query = query.eq("exams.class_id", filter.classId);
    if (filter.attemptId) query = query.eq("id", filter.attemptId);
    else query = query.is("graded_by", null).is("graded_at", null).eq("essay_scores", "{}").eq("essay_feedback", "{}");
    if (filter.afterAttemptId) query = query.gt("id", filter.afterAttemptId);
    if (!lecturer) query = query.eq("student_id", user.id).eq("exams.classes.enrollments.status", "active");
    const { data, error } = await query;
    if (error || !data) throw new Error("attempt read failed");
    const attempts = data as unknown as ExamAttempt[];
    result.examined = attempts.length;
    result.hasMore = attempts.length === GRADING_BATCH_LIMIT;
    if (!attempts.length) return { ...result, ok: !filter.attemptId, error: filter.attemptId ? "forbidden" : null };
    const pending = attempts.filter((a) => a.graded_by === null && a.graded_at === null && emptyObject(a.essay_scores) && emptyObject(a.essay_feedback));
    if (!pending.length) return { ...result, ok: true, skipped: attempts.length, nextCursor: attempts.at(-1)!.id };

    await withAuditedAdmin(
      { actorId: user.id, action: "exam.auto_grade", subjectTable: "exam_attempts", subjectId: filter.attemptId ?? filter.examId ?? filter.classId },
      async (admin) => {
        const { data: questions, error, count } = await admin
          .from("exam_questions")
          .select("id, exam_id, prompt, points, exam_answer_keys(guidance)", { count: "exact" })
          .in("exam_id", [...new Set(pending.map((a) => a.exam_id))])
          .eq("kind", "uraian");
        // Detect both read failures and server row-cap truncation; never fill gaps with {}.
        if (error || !questions || count !== questions.length) throw new Error("question read incomplete");
        failure = "invalid_grading_data";
        const essays = questions.map((q) => {
          const key = q.exam_answer_keys as unknown as { guidance: string } | { guidance: string }[] | null;
          const guidance = Array.isArray(key) ? key[0]?.guidance : key?.guidance;
          const points = Number(q.points);
          if (typeof guidance !== "string" || typeof q.prompt !== "string" || !Number.isFinite(points) || points <= 0) throw new Error("incomplete question");
          return { id: q.id, examId: q.exam_id, prompt: q.prompt, points, guidance };
        });

        for (const a of attempts) {
          const ownEssays = essays.filter((q) => q.examId === a.exam_id);
          if (!pending.includes(a) || !ownEssays.length) {
            result.skipped++;
            result.nextCursor = a.id;
            continue;
          }
          failure = "invalid_grading_data";
          const answers = z.record(z.string(), z.string()).parse(a.answers);
          const scores: Record<string, number> = {};
          const feedback: Record<string, string> = {};
          for (const q of ownEssays) {
            const answer = answers[q.id] ?? "";
            const g = gradeEssay({ answer, points: q.points, prompt: q.prompt, guidance: q.guidance });
            // Fokus validator (Instrumen 1): 70% unsur keterampilan, 30% cakupan pedoman soal.
            const v = gradeWithValidator({ answer, skill: skillFromPrompt(q.prompt) });
            const ratio = v.blank ? 0 : 0.7 * (v.itemScore / 4) + 0.3 * g.ratio;
            if (!Number.isFinite(ratio) || ratio < 0 || ratio > 1) throw new Error("invalid score");
            scores[q.id] = Math.round(ratio * q.points * 2) / 2;
            feedback[q.id] = `${HEURISTIC_GRADING_LABEL} ${v.feedback} ${g.feedback}`;
          }
          failure = "write_failed";
          const now = new Date().toISOString();
          const { data: written, error: writeError } = await admin
            .from("exam_attempts")
            .update({
              essay_scores: scores as unknown as Json,
              essay_feedback: feedback as unknown as Json,
              // Preserve the existing storage enum; the UI/feedback labels it an estimate.
              graded_by: "agen",
              graded_at: now,
              updated_at: now,
            })
            .eq("id", a.id)
            .eq("exam_id", a.exam_id).eq("student_id", a.student_id)
            .not("submitted_at", "is", null).eq("updated_at", a.updated_at)
            .is("graded_by", null).is("graded_at", null)
            .eq("essay_scores", "{}").eq("essay_feedback", "{}")
            .select("id");
          if (writeError || !written || written.length > 1) throw new Error("grade write failed");
          if (written.length === 1) result.graded++;
          else result.skipped++; // A concurrent grade/update won the conditional write.
          result.nextCursor = a.id;
        }
      },
    );
    return { ...result, ok: true };
  } catch {
    console.error("[exams] auto-grade", { code: failure });
    return { ...result, error: failure, hasMore: result.hasMore || result.examined > result.graded + result.skipped };
  }
}
