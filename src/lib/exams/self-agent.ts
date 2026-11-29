/** @format */

/**
 * Agen soal mandiri: tidak memanggil layanan AI luar.
 *
 * Cara kerja:
 * 1. Mempelajari seluruh modul kelas (korpus mata kuliah): memecah kalimat,
 *    menghitung istilah kunci dengan TF-IDF antar-modul, menemukan definisi
 *    ("X adalah Y", "yang dimaksud dengan X ialah Y", ...) dan pasangan konsep
 *    yang sering muncul bersama.
 * 2. Menyusun soal dari modul fokus dengan beberapa pola (definisi, istilah,
 *    rumpang, pernyataan benar, dan uraian analisis/evaluasi/penerapan),
 *    memakai pengecoh dari konsep lain dalam mata kuliah yang sama.
 * 3. Memeriksa setiap soal (pilihan unik, jawaban tidak bocor di soal,
 *    jawaban benar berasal dari teks) sebelum dikembalikan.
 * 4. Belajar dari dosen: bobot pola dan istilah diperbarui dari soal yang
 *    dipertahankan (positif) dan dihapus (negatif).
 */

import type { GeneratedQuestion } from "./exams";

export const SELF_AGENT_MODEL = "agen-mandiri-v1";

export type AgentDoc = { id: string; title: string; text: string };

export type AgentPattern =
  | "definisi"
  | "istilah"
  | "rumpang"
  | "pernyataan"
  | "hubungan"
  | "evaluasi"
  | "penerapan"
  | "perbandingan";

export const AGENT_PATTERNS: AgentPattern[] = [
  "definisi",
  "istilah",
  "rumpang",
  "pernyataan",
  "hubungan",
  "evaluasi",
  "penerapan",
  "perbandingan",
];

export type AgentMeta = { pattern: AgentPattern; terms: string[] };
export type AgentQuestion = GeneratedQuestion & { meta: AgentMeta };

export type FeedbackSignal = { pattern: string; term: string | null; signal: number };

export type LearnedWeights = { pattern: Map<string, number>; term: Map<string, number> };

const STOPWORDS = new Set(
  `ada adalah agar akan aku anda antara apa apabila atas atau bagaimana bagi bahkan bahwa banyak baru beberapa begitu belum berbagai bersama besar bisa boleh buah bukan cara dalam dan dapat dari daripada demikian dengan di dia diri dua hal hanya harus hingga ia ialah ini itu jadi jika juga justru kali kalau kami kan karena kata ke kecil kembali kemudian kepada ketika kita lagi lain lalu lebih maka mana masih masing mau melalui memang memiliki menjadi menurut mereka merupakan meski misalnya mulai namun oleh pada para paling pula pun saat saja salah sama sampai sangat satu saya se sebagai sebagaimana sebelum sebuah secara sedang sehingga sejak seluruh semua seperti serta sesuai setelah setiap suatu sudah supaya tak tanpa tapi telah tentang tersebut tetapi tiap tidak tiga untuk usai walau yaitu yakni yang the of and to in for on is are be by bab halaman gambar tabel sumber lihat dll dsb mis contoh contohnya hal tersebut nya pertama kedua ketiga berikut berikutnya atas antara lain sebagainya`.split(
    /\s+/,
  ),
);

const DEFINITION_RE =
  /^(?:(?:jadi|dengan demikian|secara umum|secara sederhana|pada dasarnya),?\s+)?(?:yang dimaksud dengan\s+|pengertian\s+)?(.{3,70}?)\s+(adalah|merupakan|ialah|yaitu|diartikan sebagai|didefinisikan sebagai|dimaknai sebagai)\s+(.{20,320})$/i;

const NOISE_RE = /(gambar|tabel|halaman|hlm\.|lampiran|daftar pustaka|https?:|www\.|©|isbn)/i;

// ---------------------------------------------------------------------------
// Utilitas
// ---------------------------------------------------------------------------

function rng(seedText: string) {
  let h = 1779033703 ^ seedText.length;
  for (let i = 0; i < seedText.length; i++) {
    h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], rand: () => number): T[] {
  const copy = [...items];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [copy[i], copy[j]] = [copy[j]!, copy[i]!];
  }
  return copy;
}

export function normalize(text: string) {
  return text
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function words(text: string) {
  return normalize(text)
    .split(" ")
    .filter((w) => w.length > 0);
}

function cleanSentence(s: string) {
  return s
    .replace(/\s+/g, " ")
    .replace(/^[\s\-•*·\d.)(]+/, "")
    .trim();
}

function truncate(text: string, max: number) {
  if (text.length <= max) return text;
  const cut = text.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max * 0.6 ? space : max).replace(/[,;:]$/, "")}…`;
}

function capitalize(text: string) {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function splitSentences(text: string): string[] {
  return text
    .replace(/\r/g, "")
    .split(/(?<=[.!?])\s+(?=[A-Z0-9"“(])|\n{1,}/)
    .map(cleanSentence)
    .filter((s) => {
      if (s.length < 40 || s.length > 420) return false;
      if (NOISE_RE.test(s)) return false;
      const w = words(s);
      if (w.length < 7) return false;
      const letters = s.replace(/[^A-Za-z]/g, "").length;
      return letters / s.length > 0.6;
    });
}

// ---------------------------------------------------------------------------
// Belajar: membangun pengetahuan mata kuliah
// ---------------------------------------------------------------------------

export type Definition = { term: string; verb: string; meaning: string; sentence: string; docId: string };

export type Knowledge = {
  docs: Array<{ id: string; title: string; sentences: string[] }>;
  /** Skor istilah per dokumen (TF-IDF). */
  termScores: Map<string, Map<string, number>>;
  /** Skor istilah untuk seluruh mata kuliah. */
  courseTerms: Map<string, number>;
  definitions: Definition[];
  /** Pasangan istilah yang muncul dalam satu kalimat. */
  cooccurrence: Map<string, number>;
};

function candidateTerms(sentence: string): string[] {
  const w = words(sentence);
  const out: string[] = [];
  for (let n = 1; n <= 3; n++) {
    for (let i = 0; i + n <= w.length; i++) {
      const gram = w.slice(i, i + n);
      if (STOPWORDS.has(gram[0]!) || STOPWORDS.has(gram[n - 1]!)) continue;
      if (gram.some((g) => g.length < 3 || /^\d+$/.test(g))) continue;
      out.push(gram.join(" "));
    }
  }
  return out;
}

function cleanDefinitionTerm(raw: string) {
  const term = raw
    .replace(/["“”'‘’()]/g, "")
    .replace(/^(istilah|konsep|kata)\s+/i, "")
    .trim();
  const w = term.split(/\s+/);
  if (w.length > 6 || w.length === 0) return null;
  if (STOPWORDS.has(normalize(w[0]!)) && w.length === 1) return null;
  if (/^(hal|ini|itu|tersebut|mereka|kita|kami|dia|ia)$/i.test(term)) return null;
  if (/[,;:]/.test(term)) return null;
  return term;
}

export function learnCourse(docs: AgentDoc[]): Knowledge {
  const parsed = docs.map((d) => ({ id: d.id, title: d.title, sentences: splitSentences(d.text) }));

  const tf = new Map<string, Map<string, number>>();
  const df = new Map<string, number>();
  const cooccurrence = new Map<string, number>();
  for (const doc of parsed) {
    const counts = new Map<string, number>();
    for (const s of doc.sentences) {
      const terms = new Set(candidateTerms(s));
      for (const t of terms) counts.set(t, (counts.get(t) ?? 0) + 1);
    }
    tf.set(doc.id, counts);
    for (const t of counts.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  }

  const n = Math.max(parsed.length, 1);
  const termScores = new Map<string, Map<string, number>>();
  const courseTerms = new Map<string, number>();
  for (const doc of parsed) {
    const scores = new Map<string, number>();
    const counts = tf.get(doc.id)!;
    for (const [t, c] of counts) {
      if (c < 2) continue;
      const idf = Math.log(1 + n / (df.get(t) ?? 1));
      const specificity = 1 + 0.6 * (t.split(" ").length - 1);
      const score = c * idf * specificity;
      scores.set(t, score);
      courseTerms.set(t, (courseTerms.get(t) ?? 0) + c * specificity);
    }
    // Istilah yang tercakup oleh frasa lebih panjang dengan frekuensi sama dibuang.
    for (const t of [...scores.keys()]) {
      for (const other of scores.keys()) {
        if (other !== t && other.includes(t) && (counts.get(other) ?? 0) >= (counts.get(t) ?? 0)) {
          scores.delete(t);
          break;
        }
      }
    }
    termScores.set(doc.id, scores);
  }

  const definitions: Definition[] = [];
  const seenDef = new Set<string>();
  for (const doc of parsed) {
    for (const s of doc.sentences) {
      const m = DEFINITION_RE.exec(s);
      if (!m) continue;
      const term = cleanDefinitionTerm(m[1]!);
      if (!term) continue;
      const meaning = m[3]!.replace(/[.;]+$/, "").trim();
      if (words(meaning).length < 4) continue;
      const key = normalize(term);
      if (seenDef.has(key)) continue;
      seenDef.add(key);
      definitions.push({ term, verb: m[2]!.toLowerCase(), meaning, sentence: s, docId: doc.id });
    }
  }

  for (const doc of parsed) {
    const top = new Set(
      [...(termScores.get(doc.id) ?? new Map()).entries()]
        .sort((a, b) => b[1] - a[1])
        .slice(0, 40)
        .map(([t]) => t),
    );
    for (const s of doc.sentences) {
      const present = candidateTerms(s).filter((t) => top.has(t));
      const unique = [...new Set(present)];
      for (let i = 0; i < unique.length; i++) {
        for (let j = i + 1; j < unique.length; j++) {
          const a = unique[i]!;
          const b = unique[j]!;
          if (a.includes(b) || b.includes(a)) continue;
          const key = [a, b].sort().join("|");
          cooccurrence.set(key, (cooccurrence.get(key) ?? 0) + 1);
        }
      }
    }
  }

  return { docs: parsed, termScores, courseTerms, definitions, cooccurrence };
}

/** Bobot hasil belajar dari keputusan dosen (Laplace: (simpan+1)/(total+2), dinormalkan ke 1). */
export function learnFromFeedback(signals: FeedbackSignal[]): LearnedWeights {
  const tally = (key: (s: FeedbackSignal) => string | null) => {
    const pos = new Map<string, number>();
    const neg = new Map<string, number>();
    for (const s of signals) {
      const k = key(s);
      if (!k) continue;
      if (s.signal > 0) pos.set(k, (pos.get(k) ?? 0) + s.signal);
      else neg.set(k, (neg.get(k) ?? 0) - s.signal);
    }
    const out = new Map<string, number>();
    for (const k of new Set([...pos.keys(), ...neg.keys()])) {
      const p = pos.get(k) ?? 0;
      const q = neg.get(k) ?? 0;
      out.set(k, ((p + 1) / (p + q + 2)) * 2);
    }
    return out;
  };
  return {
    pattern: tally((s) => s.pattern),
    term: tally((s) => (s.term ? normalize(s.term) : null)),
  };
}

// ---------------------------------------------------------------------------
// Menyusun soal
// ---------------------------------------------------------------------------

type Candidate = { question: AgentQuestion; score: number };

function validMultipleChoice(q: { prompt: string; options: string[]; correctOption: number }) {
  const norm = q.options.map(normalize);
  if (new Set(norm).size !== norm.length) return false;
  if (norm.some((o) => o.length === 0)) return false;
  const answer = norm[q.correctOption]!;
  // Jawaban tidak boleh tertulis utuh di dalam soal.
  if (answer.length > 3 && normalize(q.prompt).includes(answer)) return false;
  return true;
}

function placeAnswer(correct: string, distractors: string[], rand: () => number) {
  const options = shuffled([correct, ...distractors.slice(0, 3)], rand);
  return { options, correctOption: options.indexOf(correct) };
}

export function generateSelfQuestions(input: {
  knowledge: Knowledge;
  focusDocId: string;
  multipleChoice: number;
  essay: number;
  seed: string;
  instruction?: string | undefined;
  weights?: LearnedWeights | undefined;
  avoidPrompts?: string[] | undefined;
}): AgentQuestion[] {
  const { knowledge } = input;
  const rand = rng(input.seed);
  const doc = knowledge.docs.find((d) => d.id === input.focusDocId);
  if (!doc) return [];
  const title = doc.title;
  const patternWeight = (p: AgentPattern) => input.weights?.pattern.get(p) ?? 1;
  const termWeight = (t: string) => input.weights?.term.get(normalize(t)) ?? 1;
  const focusWords = new Set(words(input.instruction ?? "").filter((w) => w.length > 3 && !STOPWORDS.has(w)));
  const focusBoost = (text: string) => {
    if (focusWords.size === 0) return 1;
    const hits = words(text).filter((w) => focusWords.has(w)).length;
    return 1 + Math.min(hits, 3) * 0.8;
  };
  const avoid = new Set((input.avoidPrompts ?? []).map(normalize));

  const scores = knowledge.termScores.get(doc.id) ?? new Map<string, number>();
  const topTerms = [...scores.entries()]
    .map(([t, s]) => [t, s * termWeight(t) * focusBoost(t)] as const)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 40)
    .map(([t]) => t);
  const termRank = new Map(topTerms.map((t, i) => [t, 1 / (1 + i * 0.15)]));

  const allTerms = [...knowledge.courseTerms.entries()].sort((a, b) => b[1] - a[1]).map(([t]) => t);
  const docDefs = knowledge.definitions.filter((d) => d.docId === doc.id);
  const courseDefs = knowledge.definitions;

  const sentenceScore = (s: string) => {
    const terms = new Set(candidateTerms(s));
    let sc = 0;
    for (const t of terms) sc += termRank.get(t) ?? 0;
    return (sc / Math.sqrt(words(s).length)) * focusBoost(s);
  };
  const rankedSentences = [...new Set(doc.sentences)]
    .map((s) => ({ s, score: sentenceScore(s) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score);

  const mc: Candidate[] = [];
  const essays: Candidate[] = [];

  // Pola 1 & 2: definisi dan istilah.
  for (const def of docDefs) {
    const others = shuffled(
      courseDefs.filter((d) => normalize(d.term) !== normalize(def.term)),
      rand,
    ).sort((a, b) => Number(b.docId === doc.id) - Number(a.docId === doc.id));
    const base = termWeight(def.term) * focusBoost(def.sentence);
    if (others.length >= 3) {
      const correct = capitalize(truncate(def.meaning, 220));
      const placed = placeAnswer(
        correct,
        others.map((o) => capitalize(truncate(o.meaning, 220))),
        rand,
      );
      const q = {
        kind: "pilihan_ganda" as const,
        prompt: `Berdasarkan materi “${title}”, apa yang dimaksud dengan ${def.term}?`,
        ...placed,
        explanation: `${capitalize(def.term)} ${def.verb} ${def.meaning}.`,
        sourceExcerpt: truncate(def.sentence, 800),
        meta: { pattern: "definisi" as const, terms: [def.term] },
      };
      if (validMultipleChoice(q)) mc.push({ question: q, score: 3 * base * patternWeight("definisi") });
    }
    const termDistractors = [
      ...others.map((o) => o.term),
      ...allTerms.filter((t) => !normalize(def.meaning).includes(t)),
    ]
      .map((t) => capitalize(t))
      .filter((t, i, arr) => normalize(t) !== normalize(def.term) && arr.findIndex((x) => normalize(x) === normalize(t)) === i);
    if (termDistractors.length >= 3) {
      const placed = placeAnswer(capitalize(def.term), termDistractors.slice(0, 3), rand);
      const q = {
        kind: "pilihan_ganda" as const,
        prompt: `Perhatikan pengertian berikut: “${capitalize(truncate(def.meaning, 300))}”. Istilah yang tepat untuk pengertian tersebut adalah …`,
        ...placed,
        explanation: `Materi menyatakan: ${def.sentence}`,
        sourceExcerpt: truncate(def.sentence, 800),
        meta: { pattern: "istilah" as const, terms: [def.term] },
      };
      if (validMultipleChoice(q)) mc.push({ question: q, score: 2.4 * base * patternWeight("istilah") });
    }
  }

  // Pola 3: kalimat rumpang pada istilah kunci.
  for (const { s, score } of rankedSentences.slice(0, 60)) {
    const present = topTerms.filter((t) => normalize(s).includes(t));
    const key = present.sort((a, b) => b.length - a.length)[0];
    if (!key) continue;
    const re = new RegExp(`\\b${key.split(" ").map((w) => w.replace(/[-]/g, "\\-")).join("\\s+")}\\b`, "i");
    const match = re.exec(s);
    if (!match) continue;
    const blanked = s.replace(re, "……");
    const sameSize = allTerms.filter(
      (t) => t !== key && !normalize(s).includes(t) && Math.abs(t.split(" ").length - key.split(" ").length) <= 1,
    );
    const distractors = shuffled(sameSize.slice(0, 12), rand).slice(0, 3);
    if (distractors.length < 3) continue;
    const placed = placeAnswer(match[0], distractors, rand);
    const q = {
      kind: "pilihan_ganda" as const,
      prompt: `Lengkapi pernyataan berikut sesuai materi “${title}”: “${blanked}”`,
      ...placed,
      explanation: `Kalimat lengkap pada materi: ${s}`,
      sourceExcerpt: truncate(s, 800),
      meta: { pattern: "rumpang" as const, terms: [key] },
    };
    if (validMultipleChoice(q)) mc.push({ question: q, score: 1.6 * score * termWeight(key) * patternWeight("rumpang") });
  }

  // Pola 4: pilih pernyataan yang benar; pengecoh dibuat dengan menukar istilah kunci.
  const statementPool = rankedSentences.filter((x) => x.s.length <= 260).slice(0, 30);
  for (const { s, score } of statementPool) {
    const falsified: string[] = [];
    for (const other of shuffled(statementPool, rand)) {
      if (other.s === s || falsified.length >= 3) continue;
      const inside = topTerms.filter((t) => normalize(other.s).includes(t)).sort((a, b) => b.length - a.length);
      const swapFrom = inside[0];
      const swapTo = topTerms.find((t) => t !== swapFrom && !normalize(other.s).includes(t) && swapFrom && !t.includes(swapFrom) && !swapFrom.includes(t));
      if (!swapFrom || !swapTo) continue;
      const re = new RegExp(`\\b${swapFrom.split(" ").join("\\s+")}\\b`, "i");
      const changed = other.s.replace(re, (m) => (/^[A-Z]/.test(m) ? capitalize(swapTo) : swapTo));
      if (changed !== other.s) falsified.push(changed);
    }
    if (falsified.length < 3) continue;
    const placed = placeAnswer(s, falsified, rand);
    const terms = topTerms.filter((t) => normalize(s).includes(t)).slice(0, 2);
    const q = {
      kind: "pilihan_ganda" as const,
      prompt: `Manakah pernyataan berikut yang sesuai dengan materi “${title}”?`,
      ...placed,
      explanation: `Pernyataan yang sesuai tertulis pada materi. Pilihan lain mengganti konsep kunci sehingga maknanya keliru.`,
      sourceExcerpt: truncate(s, 800),
      meta: { pattern: "pernyataan" as const, terms },
    };
    if (validMultipleChoice(q)) mc.push({ question: q, score: 1.2 * score * patternWeight("pernyataan") });
  }

  // Uraian: analisis hubungan, perbandingan, evaluasi, penerapan.
  const defOf = (t: string) => courseDefs.find((d) => normalize(d.term) === normalize(t));
  const evidence = (a: string, b?: string) =>
    doc.sentences.filter((s) => normalize(s).includes(normalize(a)) && (!b || normalize(s).includes(normalize(b)))).slice(0, 2);

  const pairs = [...knowledge.cooccurrence.entries()]
    .map(([k, c]) => ({ pair: k.split("|") as [string, string], c }))
    .filter(({ pair }) => termRank.has(pair[0]) && termRank.has(pair[1]))
    .map(({ pair, c }) => ({ pair, score: c * (termRank.get(pair[0])! + termRank.get(pair[1])!) }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);
  for (const { pair, score } of pairs) {
    const [a, b] = pair;
    const ev = evidence(a, b);
    const da = defOf(a);
    const db = defOf(b);
    const guidance = [
      "Unsur jawaban yang diharapkan:",
      `1. Menjelaskan ${a}${da ? ` (materi: ${truncate(da.meaning, 160)})` : ""}.`,
      `2. Menjelaskan ${b}${db ? ` (materi: ${truncate(db.meaning, 160)})` : ""}.`,
      `3. Menguraikan hubungan keduanya sesuai materi${ev[0] ? `, mis. “${truncate(ev[0], 220)}”` : ""}.`,
      "4. Memberi contoh nyata yang relevan dan argumen yang runtut.",
      "Skor tinggi: keempat unsur lengkap dan akurat; skor sedang: dua-tiga unsur; skor rendah: hanya definisi.",
    ].join("\n");
    essays.push({
      question: {
        kind: "uraian",
        prompt: `Analisislah hubungan antara ${a} dan ${b} sebagaimana dibahas dalam materi “${title}”. Dukung analisis Anda dengan satu contoh nyata.`,
        guidance,
        sourceExcerpt: truncate(ev.join(" "), 800),
        meta: { pattern: "hubungan", terms: [a, b] },
      },
      score: 2 * score * patternWeight("hubungan") * focusBoost(`${a} ${b}`),
    });
  }

  for (let i = 0; i + 1 < docDefs.length && i < 8; i += 2) {
    const a = docDefs[i]!;
    const b = docDefs[i + 1]!;
    essays.push({
      question: {
        kind: "uraian",
        prompt: `Bandingkan ${a.term} dan ${b.term} berdasarkan materi “${title}”. Uraikan persamaan, perbedaan, dan mengapa keduanya penting dipahami.`,
        guidance: [
          "Unsur jawaban yang diharapkan:",
          `1. Pengertian ${a.term}: ${truncate(a.meaning, 200)}.`,
          `2. Pengertian ${b.term}: ${truncate(b.meaning, 200)}.`,
          "3. Minimal satu persamaan dan satu perbedaan yang tepat.",
          "4. Alasan pentingnya kedua konsep, didukung contoh.",
        ].join("\n"),
        sourceExcerpt: truncate(`${a.sentence} ${b.sentence}`, 800),
        meta: { pattern: "perbandingan", terms: [a.term, b.term] },
      },
      score: 1.8 * patternWeight("perbandingan") * termWeight(a.term) * focusBoost(`${a.sentence} ${b.sentence}`),
    });
  }

  for (const { s, score } of rankedSentences.slice(0, 8)) {
    const terms = topTerms.filter((t) => normalize(s).includes(t)).slice(0, 2);
    essays.push({
      question: {
        kind: "uraian",
        prompt: `Evaluasilah pernyataan berikut dari materi “${title}”: “${s}” Apakah Anda setuju? Kemukakan alasan, bukti, dan kemungkinan pandangan yang berbeda.`,
        guidance: [
          "Unsur jawaban yang diharapkan:",
          "1. Sikap/posisi yang jelas terhadap pernyataan.",
          "2. Alasan logis yang didukung isi materi atau fakta yang dapat diverifikasi.",
          "3. Mempertimbangkan pandangan lain (kontra-argumen) secara adil.",
          "4. Kesimpulan yang konsisten dengan alasan.",
        ].join("\n"),
        sourceExcerpt: truncate(s, 800),
        meta: { pattern: "evaluasi", terms },
      },
      score: 1.4 * score * patternWeight("evaluasi"),
    });
  }

  for (const t of topTerms.slice(0, 8)) {
    const ev = evidence(t);
    if (ev.length === 0) continue;
    const def = defOf(t);
    essays.push({
      question: {
        kind: "uraian",
        prompt: `Bagaimana ${t} dapat diterapkan dalam kehidupan kampus atau masyarakat? Jelaskan melalui satu kasus konkret dan analisis dampaknya.`,
        guidance: [
          "Unsur jawaban yang diharapkan:",
          `1. Pemahaman tentang ${t}${def ? ` (materi: ${truncate(def.meaning, 180)})` : ` sesuai materi, mis. “${truncate(ev[0]!, 200)}”`}.`,
          "2. Kasus konkret yang relevan dan dijelaskan dengan jelas.",
          "3. Analisis dampak positif/negatif penerapannya.",
          "4. Saran atau sikap yang dapat dipertanggungjawabkan.",
        ].join("\n"),
        sourceExcerpt: truncate(ev.join(" "), 800),
        meta: { pattern: "penerapan", terms: [t] },
      },
      score: 1.2 * (termRank.get(t) ?? 0.5) * patternWeight("penerapan") * termWeight(t),
    });
  }

  return [...pick(mc, input.multipleChoice, rand, avoid), ...pick(essays, input.essay, rand, avoid)];
}

/** Memilih soal terbaik dengan variasi pola dan tanpa mengulang istilah/kalimat yang sama. */
function pick(candidates: Candidate[], count: number, rand: () => number, avoid: Set<string>): AgentQuestion[] {
  const jittered = candidates
    .filter((c) => !avoid.has(normalize(c.question.prompt)))
    .map((c) => ({ ...c, score: c.score * (0.75 + rand() * 0.5) }))
    .sort((a, b) => b.score - a.score);
  const chosen: AgentQuestion[] = [];
  const usedTerms = new Set<string>();
  const usedExcerpts = new Set<string>();
  const patternCount = new Map<string, number>();
  for (const pass of [0, 1]) {
    for (const c of jittered) {
      if (chosen.length >= count) break;
      if (chosen.includes(c.question)) continue;
      const termKey = c.question.meta.terms.map(normalize).join("|");
      const excerpt = normalize(c.question.sourceExcerpt);
      if (excerpt && usedExcerpts.has(excerpt)) continue;
      if (termKey && usedTerms.has(termKey) && pass === 0) continue;
      const pc = patternCount.get(c.question.meta.pattern) ?? 0;
      if (pass === 0 && pc >= Math.max(2, Math.ceil(count / 2))) continue;
      chosen.push(c.question);
      usedTerms.add(termKey);
      if (excerpt) usedExcerpts.add(excerpt);
      patternCount.set(c.question.meta.pattern, pc + 1);
    }
  }
  return chosen;
}

export function knowledgeSummary(knowledge: Knowledge, focusDocId: string) {
  const scores = knowledge.termScores.get(focusDocId) ?? new Map<string, number>();
  return {
    modules: knowledge.docs.length,
    sentences: knowledge.docs.reduce((n, d) => n + d.sentences.length, 0),
    concepts: knowledge.courseTerms.size,
    definitions: knowledge.definitions.length,
    topConcepts: [...scores.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([t]) => t),
  };
}
