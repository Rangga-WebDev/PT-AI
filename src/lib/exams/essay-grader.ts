/** @format */

/**
 * Agen pemeriksa uraian mandiri (tanpa layanan AI luar).
 *
 * Skor = gabungan berbobot dari:
 * - cakupan konsep: istilah penting dari pedoman penskoran, kutipan sumber,
 *   dan soal yang muncul dalam jawaban (dengan pencocokan kata dasar sederhana);
 * - unsur pedoman: tiap butir "1. … 2. …" dianggap terpenuhi bila sebagian
 *   istilahnya muncul;
 * - penalaran: penanda alasan, contoh, kontra-argumen, dan kesimpulan;
 * - kecukupan panjang.
 * Jawaban kosong, terlalu pendek, atau sekadar menyalin soal mendapat nol.
 */

import { normalize } from "./self-agent";

const STOP = new Set(
  `yang dan atau dengan untuk dari pada dalam ke di ini itu adalah merupakan ialah yaitu sebagai oleh juga tidak akan dapat bisa harus lebih serta bahwa karena agar maka jika para setiap suatu sebuah secara tersebut mereka kita kami anda jawaban unsur diharapkan materi menjelaskan menguraikan memberi minimal satu dua tiga skor tinggi sedang rendah hanya sesuai mis contoh nyata relevan jelas`.split(
    /\s+/,
  ),
);

const REASONING = [
  { label: "alasan", re: /\b(karena|sebab|oleh karena itu|alasannya|dikarenakan|hal ini menunjukkan)\b/ },
  { label: "contoh", re: /\b(contoh|misalnya|seperti|sebagai contoh|kasus|di desa|di kampus|di masyarakat)\b/ },
  { label: "pandangan lain", re: /\b(namun|akan tetapi|meskipun|walaupun|di sisi lain|sebaliknya|sebagian pihak)\b/ },
  { label: "kesimpulan", re: /\b(jadi|dengan demikian|kesimpulannya|maka dari itu|oleh sebab itu|sehingga)\b/ },
];

function stem(word: string) {
  let w = word;
  for (const suffix of ["nya", "lah", "kah", "kan", "an", "i"]) {
    if (w.length > suffix.length + 4 && w.endsWith(suffix)) {
      w = w.slice(0, -suffix.length);
      break;
    }
  }
  for (const prefix of ["mem", "men", "meng", "meny", "me", "ber", "di", "ter", "pe", "per", "pen", "pem", "ke", "se"]) {
    if (w.length > prefix.length + 4 && w.startsWith(prefix)) return w.slice(prefix.length);
  }
  return w;
}

function contentStems(text: string) {
  return normalize(text)
    .split(" ")
    .filter((w) => w.length > 3 && !STOP.has(w) && !/^\d+$/.test(w))
    .map(stem);
}

export type EssayGrade = { score: number; ratio: number; feedback: string };

export function gradeEssay(input: {
  answer: string;
  points: number;
  prompt: string;
  guidance: string;
  sourceExcerpt?: string | undefined;
}): EssayGrade {
  const answer = (input.answer ?? "").trim();
  const answerStems = contentStems(answer);
  const answerSet = new Set(answerStems);
  if (answerStems.length < 8) {
    return { score: 0, ratio: 0, feedback: "Jawaban kosong atau terlalu singkat untuk dinilai." };
  }
  const promptSet = new Set(contentStems(input.prompt));
  const novel = answerStems.filter((s) => !promptSet.has(s));
  if (novel.length < 5) {
    return { score: 0, ratio: 0, feedback: "Jawaban hanya mengulang soal tanpa penjelasan." };
  }

  // Cakupan konsep dari pedoman dan kutipan sumber.
  const reference = [...new Set([...contentStems(input.guidance), ...contentStems(input.sourceExcerpt ?? "")])];
  const covered = reference.filter((s) => answerSet.has(s));
  const coverage = reference.length ? Math.min(1, covered.length / Math.max(6, reference.length * 0.45)) : 0.6;

  // Butir pedoman ("1. …").
  const items = input.guidance
    .split(/\n|(?=\b\d+\.\s)/)
    .map((l) => l.replace(/^\s*\d+\.\s*/, "").trim())
    .filter((l) => l.length > 8 && !/^unsur jawaban|^skor /i.test(l));
  const met: string[] = [];
  const missed: string[] = [];
  for (const item of items) {
    const stems = [...new Set(contentStems(item))];
    if (stems.length === 0) continue;
    const hit = stems.filter((s) => answerSet.has(s)).length / stems.length;
    const reasoningItem = REASONING.find((r) => item.toLowerCase().includes(r.label.split(" ")[0]!));
    if (hit >= 0.34 || (reasoningItem && reasoningItem.re.test(answer.toLowerCase()))) met.push(item);
    else missed.push(item);
  }
  const itemScore = items.length ? met.length / items.length : coverage;

  const lower = answer.toLowerCase();
  const reasoningFound = REASONING.filter((r) => r.re.test(lower));
  const reasoning = reasoningFound.length / REASONING.length;

  const length = Math.min(1, answerStems.length / 60);

  const ratio = Math.max(0, Math.min(1, 0.35 * coverage + 0.3 * itemScore + 0.2 * reasoning + 0.15 * length));
  const score = Math.round(ratio * input.points * 2) / 2;

  const lacking = REASONING.filter((r) => !reasoningFound.includes(r)).map((r) => r.label);
  const notes = [
    `Cakupan konsep ${Math.round(coverage * 100)}%.`,
    items.length ? `Unsur pedoman terpenuhi ${met.length}/${items.length}.` : "",
    missed.length ? `Belum tampak: ${missed.slice(0, 2).map((m) => m.slice(0, 90)).join("; ")}.` : "",
    lacking.length ? `Perkuat: ${lacking.join(", ")}.` : "Penalaran lengkap (alasan, contoh, pandangan lain, kesimpulan).",
  ].filter(Boolean);
  return { score, ratio, feedback: notes.join(" ") };
}

/**
 * Penilaian respons terbuka PINTARA (kasus, argumen). Pedoman rubrik bersifat
 * umum, sehingga bobot lebih besar diberikan pada relevansi terhadap soal,
 * penalaran, dan kedalaman; cakupan pedoman tetap dihitung.
 */
export function gradeOpenResponse(input: { answer: string; prompt: string; guidance: string }): {
  ratio: number;
  feedback: string;
} {
  const base = gradeEssay({ ...input, points: 1 });
  const answerStems = contentStems(input.answer ?? "");
  if (answerStems.length < 8) return { ratio: 0, feedback: base.feedback };
  const answerSet = new Set(answerStems);
  const promptStems = [...new Set(contentStems(input.prompt))];
  const relevance = promptStems.length
    ? Math.min(1, promptStems.filter((s) => answerSet.has(s)).length / Math.max(3, promptStems.length * 0.35))
    : 0.6;
  const lower = (input.answer ?? "").toLowerCase();
  const reasoning = REASONING.filter((r) => r.re.test(lower)).length / REASONING.length;
  const depth = Math.min(1, answerStems.length / 45);
  const ratio = Math.max(0, Math.min(1, 0.3 * relevance + 0.3 * reasoning + 0.2 * depth + 0.2 * Math.sqrt(base.ratio)));
  return {
    ratio,
    feedback: `Relevansi ${Math.round(relevance * 100)}%, penalaran ${Math.round(reasoning * 100)}%, kedalaman ${Math.round(depth * 100)}%. ${base.feedback}`,
  };
}
