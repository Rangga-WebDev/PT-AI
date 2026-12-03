/** @format */

import "server-only";

import { randomUUID } from "node:crypto";

import {
  validateSuggestion,
  type EvidenceArtifact,
  type EvidencePacket,
} from "@/lib/ai/evidence-packet";
import { localRubricReview } from "@/lib/agents/local-review";
import { MANDIRI_MODEL, MANDIRI_VERSION } from "@/lib/agents/engine";
import {
  reviewProviderSchema,
  reviewSuggestionSchema,
  type CriterionSuggestion,
  type ReviewSuggestion,
} from "@/lib/ai/review-schema";
import { isRubricComplete } from "@/lib/assessment/rubric-scoring";
import { redactUnexpected } from "@/lib/errors/redact";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/types";
import { getAttemptReview } from "@/server/repositories/mastery";
import {
  getReflectionByAttempt,
  listLecturerFeedback,
  listRevisions,
} from "@/server/repositories/revisions";

import { getProvider, type StructuredRequest } from "./provider";
import { executeAgent } from "./execution";
import {
  buildReviewPrompt,
  REVIEW_PROMPT_VERSION,
  REVIEW_SYSTEM_INSTRUCTION,
} from "./review-prompt";

export type ReviewFailure =
  | "attempt_not_found"
  | "forbidden"
  | "no_rubric"
  | "incomplete_rubric"
  | "provider_error"
  | "invalid_output"
  | "untraceable_citation"
  | "provenance_failed";

export const REVIEW_MESSAGE: Record<ReviewFailure, string> = {
  attempt_not_found: "Pekerjaan mahasiswa tidak ditemukan.",
  forbidden: "Anda tidak berwenang menilai pekerjaan ini.",
  no_rubric:
    "Aktivitas ini belum memiliki rubrik berkriteria, sehingga tidak ada dasar penilaian yang dapat dipakai.",
  incomplete_rubric:
    "Rubrik belum lengkap dan belum dapat digunakan untuk penilaian.",
  provider_error:
    "Layanan AI sedang tidak dapat dihubungi. Coba lagi beberapa saat.",
  invalid_output:
    "Keluaran AI tidak sesuai format yang diizinkan sehingga tidak ditampilkan.",
  untraceable_citation:
    "AI merujuk bukti yang tidak ada pada pekerjaan ini, sehingga hasilnya ditolak.",
  provenance_failed:
    "Jejak usulan AI gagal dicatat, sehingga usulannya tidak ditampilkan. Coba lagi beberapa saat.",
};

export interface PreparedReview {
  packet: EvidencePacket;
  classId: string;
  studentId: string;
  activityId: string;
}

export type ReviewStep =
  | { type: "criterion"; entry: CriterionSuggestion; model?: string }
  | { type: "done"; suggestion: ReviewSuggestion; model?: string }
  | { type: "error"; reason: ReviewFailure };

const REFLECTION_LABELS: [keyof ReflectionShape, string][] = [
  ["initialSummary", "Ringkasan jawaban awal"],
  ["feedbackSummary", "Ringkasan umpan balik"],
  ["verifiedSourcesSummary", "Sumber yang diverifikasi"],
  ["finalSummary", "Ringkasan jawaban akhir"],
  ["changeReason", "Alasan perubahan"],
  ["aiAccepted", "Saran AI yang diterima"],
  ["aiRejected", "Saran AI yang ditolak"],
  ["biasFound", "Bias yang ditemukan"],
  ["nextStrategy", "Strategi berikutnya"],
];

interface ReflectionShape {
  initialSummary: string;
  feedbackSummary: string;
  verifiedSourcesSummary: string;
  finalSummary: string;
  changeReason: string;
  aiAccepted: string;
  aiRejected: string;
  biasFound: string;
  nextStrategy: string;
}

/**
 * Paket dibangun dari repositori yang sama dengan yang dipakai halaman review,
 * bukan dari pengumpulan artefak kedua dengan semantik yang sedikit berbeda.
 */
export async function prepareReview(
  attemptId: string,
): Promise<
  ({ ok: true } & PreparedReview) | { ok: false; reason: ReviewFailure }
> {
  const review = await getAttemptReview(attemptId);
  if (!review) return { ok: false, reason: "attempt_not_found" };

  try {
    await requireLecturerOfClass(review.classId);
  } catch {
    return { ok: false, reason: "forbidden" };
  }

  if (!review.rubric || review.rubric.criteria.length === 0) {
    return { ok: false, reason: "no_rubric" };
  }

  if (!isRubricComplete(review.rubric.criteria)) {
    return { ok: false, reason: "incomplete_rubric" };
  }

  const supabase = await createClient();

  const [revisions, reflection, lecturerFeedback, sourceResult] =
    await Promise.all([
      listRevisions(attemptId),
      getReflectionByAttempt(attemptId),
      listLecturerFeedback(attemptId),
      supabase
        .from("source_verifications")
        .select("id, verdict, note, created_at, sources(title)")
        .eq("student_id", review.studentId)
        .eq("activity_id", review.activityId)
        .order("created_at"),
    ]);

  const { data: scaffolding } = await supabase
    .from("ai_feedback")
    .select("id, kind, title, body, ai_interactions!inner(attempt_id)")
    .eq("ai_interactions.attempt_id", attemptId)
    .order("created_at");

  const levelsByCriterion = new Map<
    string,
    { label: string; descriptor: string; score: number }[]
  >(review.rubric.criteria.map((item) => [item.id, item.levels]));

  const artifacts: EvidenceArtifact[] = [
    {
      id: review.attemptId,
      kind: "initial_response",
      label: "Respons awal",
      content: review.content,
      studentAuthored: true,
    },
  ];

  for (const revision of revisions) {
    artifacts.push({
      id: revision.id,
      kind: "revision",
      label: `Revisi ${revision.revisionNumber}`,
      content: revision.content,
      studentAuthored: true,
    });

    for (const reason of revision.reasons) {
      artifacts.push({
        id: reason.id,
        kind: "revision_reason",
        label: `Alasan revisi ${revision.revisionNumber}`,
        content: `${reason.reasonType}: ${reason.detail}`,
        studentAuthored: true,
      });
    }
  }

  for (const row of sourceResult.data ?? []) {
    artifacts.push({
      id: row.id,
      kind: "source_verification",
      label: `Verifikasi sumber: ${row.sources?.title ?? "tanpa judul"}`,
      content: `Penilaian: ${row.verdict}. Catatan: ${row.note}`,
      studentAuthored: true,
    });
  }

  if (reflection) {
    const shape = reflection as unknown as ReflectionShape & { id: string };
    artifacts.push({
      id: shape.id,
      kind: "reflection",
      label: "Refleksi",
      content: REFLECTION_LABELS.map(
        ([key, label]) => `${label}: ${shape[key]}`,
      ).join("\n"),
      studentAuthored: true,
    });
  }

  for (const feedback of lecturerFeedback) {
    artifacts.push({
      id: feedback.id,
      kind: "lecturer_feedback",
      label: "Umpan balik dosen sebelumnya",
      content: feedback.content,
      studentAuthored: false,
    });
  }

  // Bantuan AI ikut dikirim sebagai konteks proses, tetapi ditandai bukan
  // karya mahasiswa supaya tidak dihitung sebagai capaiannya.
  for (const row of scaffolding ?? []) {
    artifacts.push({
      id: row.id,
      kind: "ai_scaffolding",
      label: `Bantuan AI: ${row.title}`,
      content: row.body,
      studentAuthored: false,
    });
  }

  return {
    ok: true,
    classId: review.classId,
    studentId: review.studentId,
    activityId: review.activityId,
    packet: {
      attemptId: review.attemptId,
      activityTitle: review.activityTitle,
      activityPrompt: review.activityPrompt,
      stageTitle: review.stageTitle,
      unitTitle: review.unitTitle,
      rubricTitle: review.rubric.title,
      criteria: review.rubric.criteria.map((criterion) => ({
        id: criterion.id,
        code: criterion.code,
        description: criterion.description,
        dimension: criterion.dimension,
        weight: criterion.weight,
        levels: levelsByCriterion.get(criterion.id) ?? [],
      })),
      artifacts,
    },
  };
}

/**
 * Buffer and validate the provider's entire response before emitting criteria.
 * A failed/partial external stream can then fall back without mixing engines or scores.
 * Each displayed criterion still requires a successful audit write first.
 */
export async function* streamReview(
  prepared: PreparedReview,
  lecturerId: string,
): AsyncGenerator<ReviewStep> {
  const { packet } = prepared;
  const requestId = randomUUID();
  const execution = await executeAgent(async (signal) => {
    let text = "";
    for await (const chunk of providerText({
      systemInstruction: REVIEW_SYSTEM_INSTRUCTION,
      prompt: buildReviewPrompt(packet),
      schema: reviewProviderSchema as never,
      signal,
    })) {
      text += chunk;
      if (text.length > 100_000) throw new Error("response_too_large");
    }
    const parsed = reviewSuggestionSchema.parse(JSON.parse(text));
    if (parsed.criteria.length !== packet.criteria.length || !validateSuggestion(packet, parsed).ok) throw new Error("untraceable_citation");
    return parsed;
  }, () => localRubricReview(packet));
  const validated = validateSuggestion(packet, execution.value);
  if (!validated.ok) {
    yield { type: "error", reason: "untraceable_citation" };
    return;
  }
  const trace = { ...traceContext(prepared, lecturerId, requestId, execution.model), fallbackReason: execution.fallbackReason };
  for (const entry of validated.suggestion.criteria) {
    const traced = await writeTrace("ai_review_criterion_shown", {
      ...trace, criterionId: entry.criterionId, suggestedScore: entry.suggestedScore,
      confidence: entry.confidence, insufficientEvidence: entry.insufficientEvidence,
      evidence: entry.evidence,
    });
    if (!traced) {
      yield { type: "error", reason: "provenance_failed" };
      return;
    }
    yield { type: "criterion", entry, model: execution.model };
  }

  const recorded = await writeTrace("ai_review_suggestion", {
    ...trace,
    evidenceIds: packet.artifacts.map((item) => item.id),
    rubricCriteriaIds: packet.criteria.map((item) => item.id),
    suggestedFeedback: validated.suggestion.suggestedFeedback,
    suggestion: validated.suggestion.criteria.map((item) => ({
      criterionId: item.criterionId,
      suggestedScore: item.suggestedScore,
      confidence: item.confidence,
      insufficientEvidence: item.insufficientEvidence,
    })),
  });

  // Usulan yang tidak terekam berarti keputusan dosen kelak tidak dapat
  // ditelusuri ke saran yang melatarinya. Untuk penelitian, itu sama buruknya
  // dengan tidak punya usulan sama sekali.
  if (!recorded) {
    yield { type: "error", reason: "provenance_failed" };
    return;
  }

  yield { type: "done", suggestion: validated.suggestion, model: execution.model };
}

async function* providerText(input: StructuredRequest): AsyncIterable<string> {
  const provider = getProvider();
  if (provider.streamStructured) {
    yield* provider.streamStructured(input);
    return;
  }
  yield (await provider.generateStructured(input)).text;
}

function traceContext(
  prepared: PreparedReview,
  lecturerId: string,
  requestId: string,
  model: string,
) {
  return {
    at: new Date().toISOString(),
    requestId,
    attemptId: prepared.packet.attemptId,
    classId: prepared.classId,
    studentId: prepared.studentId,
    activityId: prepared.activityId,
    lecturerId,
    model,
    promptVersion: model === MANDIRI_MODEL ? MANDIRI_VERSION : REVIEW_PROMPT_VERSION,
  };
}

/**
 * `ai_interactions` tidak dapat dipakai: kolomnya menuntut attempt milik
 * mahasiswa yang sama dengan pemanggil, dan isinya menjadi sumber
 * `research.v_ai_usage` — variabel penggunaan AI oleh mahasiswa yang justru
 * sedang diteliti. Jejak usulan karena itu ditulis ke `audit_logs`.
 *
 * Mengembalikan false bila jejak gagal ditulis, sehingga usulan tidak jadi
 * ditampilkan.
 */
async function writeTrace(
  action: "ai_review_suggestion" | "ai_review_criterion_shown",
  after: ReturnType<typeof traceContext> & { [key: string]: Json },
): Promise<boolean> {
  try {
    const { error } = await createAdminClient().from("audit_logs").insert({
      actor_id: after.lecturerId,
      actor_role: "lecturer",
      action,
      subject_table: "attempts",
      subject_id: after.attemptId,
      after,
    });

    if (error) {
      console.error("[ai] review audit", {
        at: new Date().toISOString(),
        attemptId: after.attemptId,
        sqlstate: error.code ?? null,
      });
      return false;
    }

    return true;
  } catch (error) {
    console.error("[ai] review audit", {
      at: new Date().toISOString(),
      attemptId: after.attemptId,
      error: redactUnexpected(error),
    });
    return false;
  }
}
