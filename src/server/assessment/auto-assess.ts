/** @format */

import "server-only";

import { proposeOutcome } from "@/lib/assessment/bulk-review";
import { scoreRubric, type ScorableCriterion } from "@/lib/assessment/rubric-scoring";
import type { CtDimension } from "@/lib/constants/stages";
import { gradeWithValidator, skillFromKey, skillFromPrompt } from "@/lib/assessment/validator-grader";
import { gradeOpenResponse } from "@/lib/exams/essay-grader";
import { withAuditedAdmin } from "@/lib/supabase/admin";

const DEFAULT_THRESHOLD = 70;

type AttemptRow = {
  id: string;
  activity_id: string;
  student_id: string;
  content: string;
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
 * Agen penilai PINTARA: memberi nilai 0–100 dan keputusan ketuntasan untuk
 * respons awal yang belum punya keputusan final. Dicatat sebagai keputusan
 * "system"; dosen tetap dapat menimpanya (baris baru, keputusan terbaru berlaku).
 */
export async function autoAssessAttempts(
  actorId: string,
  filter: { attemptId?: string; classId?: string },
): Promise<number> {
  try {
    return await withAuditedAdmin(
      { actorId, action: "mastery.auto_assess", subjectTable: "mastery_results", subjectId: filter.attemptId ?? filter.classId },
      async (admin) => {
        let query = admin
          .from("attempts")
          .select(
            `id, activity_id, student_id, content,
             activities!inner(
               prompt, rubric_id, mastery_threshold,
               rubrics(rubric_criteria(id, description, dimension, weight, rubric_levels(score, descriptor))),
               learning_stages!inner(stage_key, learning_units!inner(modules!inner(class_id)))
             )`,
          )
          .eq("is_baseline", true)
          .limit(1000);
        if (filter.attemptId) query = query.eq("id", filter.attemptId);
        if (filter.classId) query = query.eq("activities.learning_stages.learning_units.modules.class_id", filter.classId);
        const { data } = await query;
        const attempts = (data ?? []) as unknown as AttemptRow[];
        if (attempts.length === 0) return 0;

        const activityIds = [...new Set(attempts.map((a) => a.activity_id))];
        const decided = new Set<string>();
        for (let i = 0; i < activityIds.length; i += 100) {
          const { data: rows } = await admin
            .from("mastery_results")
            .select("activity_id, student_id")
            .eq("is_final", true)
            .in("activity_id", activityIds.slice(i, i + 100));
          for (const r of rows ?? []) decided.add(`${r.activity_id}:${r.student_id}`);
        }

        const rows = [];
        for (const a of attempts) {
          if (decided.has(`${a.activity_id}:${a.student_id}`)) continue;
          const criteria = a.activities.rubrics?.rubric_criteria ?? [];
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
            if (computed.ok) score = Math.round(computed.data.score);
          }
          const threshold = a.activities.mastery_threshold === null ? DEFAULT_THRESHOLD : Number(a.activities.mastery_threshold);
          rows.push({
            activity_id: a.activity_id,
            student_id: a.student_id,
            evaluator_kind: "system" as const,
            evaluator_id: null,
            outcome: proposeOutcome(score, threshold),
            score: Math.max(0, Math.min(100, score)),
            rubric_id: a.activities.rubric_id,
            criteria_scores: criteriaScores,
            is_final: true,
          });
          decided.add(`${a.activity_id}:${a.student_id}`);
        }
        for (let i = 0; i < rows.length; i += 200) {
          const { error } = await admin.from("mastery_results").insert(rows.slice(i, i + 200));
          if (error) throw new Error(error.message);
        }
        return rows.length;
      },
    );
  } catch (error) {
    console.error("[mastery] auto-assess", { message: error instanceof Error ? error.message : "unknown" });
    return 0;
  }
}
