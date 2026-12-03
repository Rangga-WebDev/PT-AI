/** @format */

import "server-only";

import { createHash } from "node:crypto";

import { evaluateAiQuota } from "@/lib/ai/quota";
import { containsQuote } from "@/lib/agents/engine";
import { computeStageAccess } from "@/lib/mastery/access";
import type { AiFunction } from "@/lib/constants/stages";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createAdminClient } from "@/lib/supabase/admin";
import { createClient } from "@/lib/supabase/server";
import { getStudentUnitWorkspace } from "@/server/repositories/content";
import { getUnitMastery } from "@/server/repositories/mastery";
import { executeAgent } from "./execution";
import { localCoach, retrieveLocalCoachSources } from "./local-coach";

import {
  buildPrompt,
  buildRetrievalQuery,
  type RetrievedChunk,
} from "./prompts";
import { getProvider } from "./provider";
import {
  aiResponseSchema,
  providerResponseSchema,
  type AiResponse,
  type AiResponseItem,
} from "./schemas";
import { SYSTEM_INSTRUCTION } from "./prompts";

export interface CoachRequest {
  studentId: string;
  activityId: string;
  attemptId: string;
  function: AiFunction;
}

export interface CoachFeedbackItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  dimension: string | null;
  citations: {
    id: string;
    quotedText: string;
    sourceTitle: string | null;
    isTraceable: boolean;
  }[];
}

export type CoachResult =
  | { ok: true; interactionId: string; items: CoachFeedbackItem[]; model: string }
  | { ok: false; error: string };

interface ActivityContext {
  caseId: string | null;
  pinnedSourceIds: string[] | null;
  allowsAi: boolean;
  allowedFunctions: AiFunction[];
  requiresAttemptBeforeAi: boolean;
  activityPrompt: string;
  stageTitle: string;
  stageFocus: string;
  caseTitle: string;
  caseBody: string;
  keyQuestion: string;
  rubricLines: string[];
}

async function loadActivityContext(
  activityId: string,
  studentId: string,
): Promise<ActivityContext | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("activities")
    .select(
      `prompt, allows_ai, allowed_ai_functions, requires_attempt_before_ai,
       rubrics(rubric_criteria(code, description, dimension)),
       learning_stages(
         title, focus, learning_unit_id,
         learning_units(cases(title, body, key_question))
       )`,
    )
    .eq("id", activityId)
    .eq("status", "published")
    .maybeSingle();

  if (!data) return null;

  const unitId = data.learning_stages.learning_unit_id;
  const workspace = await getStudentUnitWorkspace(unitId, studentId);
  if (!workspace) return null;
  const stage = workspace.stages.find((item) => item.activities.some((activity) => activity.id === activityId));
  const activity = stage?.activities.find((item) => item.id === activityId);
  if (!stage || !activity) return null;
  const access = computeStageAccess(workspace.stages, await getUnitMastery(unitId, studentId))
    .find((item) => item.stageKey === stage.stageKey);
  if (!access || !["available", "provisional"].includes(access.availability)) return null;
  const caseDetail = workspace.caseDetail;

  return {
    caseId: caseDetail?.id ?? null,
    pinnedSourceIds: workspace.unitVersionId ? workspace.sourcePack.map((source) => source.source_id) : null,
    allowsAi: data.allows_ai && activity.allowsAi,
    allowedFunctions: (data.allowed_ai_functions ?? []).filter((fn) => activity.allowedAiFunctions.includes(fn)) as AiFunction[],
    requiresAttemptBeforeAi: data.requires_attempt_before_ai,
    activityPrompt: activity.prompt,
    stageTitle: stage.title,
    stageFocus: stage.focus,
    caseTitle: caseDetail?.title ?? "",
    caseBody: caseDetail?.body ?? "",
    keyQuestion: caseDetail?.keyQuestion ?? "",
    rubricLines: (data.rubrics?.rubric_criteria ?? []).map(
      (criterion) =>
        `${criterion.code} (${criterion.dimension}): ${criterion.description}`,
    ),
  };
}

/** Template prompt hanya terbaca dosen dan admin, jadi dibaca lewat service role. */
async function resolvePromptTemplateId(fn: AiFunction, organizationId: string): Promise<string | null> {
  const admin = createAdminClient();

  const { data } = await admin
    .from("ai_prompt_templates")
    .select("id")
    .eq("function", fn)
    .or(`organization_id.is.null,organization_id.eq.${organizationId}`)
    .eq("is_active", true)
    .order("version", { ascending: false })
    .limit(1)
    .maybeSingle();

  return data?.id ?? null;
}

/**
 * Both identity and actual quote text must match. A known ID is not proof of a quote.
 */
function resolveCitations(
  item: AiResponseItem,
  chunks: RetrievedChunk[],
): {
  chunk: RetrievedChunk | null;
  quotedText: string;
}[] {
  return item.citations.map((citation) => ({
    chunk: chunks.find((c) => c.chunkId === citation.chunkId && containsQuote(c.content, citation.quotedText)) ?? null,
    quotedText: citation.quotedText,
  }));
}

export async function requestCoachFeedback(
  request: CoachRequest,
): Promise<CoachResult> {
  const student = await requireRoleOrThrow("student");
  if (student.id !== request.studentId) return { ok: false, error: "Identitas mahasiswa tidak sesuai sesi." };
  // Research consent remains voluntary and is enforced by research exports, not used to deny academic help.
  const context = await loadActivityContext(request.activityId, student.id);
  if (!context) return { ok: false, error: "Aktivitas tidak ditemukan." };

  if (!context.allowsAi) {
    return { ok: false, error: "Aktivitas ini tidak mengizinkan bantuan AI." };
  }

  if (!context.allowedFunctions.includes(request.function)) {
    return {
      ok: false,
      error: "Fungsi AI tersebut tidak diizinkan pada aktivitas ini.",
    };
  }

  const supabase = await createClient();

  // Kuota diperiksa sebelum penyedia dipanggil, bukan sesudahnya: permintaan
  // yang melewati batas tidak boleh menghabiskan kuota tier gratis lebih dulu.
  const now = Date.now();
  const [hourly, daily] = await Promise.all([
    supabase
      .from("ai_interactions")
      .select("id", { count: "exact", head: true })
      .eq("student_id", request.studentId)
      .gte("created_at", new Date(now - 60 * 60 * 1000).toISOString()),
    supabase
      .from("ai_interactions")
      .select("id", { count: "exact", head: true })
      .eq("student_id", request.studentId)
      .gte("created_at", new Date(now - 24 * 60 * 60 * 1000).toISOString()),
  ]);
  if (hourly.error || daily.error) return { ok: false, error: "Batas bantuan belum dapat diperiksa. Coba lagi setelah koneksi pulih." };

  const quota = evaluateAiQuota({
    lastHourCount: hourly.count ?? 0,
    lastDayCount: daily.count ?? 0,
  });

  if (!quota.allowed) {
    return { ok: false, error: quota.reason ?? "Batas bantuan AI tercapai." };
  }

  const { data: attempt } = await supabase
    .from("attempts")
    .select("content")
    .eq("id", request.attemptId)
    .eq("student_id", request.studentId)
    .eq("activity_id", request.activityId)
    .eq("is_baseline", true)
    .maybeSingle();

  if (!attempt?.content.trim()) {
    return {
      ok: false,
      error:
        "Simpan respons awal Anda terlebih dahulu sebelum meminta bantuan AI.",
    };
  }

  const templateId = await resolvePromptTemplateId(request.function, student.organizationId);
  if (!templateId) {
    return {
      ok: false,
      error: "Template fungsi belum tersedia. Minta administrator mengaktifkan template coach agar jejak bantuan dapat dicatat, termasuk mode mandiri.",
    };
  }

  const chunks = await retrieveLocalCoachSources(
    context.caseId,
    buildRetrievalQuery(context.keyQuestion, attempt.content),
    context.pinnedSourceIds,
  );
  if (!chunks.length) return { ok: false, error: "Materi sumber belum tersedia sebagai teks. Minta dosen melampirkan sumber terbaca pada kasus ini; judul atau tautan saja tidak cukup." };

  const prompt = buildPrompt({
    function: request.function,
    caseTitle: context.caseTitle,
    caseBody: context.caseBody,
    keyQuestion: context.keyQuestion,
    activityPrompt: context.activityPrompt,
    stageTitle: context.stageTitle,
    stageFocus: context.stageFocus,
    studentAnswer: attempt.content,
    rubricLines: context.rubricLines,
    chunks,
  });

  // Digest of the source/answer context; local templates do not interpret this as an AI prompt.
  // The required prompt_template_id remains the authorized function's registry entry, not a claim that its model ran.
  const requestDigest = createHash("sha256").update(prompt).digest("hex");
  const admin = createAdminClient();

  const baseInteraction = {
    student_id: request.studentId,
    activity_id: request.activityId,
    attempt_id: request.attemptId,
    function: request.function,
    prompt_template_id: templateId,
    purpose: `Bantuan ${request.function} pada tahap ${context.stageTitle}`,
    request_digest: requestDigest,
  };

  type Output = { parsed: AiResponse; inputTokens: number | null; outputTokens: number | null; latencyMs: number };
  const execution = await executeAgent<Output>(async (signal) => {
    const generation = await getProvider().generateStructured({
      systemInstruction: SYSTEM_INSTRUCTION,
      prompt,
      schema: providerResponseSchema as never,
      signal,
    });
    const parsed = aiResponseSchema.parse(JSON.parse(generation.text));
    return { ...generation, parsed };
  }, () => {
    const started = Date.now();
    return { parsed: localCoach({ function: request.function, studentAnswer: attempt.content, rubricLines: context.rubricLines, chunks }),
      inputTokens: null, outputTokens: null, latencyMs: Date.now() - started };
  });
  const generation = execution.value;
  const parsed = generation.parsed;

  const { data: interaction, error: interactionError } = await admin
    .from("ai_interactions")
    .insert({
      ...baseInteraction,
      model: execution.model,
      purpose: `${baseInteraction.purpose}; engine=${execution.model}; fallback=${execution.fallbackReason ?? "none"}; retrieval=lexical-source-version-v1`,
      status: "success",
      error_code: execution.fallbackReason,
      input_tokens: generation.inputTokens,
      output_tokens: generation.outputTokens,
      latency_ms: generation.latencyMs,
    })
    .select("id")
    .single();

  if (interactionError || !interaction) {
    return {
      ok: false,
      error: interactionError?.message.includes("tidak diizinkan")
        ? "Fungsi AI tersebut tidak diizinkan pada aktivitas ini."
        : "Interaksi AI gagal disimpan.",
    };
  }

  const items: CoachFeedbackItem[] = [];

  for (const item of parsed.items) {
    const { data: feedback, error: feedbackError } = await admin
      .from("ai_feedback")
      .insert({
        ai_interaction_id: interaction.id,
        kind: item.kind,
        title: item.title,
        body: item.body,
        dimension: item.dimension ?? null,
      })
      .select("id")
      .single();

    if (feedbackError || !feedback) return { ok: false, error: "Umpan balik gagal disimpan. Riwayat interaksi tetap tercatat." };

    const citations: CoachFeedbackItem["citations"] = [];

    for (const resolved of resolveCitations(item, chunks)) {
      const { data: citation } = await admin
        .from("ai_citations")
        .insert({
          ai_feedback_id: feedback.id,
          source_id: resolved.chunk?.sourceId ?? null,
          source_version_id: resolved.chunk?.sourceVersionId ?? null,
          source_chunk_id: resolved.chunk ? (resolved.chunk.sourceChunkId === undefined ? resolved.chunk.chunkId : resolved.chunk.sourceChunkId) : null,
          quoted_text: resolved.quotedText,
          is_traceable: resolved.chunk !== null,
        })
        .select("id")
        .single();

      if (!citation) return { ok: false, error: "Jejak kutipan gagal disimpan. Periksa riwayat bantuan sebelum mencoba kembali." };

      citations.push({
        id: citation.id,
        quotedText: resolved.quotedText,
        sourceTitle: resolved.chunk?.sourceTitle ?? null,
        isTraceable: resolved.chunk !== null,
      });
    }

    items.push({
      id: feedback.id,
      kind: item.kind,
      title: item.title,
      body: item.body,
      dimension: item.dimension ?? null,
      citations,
    });
  }

  return { ok: true, interactionId: interaction.id, items, model: execution.model };
}
