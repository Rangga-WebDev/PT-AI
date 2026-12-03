/** @format */

// Browser-safe, transient previews only: no provider, repository or server imports.
import { generatedQuestionsSchema, shuffle, type GeneratedQuestion } from "@/lib/exams/exams";
import { generateSelfQuestions, learnCourse, normalize } from "@/lib/exams/self-agent";
import { buildVideoLesson, lessonMinutes } from "@/lib/lessons/video-lesson";
import { MANDIRI_LABEL } from "./engine";

export const LOCAL_ENGINE_LABEL = MANDIRI_LABEL;
export const LOCAL_SOURCE_LIMIT = 20_000;
export type LocalMaterial = { id: string; title: string; text: string };
export type SourceExcerpt = { text: string; start: number; end: number };

export function limitLocalSource(input: LocalMaterial) {
  const text = input.text.slice(0, LOCAL_SOURCE_LIMIT);
  const truncated = input.text.length > text.length;
  const count = (n: number) => n.toLocaleString("id-ID");
  return {
    ...input,
    title: input.title.trim().replace(/\s+/g, " ").slice(0, 120) || "Materi tempelan",
    text,
    truncated,
    originalCharacters: input.text.length,
    coverage: truncated
      ? `Sumber dipotong: hanya ${count(text.length)} karakter pertama dari ${count(input.text.length)} karakter tersedia; sisanya tidak diproses.`
      : `${count(text.length)} karakter tersedia untuk diproses (batas 20.000 karakter).`,
  };
}

/** Recover literal source spans, including original whitespace, not reconstructed quotations. */
function locateExcerpt(text: string, sentence: string): SourceExcerpt | null {
  const pattern = sentence.split(/\s+/).map((word) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("\\s+");
  const match = new RegExp(pattern).exec(text);
  return match ? { text: match[0], start: match.index, end: match.index + match[0].length } : null;
}

// Call only from an explicit action. The component caches this analysis for the active source.
export function prepareLocalSource(input: LocalMaterial) {
  const source = limitLocalSource(input);
  const knowledge = learnCourse([{ id: source.id, title: source.title, text: source.text }]);
  const excerpts = [...new Set(knowledge.docs[0]?.sentences ?? [])].flatMap((sentence) => {
    const excerpt = locateExcerpt(source.text, sentence);
    if (!excerpt || excerpt.text.length > 800) return [];
    // Do not present an unfinished sentence at the character limit as a complete claim.
    if (source.truncated && excerpt.end === source.text.trimEnd().length && !/[.!?]$/.test(sentence)) return [];
    return [{ ...excerpt, sentence }];
  });
  const scores = knowledge.termScores.get(source.id) ?? new Map<string, number>();
  const ranked = excerpts.map((excerpt) => {
    const normalized = normalize(excerpt.sentence);
    const score = [...scores].reduce((total, [term, weight]) => total + (normalized.includes(term) ? weight : 0), 0);
    return { excerpt, score: score / Math.sqrt(excerpt.sentence.split(/\s+/).length) };
  }).sort((a, b) => b.score - a.score || a.excerpt.start - b.excerpt.start);
  return { source, knowledge, excerpts, ranked: ranked.map(({ excerpt }) => excerpt) };
}

export type PreparedLocalSource = ReturnType<typeof prepareLocalSource>;
const EXTRACTION_NOTE = "Hanya kalimat yang dikenali dipakai; tabel, daftar, teks sangat pendek/panjang, dan sebagian format dapat terlewat. Ini bukan verifikasi fakta atau pembacaan seluruh materi.";

export function prepareLocalModule(prepared: PreparedLocalSource) {
  const summary = prepared.ranked.slice(0, 6).sort((a, b) => a.start - b.start);
  const definitions = prepared.knowledge.definitions.flatMap((definition) => {
    const excerpt = prepared.excerpts.find((item) => item.sentence === definition.sentence);
    return excerpt ? [{ term: definition.term, excerpt }] : [];
  }).slice(0, 6);
  return {
    title: prepared.source.title,
    coverage: prepared.source.coverage,
    summary,
    definitions,
    note: summary.length
      ? `Draf ekstraktif: kutipan dipilih menurut frekuensi istilah, lalu diurutkan sesuai sumber. Tidak ada fakta tambahan. ${EXTRACTION_NOTE}`
      : `Belum ada kalimat yang layak dikutip. Tempel paragraf lengkap dengan kalimat yang jelas. ${EXTRACTION_NOTE}`,
  };
}

export type LocalModuleDraft = ReturnType<typeof prepareLocalModule>;

export function localModuleToText(draft: LocalModuleDraft): string {
  const quote = (excerpt: SourceExcerpt) => `[Karakter ${excerpt.start + 1}–${excerpt.end}]\n${excerpt.text}`;
  return [
    `DRAF MODUL — ${draft.title}`,
    LOCAL_ENGINE_LABEL,
    draft.coverage,
    draft.note,
    "RINGKASAN — KUTIPAN PILIHAN",
    ...draft.summary.map(quote),
    "DEFINISI DALAM SUMBER",
    ...(draft.definitions.length
      ? draft.definitions.map(({ term, excerpt }) => `${term}\n${quote(excerpt)}`)
      : ["Tidak ada definisi berpola yang dikenali; tidak ditambahkan definisi baru."]),
    "CATATAN DOSEN",
    "Periksa konteks kutipan, kebenaran isi sumber, dan kelengkapan materi sebelum digunakan. Draf belum diterbitkan atau disimpan ke kelas.",
  ].join("\n\n");
}

/** The legacy generator joins/shortens sentences. Resolve every part back to separate literal spans. */
function questionExcerpts(prepared: PreparedLocalSource, text: string): SourceExcerpt[] {
  let remaining = text.trim();
  const excerpts: SourceExcerpt[] = [];
  while (remaining) {
    const full = prepared.excerpts.find(({ sentence }) => remaining === sentence || remaining.startsWith(`${sentence} `));
    if (full) {
      excerpts.push(full);
      remaining = remaining.slice(full.sentence.length).trimStart();
      continue;
    }
    const prefix = remaining.endsWith("…") ? remaining.slice(0, -1) : "";
    const shortened = prefix.length >= 40 ? prepared.excerpts.find(({ sentence }) => sentence.startsWith(prefix)) : undefined;
    if (!shortened) return [];
    excerpts.push(shortened);
    remaining = "";
  }
  return excerpts;
}

export type LocalQuestion = GeneratedQuestion & { excerpts: SourceExcerpt[] };

export function prepareLocalQuestions(prepared: PreparedLocalSource) {
  const requested = { multipleChoice: 5, essay: 2 };
  const candidates = generateSelfQuestions({
    knowledge: prepared.knowledge,
    focusDocId: prepared.source.id,
    ...requested,
    seed: `${prepared.source.id}:${prepared.source.text}`,
  });
  const accepted: LocalQuestion[] = [];
  for (const candidate of candidates) {
    const excerpts = questionExcerpts(prepared, candidate.sourceExcerpt);
    if (!excerpts[0]) continue;
    // Validate the existing public schema, replacing its normalized quotation with a literal one.
    const parsed = generatedQuestionsSchema.safeParse({ questions: [{ ...candidate, sourceExcerpt: excerpts[0].text }] });
    const question = parsed.success ? parsed.data.questions[0] : undefined;
    if (!question) continue;
    if (question.kind === "pilihan_ganda" && (
      question.correctOption >= question.options.length ||
      new Set(question.options.map(normalize)).size !== question.options.length
    )) continue;
    const limit = question.kind === "pilihan_ganda" ? requested.multipleChoice : requested.essay;
    if (accepted.filter((item) => item.kind === question.kind).length >= limit) continue;
    accepted.push({ ...question, excerpts });
  }
  const counts = {
    multipleChoice: accepted.filter((question) => question.kind === "pilihan_ganda").length,
    essay: accepted.filter((question) => question.kind === "uraian").length,
  };
  return {
    questions: shuffle(accepted, prepared.source.id),
    counts,
    shortage: { multipleChoice: requested.multipleChoice - counts.multipleChoice, essay: requested.essay - counts.essay },
    note: "Draf saja, bukan ujian terbit. Validasi struktur tidak menjamin ketepatan isi, kunci, atau pengecoh. Periksa setiap kutipan; contoh penerapan pada soal adalah tugas untuk dijawab, bukan fakta tambahan. Tidak ada penulisan ke database.",
  };
}

export function prepareLocalVideo(prepared: PreparedLocalSource) {
  // Use only recoverable complete excerpts; never pass an uncapped original document to the builder.
  const slides = buildVideoLesson({ title: prepared.source.title, text: prepared.excerpts.map(({ text }) => text).join("\n").slice(0, LOCAL_SOURCE_LIMIT) });
  return { slides, minutes: lessonMinutes(slides) };
}

const COACH_PROMPTS = [
  ["Interpretasi", "Apa gagasan utama pada kutipan ini, dan istilah mana yang perlu diperjelas sebelum diskusi?"],
  ["Analisis", "Bagian mana pada kutipan ini merupakan klaim, alasan, atau asumsi? Apa dasar pemilahan tersebut?"],
  ["Evaluasi", "Bukti apa yang mendukung klaim pada kutipan ini? Sumber primer apa yang perlu diperiksa untuk mengujinya?"],
  ["Inferensi", "Simpulan terbatas apa yang dapat ditarik dari kutipan ini, dan informasi apa yang masih kurang?"],
  ["Eksplanasi", "Bagaimana peserta dapat menjelaskan hubungan klaim dan alasan pada kutipan ini tanpa menambah fakta yang belum diperiksa?"],
  ["Regulasi diri", "Asumsi atau keberpihakan apa yang mungkin memengaruhi pembacaan kutipan ini? Bagian penalaran mana yang perlu ditinjau kembali?"],
] as const;

export function prepareLocalCoach(prepared: PreparedLocalSource) {
  const selected = prepared.ranked.slice(0, 3);
  return {
    questions: selected.length ? COACH_PROMPTS.map(([skill, prompt], index) => ({
      skill, prompt, excerpt: selected[index % selected.length]!,
    })) : [],
    note: "Pratinjau panduan untuk dosen: enam pola pertanyaan tetap dipasangkan dengan kutipan sumber. Bukan percakapan AI mahasiswa, tidak memberi jawaban akhir, tidak menilai mahasiswa, dan tidak menulis ke database.",
  };
}