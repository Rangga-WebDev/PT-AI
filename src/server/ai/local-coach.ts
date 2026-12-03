/** @format */
import "server-only";

import { MANDIRI_LABEL, MANDIRI_LIMITATION, lexicalOverlap, sourceSpans } from "@/lib/agents/engine";
import { getSource, listCaseSources } from "@/server/repositories/sources";
import type { AiFunction } from "@/lib/constants/stages";
import type { RetrievedChunk } from "./prompts";
import { aiResponseSchema, type AiResponseItem } from "./schemas";

/** Session/RLS reads only. No embedding key, service-role source reads, or fabricated chunk PKs. */
export async function retrieveLocalCoachSources(caseId: string | null, query: string, pinnedSourceIds: string[] | null): Promise<RetrievedChunk[]> {
  if (!caseId) return [];
  const pack = (await listCaseSources(caseId)).filter((source) => pinnedSourceIds === null || pinnedSourceIds.includes(source.sourceId));
  const sources = await Promise.all(pack.slice(0, 30).map((source) => getSource(source.sourceId)));
  const candidates = sources.flatMap((source) => {
    // getSource orders versions newest first. Never silently resurrect an old version with content.
    const version = source?.versions[0];
    if (!source || !version?.contentText?.trim()) return [];
    return sourceSpans(version.contentText.slice(0, 24_000), 700).map((span) => ({
      chunkId: `version:${version.id}:${span.start}-${span.end}`,
      sourceChunkId: null,
      sourceId: source.id, sourceVersionId: version.id, sourceTitle: source.title,
      content: span.text,
    }));
  });
  return candidates.sort((a, b) => lexicalOverlap(b.content, query) - lexicalOverlap(a.content, query)).slice(0, 6);
}

const TASK: Record<AiFunction, { kind: AiResponseItem["kind"]; question: string }> = {
  guiding_questions: { kind: "guiding_question", question: "Apa klaim Anda? Bagian kutipan mana yang mendukungnya, dan asumsi apa yang masih perlu diperiksa?" },
  rubric_feedback: { kind: "gap", question: "Bandingkan respons Anda dengan kriteria rubrik. Tandai bukti untuk setiap kriteria dan catat yang belum terlihat; engine ini tidak menilai kualitas jawaban." },
  hint: { kind: "hint", question: "Pilih satu istilah dalam kutipan. Periksa konteksnya, lalu jelaskan sendiri kaitannya dengan klaim Anda." },
  counter_argument: { kind: "counter_argument", question: "Bagaimana orang yang tidak setuju dapat mempertanyakan hubungan bukti dan klaim Anda? Rumuskan keberatan sendiri dan tentukan bukti yang dibutuhkan untuk mengujinya." },
  error_classification: { kind: "gap", question: "Periksa apakah respons Anda melompat dari satu contoh ke simpulan umum, menyamakan korelasi dengan sebab, atau mengabaikan alternatif. Ini daftar pemeriksaan, bukan diagnosis kesalahan Anda." },
  learning_path: { kind: "recommendation", question: "Pilih satu bagian respons yang belum memiliki bukti. Baca konteks kutipan, verifikasi sumber, lalu tulis alasan revisi. Diskusikan pilihan latihan berikutnya dengan dosen." },
};

export function localCoach(input: { function: AiFunction; studentAnswer: string; rubricLines: string[]; chunks: RetrievedChunk[] }) {
  if (!input.studentAnswer.trim()) throw new Error("baseline_required");
  const chunk = input.chunks[0];
  if (!chunk?.content.trim()) throw new Error("source_required");
  const task = TASK[input.function];
  const rubric = input.function === "rubric_feedback"
    ? `\nKriteria untuk diperiksa: ${input.rubricLines[0]?.slice(0, 500) || "Rubrik belum dilampirkan; minta kriteria kepada dosen."}` : "";
  return aiResponseSchema.parse({ items: [{
    kind: task.kind, title: MANDIRI_LABEL,
    body: `${task.question}${rubric}\n\n${MANDIRI_LIMITATION} Kutipan dipilih dengan kecocokan kata (atau urutan sumber bila tidak cocok), bukan penilaian penalaran Anda.`,
    citations: [{ chunkId: chunk.chunkId, quotedText: chunk.content }],
  }] });
}