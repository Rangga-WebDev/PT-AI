/** @format */

import "server-only";

import {
  generateSelfQuestions,
  knowledgeSummary,
  learnCourse,
  learnFromFeedback,
  SELF_AGENT_MODEL,
  type AgentMeta,
  type FeedbackSignal,
} from "@/lib/exams/self-agent";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

const MAX_DOC_CHARS = 150000;

function readMeta(value: unknown): AgentMeta | null {
  if (!value || typeof value !== "object") return null;
  const v = value as { pattern?: unknown; terms?: unknown };
  if (typeof v.pattern !== "string") return null;
  const terms = Array.isArray(v.terms) ? v.terms.filter((t): t is string => typeof t === "string") : [];
  return { pattern: v.pattern as AgentMeta["pattern"], terms };
}

/** Sinyal belajar: soal agen yang masih dipakai (+1) dan catatan penghapusan oleh dosen (-1). */
async function loadSignals(supabase: Client, classId: string): Promise<FeedbackSignal[]> {
  const signals: FeedbackSignal[] = [];
  const { data: feedback } = await supabase
    .from("exam_agent_feedback")
    .select("pattern, term, signal")
    .eq("class_id", classId)
    .limit(5000);
  for (const f of feedback ?? []) signals.push({ pattern: f.pattern, term: f.term, signal: f.signal });

  const { data: exams } = await supabase.from("exams").select("id").eq("class_id", classId);
  const examIds = (exams ?? []).map((e) => e.id);
  if (examIds.length === 0) return signals;
  const { data: questions } = await supabase.from("exam_questions").select("id").in("exam_id", examIds);
  const questionIds = (questions ?? []).map((q) => q.id);
  if (questionIds.length === 0) return signals;
  const { data: keys } = await supabase
    .from("exam_answer_keys")
    .select("generator_meta")
    .in("question_id", questionIds)
    .eq("generator", SELF_AGENT_MODEL);
  for (const k of keys ?? []) {
    const meta = readMeta(k.generator_meta);
    if (!meta) continue;
    signals.push({ pattern: meta.pattern, term: null, signal: 1 });
    for (const t of meta.terms) signals.push({ pattern: meta.pattern, term: t, signal: 1 });
  }
  return signals;
}

export async function runSelfAgent(
  supabase: Client,
  input: {
    classId: string;
    source: { id: string; title: string; text: string };
    multipleChoice: number;
    essay: number;
    instruction?: string | undefined;
    examId?: string | undefined;
  },
) {
  // Agen mempelajari seluruh modul mata kuliah di kelas ini, bukan hanya modul sumber.
  const { data: resources } = await supabase
    .from("learning_resources")
    .select("id, title, extracted_text")
    .eq("class_id", input.classId)
    .eq("extraction_status", "succeeded")
    .is("deleted_at", null);
  const docs = (resources ?? [])
    .filter((r) => r.id !== input.source.id && r.extracted_text?.trim())
    .map((r) => ({ id: r.id, title: r.title, text: (r.extracted_text ?? "").slice(0, MAX_DOC_CHARS) }));
  docs.unshift({ ...input.source, text: input.source.text.slice(0, MAX_DOC_CHARS) });

  const knowledge = learnCourse(docs);
  const weights = learnFromFeedback(await loadSignals(supabase, input.classId));

  let avoidPrompts: string[] = [];
  if (input.examId) {
    const { data } = await supabase.from("exam_questions").select("prompt").eq("exam_id", input.examId);
    avoidPrompts = (data ?? []).map((q) => q.prompt);
  }

  const questions = generateSelfQuestions({
    knowledge,
    focusDocId: input.source.id,
    multipleChoice: input.multipleChoice,
    essay: input.essay,
    seed: `${input.examId ?? input.classId}:${Date.now()}`,
    instruction: input.instruction,
    weights,
    avoidPrompts,
  });
  return { questions, summary: knowledgeSummary(knowledge, input.source.id) };
}

/** Mencatat bahwa dosen menghapus soal buatan agen (sinyal negatif). */
export async function recordDeletedAgentQuestion(supabase: Client, classId: string, questionId: string) {
  const { data: key } = await supabase
    .from("exam_answer_keys")
    .select("generator, generator_meta")
    .eq("question_id", questionId)
    .maybeSingle();
  if (!key || key.generator !== SELF_AGENT_MODEL) return;
  const meta = readMeta(key.generator_meta);
  if (!meta) return;
  const rows = [
    { class_id: classId, pattern: meta.pattern, term: null, signal: -1 },
    ...meta.terms.map((t) => ({ class_id: classId, pattern: meta.pattern, term: t, signal: -1 })),
  ];
  await supabase.from("exam_agent_feedback").insert(rows);
}
