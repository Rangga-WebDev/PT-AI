/** @format */

import "server-only";

import { z } from "zod";

import { proposeOutcome } from "@/lib/assessment/bulk-review";
import { scoreRubric, type ScorableCriterion } from "@/lib/assessment/rubric-scoring";
import type { CtDimension } from "@/lib/constants/stages";
import { gradeWithValidator, skillFromKey, skillFromPrompt } from "@/lib/assessment/validator-grader";
import { gradeOpenResponse } from "@/lib/exams/essay-grader";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { getCurrentUser } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

const DEFAULT_THRESHOLD = 70;
export const GRADING_BATCH_LIMIT = 50;
export const HEURISTIC_GRADING_LABEL = "Estimasi heuristik; bukan AI terlatih.";

export type GradingBatchResult = {
  ok: boolean;
  method: "heuristic_estimate";
  examined: number;
  /** Only writes confirmed by RETURNING are counted. */
  graded: number;
  skipped: number;
  /** Conservative: a full page may have more work, not an exact backlog count. */
  hasMore: boolean;
  /** Last successfully handled attempt; reuse only with the same scope. */
  nextCursor: string | null;
  error: "unauthenticated" | "forbidden" | "invalid_request" | "read_failed" | "write_failed" | "invalid_grading_data" | null;
};

export type AutoAssessmentFilter = { attemptId?: string; classId?: string; afterAttemptId?: string };
const filterSchema = z.object({
  attemptId: z.string().uuid().optional(),
  classId: z.string().uuid().optional(),
  afterAttemptId: z.string().uuid().optional(),
}).strict();

type AttemptRow = {
  id: string;
  activity_id: string;
  student_id: string;
  content: string;
  submitted_at: string;
  activities: {
    prompt: string;
    learning_stages: { stage_key: string } | null;
    rubric_id: string | null;
    mastery_threshold: number | null;
    rubrics: {
      rubric_criteria: {
        id: string;
        description: string;
        dimension: CtDimension;
        weight: number;
        rubric_levels: { score: number; descriptor: string }[];
      }[];
    } | null;
  };
};

/**
 * Compatibility API. The score is a deterministic heuristic estimate, not
 * trained AI; AiProvider/fake mode is not used. Prefer the detailed API in actions.
 */
export async function autoAssessAttempts(
  actorId: string,
  filter: { attemptId?: string; classId?: string },
): Promise<number> {
  return (await autoAssessAttemptsDetailed(actorId, filter)).graded;
}

/** One bounded page, authorized using the server session before service role. */
export async function autoAssessAttemptsDetailed(
  actorId: string,
  filter: AutoAssessmentFilter,
): Promise<GradingBatchResult> {
  const result: GradingBatchResult = {
    ok: false, method: "heuristic_estimate", examined: 0, graded: 0, skipped: 0,
    hasMore: false, nextCursor: null, error: null,
  };
  let failure: GradingBatchResult["error"] = "read_failed";
  try {
    const user = await getCurrentUser();
    if (!user) return { ...result, error: "unauthenticated" };
    if (actorId !== user.id || !user.organizationId || user.mustChangePassword) return { ...result, error: "forbidden" };
    const parsed = filterSchema.safeParse(filter);
    if (!parsed.success || (filter.attemptId && filter.afterAttemptId)) return { ...result, error: "invalid_request" };
    result.nextCursor = filter.afterAttemptId ?? null;
    const lecturer = user.roles.includes("lecturer");
    if (!lecturer && (!user.roles.includes("student") || !filter.attemptId)) return { ...result, error: "forbidden" };

    const session = await createClient();
    const membership = lecturer ? "class_lecturers!inner(lecturer_id)" : "enrollments!inner(student_id, status)";
    const memberColumn = lecturer ? "class_lecturers.lecturer_id" : "enrollments.student_id";
    // No admin bypass, including users with both admin and lecturer roles.
    if (filter.classId) {
      let scope = session.from("classes")
        .select(`id, courses!inner(organization_id), ${membership}`)
        .eq("id", filter.classId).eq("courses.organization_id", user.organizationId)
        .eq(memberColumn, user.id).is("deleted_at", null);
      if (!lecturer) scope = scope.eq("enrollments.status", "active");
      const { data, error } = await scope.maybeSingle();
      if (error) throw new Error("class read failed");
      if (!data) return { ...result, error: "forbidden" };
    }

    const classPath = "activities.learning_stages.learning_units.modules.classes";
    let query = session.from("attempts").select(
      `id, activity_id, student_id, content, submitted_at,
       activities!inner(
         prompt, rubric_id, mastery_threshold,
         rubrics(rubric_criteria(id, description, dimension, weight, rubric_levels(score, descriptor))),
         learning_stages!inner(stage_key, learning_units!inner(modules!inner(
           class_id, classes!inner(courses!inner(organization_id), ${membership})
         )))
       )`,
    ).eq("is_baseline", true).not("submitted_at", "is", null)
      .eq(`${classPath}.courses.organization_id`, user.organizationId)
      .eq(`${classPath}.${memberColumn}`, user.id)
      .is(`${classPath}.deleted_at`, null)
      .order("id", { ascending: true }).limit(GRADING_BATCH_LIMIT);
    if (filter.attemptId) query = query.eq("id", filter.attemptId);
    if (filter.classId) query = query.eq("activities.learning_stages.learning_units.modules.class_id", filter.classId);
    if (filter.afterAttemptId) query = query.gt("id", filter.afterAttemptId);
    if (!lecturer) query = query.eq("student_id", user.id).eq(`${classPath}.enrollments.status`, "active");
    const { data, error } = await query;
    if (error || !data) throw new Error("attempt read failed");
    const attempts = data as unknown as AttemptRow[];
    result.examined = attempts.length;
    result.hasMore = attempts.length === GRADING_BATCH_LIMIT;
    if (!attempts.length) return { ...result, ok: !filter.attemptId, error: filter.attemptId ? "forbidden" : null };

    await withAuditedAdmin(
      { actorId: user.id, action: "mastery.auto_assess", subjectTable: "mastery_results", subjectId: filter.attemptId ?? filter.classId },
      async (admin) => {
        const hasDecision = async (a: AttemptRow) => {
          failure = "read_failed";
          const { data, error } = await admin.from("mastery_results").select("id")
            .eq("activity_id", a.activity_id).eq("student_id", a.student_id).limit(1);
          if (error || !data) throw new Error("decision read failed");
          // Preserve ALL existing decisions, including non-final lecturer scores.
          return data.length > 0;
        };
        for (const a of attempts) {
          if (await hasDecision(a)) {
            result.skipped++;
            result.nextCursor = a.id;
            continue;
          }
          failure = "invalid_grading_data";
          const criteria = a.activities.rubrics?.rubric_criteria ?? [];
          if (a.activities.rubric_id && !criteria.length) throw new Error("missing rubric");
          const guidance = criteria.length
            ? criteria
                .map((c, i) => {
                  const top = [...c.rubric_levels].sort((x, y) => Number(y.score) - Number(x.score))[0];
                  return `${i + 1}. ${c.description}${top ? ` ${top.descriptor}` : ""}`;
                })
                .join("\n")
            : "1. Menjawab pertanyaan secara langsung.\n2. Memberi alasan yang didukung bukti.\n3. Memberi contoh nyata.\n4. Menyimpulkan secara konsisten.";
          const overall = gradeOpenResponse({ answer: a.content, prompt: a.activities.prompt, guidance });

          // Fokus penilaian: unsur U1–U4 Instrumen 1 (validator) untuk keterampilan tahap ini,
          // ditambah relevansi isi jawaban terhadap soal.
          const skill = skillFromKey(a.activities.learning_stages?.stage_key) ?? skillFromPrompt(a.activities.prompt);
          const validator = gradeWithValidator({ answer: a.content, skill });
          let score = Math.round(0.75 * validator.percent + 0.25 * overall.ratio * 100);
          const criteriaScores: Record<string, number> = {};
          if (criteria.length) {
            const scorable: ScorableCriterion[] = criteria.map((c) => ({
              id: c.id,
              dimension: c.dimension,
              weight: Number(c.weight),
              levels: c.rubric_levels.map((l) => ({ score: Number(l.score) })),
            }));
            for (const c of criteria) {
              const dimSkill = skillFromKey(c.dimension) ?? skill;
              const per = dimSkill === skill ? validator : gradeWithValidator({ answer: a.content, skill: dimSkill });
              const ratio = per.blank ? 0 : 0.75 * (per.itemScore / 4) + 0.25 * overall.ratio;
              const levels = [...c.rubric_levels].map((l) => Number(l.score)).sort((x, y) => x - y);
              criteriaScores[c.id] = levels[Math.min(levels.length - 1, Math.round(ratio * (levels.length - 1)))] ?? 0;
            }
            const computed = scoreRubric(scorable, criteriaScores);
            if (!computed.ok) throw new Error("invalid rubric");
            score = Math.round(computed.data.score);
          }
          const threshold = a.activities.mastery_threshold === null ? DEFAULT_THRESHOLD : Number(a.activities.mastery_threshold);
          if (!Number.isFinite(score) || !Number.isFinite(threshold)) throw new Error("invalid score");
          // Recheck immediately before insert. Without a transactional DB primitive,
          // a concurrent lecturer insert can still race this check (never updated).
          if (await hasDecision(a)) {
            result.skipped++;
            result.nextCursor = a.id;
            continue;
          }
          failure = "write_failed";
          const { data: written, error } = await admin.from("mastery_results").insert({
            // Stable ID prevents duplicate estimates from concurrent runs/retries.
            id: a.id,
            activity_id: a.activity_id,
            student_id: a.student_id,
            evaluator_kind: "system" as const,
            evaluator_id: null,
            outcome: proposeOutcome(score, threshold),
            score: Math.max(0, Math.min(100, score)),
            rubric_id: a.activities.rubric_id,
            criteria_scores: criteriaScores,
            is_final: true,
          }).select("id");
          if (error || written?.length !== 1) throw new Error("decision write failed");
          result.graded++;
          result.nextCursor = a.id;
        }
      },
    );
    return { ...result, ok: true };
  } catch {
    console.error("[mastery] auto-assess", { code: failure });
    return { ...result, error: failure, hasMore: result.hasMore || result.examined > result.graded + result.skipped };
  }
}
