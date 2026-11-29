/** @format */

/**
 * Penilai berbasis validator (Instrumen 1 — Tes Kemampuan Berpikir Kritis
 * Kewarganegaraan). Setiap jawaban dinilai pada keterampilan yang diukurnya
 * dengan empat unsur (U1–U4) yang dirumuskan dari naskah peneliti, lalu
 * dikonversi memakai tabel Bagian G: kosong = 0, 0–1 unsur = 1, n unsur = n.
 *
 * Agen ini menandai unsur dari penanda bahasa (bukan memahami makna), sehingga
 * hasilnya adalah usulan yang wajib ditinjau penilai manusia.
 */

import { SKILLS } from "@/lib/research/critical-thinking-test";

export type Skill = (typeof SKILLS)[number];

type Detector = { label: string; test: (a: Analysis) => boolean };

type Analysis = {
  text: string;
  lower: string;
  words: number;
  sentences: string[];
  reasons: number;
  copied: number;
};

const has = (re: RegExp) => (a: Analysis) => re.test(a.lower);
const count = (re: RegExp, a: Analysis) => (a.lower.match(re) ?? []).length;

const REASON = /\b(karena|sebab|dikarenakan|alasan(nya)?|oleh karena itu|hal ini (menunjukkan|berarti)|pertama|kedua|ketiga|selain itu|di samping itu)\b/g;
const STANCE = /\b(saya (memilih|setuju|tidak setuju|berpendapat|mendukung|menolak|condong)|menurut saya|pendirian saya|sikap saya|saya (lebih )?(menerima|sepakat))\b/;
const BASE = /\b(pancasila|sila (pertama|kedua|ketiga|keempat|kelima|ke-?\d)|uud|undang-undang|pasal \d+|peraturan|hak asasi|musyawarah|keadilan sosial|kemanusiaan|persatuan|ketuhanan|konstitusi)\b/;
const LINK = /\b(sesuai dengan|sejalan dengan|mencerminkan|berdasarkan|sebagaimana|selaras dengan|karena (sila|pasal|nilai))\b/;
const CONCLUDE = /\b(jadi|dengan demikian|kesimpulannya|maka dari itu|oleh sebab itu|singkatnya|pada akhirnya)\b/;
const OBJECTION = /\b(keberatan|pihak lain (mungkin|bisa|dapat)|sebagian (orang|pihak)|ada yang berpendapat|kritik(an)?|bantahan|di sisi lain)\b/;
const RESPONSE = /\b(namun|akan tetapi|tetapi|tanggapan saya|menanggapi|meskipun demikian|walaupun begitu)\b/;
const HEDGE = /\b(belum (dapat|bisa) (dipastikan|disimpulkan)|belum pasti|kemungkinan|bersyarat|tidak (dapat|bisa) langsung|sebagian|beragam|cenderung|tergantung)\b/;
const ABSOLUTE = /\b(pasti (benar|hoaks|salah|bohong)|seluruh(nya)? (siap|menolak)|semua (siap|menolak))\b/;
const CONDITION = /\b(jika|apabila|asalkan|dengan syarat|selama|kalau|bila)\b/;
const CHAIN = /\b(karena|sehingga|maka|oleh karena itu|hal ini menunjukkan|dari .{3,40} dapat)\b/;
const MORE_EVIDENCE = /\b(perlu|diperlukan|membutuhkan|masih (perlu|dibutuhkan))\b.{0,60}\b(data|bukti|keterangan|informasi|sumber|dokumen|survei|konfirmasi)\b/;
const VERIFY = /\b(memeriksa|mengecek|cek|verifikasi|konfirmasi|menelusuri)\b.{0,80}\b(sumber (resmi|primer|asli)|lembaga|instansi|dokumen resmi|situs resmi|kementerian|pemerintah|jdih|peraturan aslinya)\b|\b(sumber (resmi|primer)|situs resmi|dokumen resmi)\b/;
const JUDGE = /\b(tidak (dapat|bisa) dipercaya|belum (dapat|bisa) dipercaya|tidak sahih|sahih|meragukan|lemah|kuat|valid|tidak valid|hoaks|menyesatkan|kredibel|tidak kredibel)\b/;
const SHARE_NOT_PROOF = /\b(banyak(nya)? (dibagikan|disebarkan|yang membagikan)|viral|ramai dibagikan)\b.{0,60}\b(bukan|tidak)\b/;
const WEAKNESS = /\b(kelemahan|kekurangan|celah|kurang|belum mempertimbangkan|kekeliruan|kesalahan)\b/g;
const BIAS = /\b(keberpihakan|berpihak|bias|subjektif|memihak|prasangka)\b/;
const ASSUMPTION = /\b(asumsi|anggapan|mengandaikan|menganggap|saya berasumsi)\b/;
const CORRECTION = /\b(perbaikan(nya)?|saya (ubah|perbaiki|revisi|ganti|tambahkan)|seharusnya|semestinya|sebaiknya saya|menjadi:?)\b.{10,}/;
const CRITERIA = /\b(kriteria|ukuran|tolok ukur|dilihat dari|dari segi|aspek)\b/;
const STRENGTH = /\b(kekuatan|kelebihan|keunggulan|sudah (baik|tepat|jelas))\b/;
const FACT = /\bfakta\b/g;
const OPINION = /\bopini\b/g;
const ASSUMP = /\basumsi\b/g;
const BASIS = /\b(dapat (diperiksa|dibuktikan|diverifikasi)|penilaian (pihak|pribadi)|anggapan (yang )?(tidak tertulis|tersirat)|tersirat)\b/;
const PARTIES = /\b(pemerintah|warga|masyarakat|pedagang|paguyuban|pengusaha|mahasiswa|kampus|pengemudi|pembicara|pihak|dosen|siswa|sekolah)\b/g;
const CONFLICT = /\b(benturan|pertentangan|kepentingan|perbedaan|di satu sisi|di sisi lain|sedangkan|sementara itu|berbeda|tarik[- ]menarik)\b/;
const DIFFERENCE = /\b(perbedaan(nya)?|berbeda (pada|dalam|di)|titik (perbedaan|beda)|letak perbedaan)\b/;

export const VALIDATOR_ELEMENTS: Record<Skill, Detector[]> = {
  Interpretasi: [
    { label: "Pokok persoalan dirumuskan sebagai benturan kepentingan, bukan mengulang isi", test: has(CONFLICT) },
    { label: "Kehendak/isi pihak atau pengaturan pertama diuraikan", test: (a) => count(PARTIES, a) >= 1 && a.words >= 25 },
    { label: "Kehendak pihak lain atau hal yang belum diatur diuraikan", test: (a) => count(PARTIES, a) >= 2 || /belum (diatur|dijelaskan|mengatur)/.test(a.lower) },
    { label: "Dirumuskan dengan kalimat sendiri (salinan utuh ≤ 1 kalimat)", test: (a) => a.copied <= 1 && a.words >= 20 },
  ],
  Analisis: [
    { label: "Unsur pertama dipilah tepat (fakta / pendirian pertama)", test: (a) => count(FACT, a) >= 1 || count(PARTIES, a) >= 1 },
    { label: "Unsur kedua dipilah tepat (opini / pendirian kedua)", test: (a) => count(OPINION, a) >= 1 || count(PARTIES, a) >= 2 },
    { label: "Unsur ketiga dipilah tepat (asumsi / pendirian ketiga)", test: (a) => count(ASSUMP, a) >= 1 || count(PARTIES, a) >= 3 },
    { label: "Dasar penggolongan atau titik perbedaan dijelaskan", test: (a) => BASIS.test(a.lower) || DIFFERENCE.test(a.lower) },
  ],
  Evaluasi: [
    { label: "Penilaian dinyatakan tegas", test: has(JUDGE) },
    { label: "Sekurang-kurangnya dua alasan berbeda", test: (a) => a.reasons >= 2 },
    { label: "Alasan ketiga / kelemahan atau celah dikenali", test: (a) => a.reasons >= 3 || count(WEAKNESS, a) >= 1 || SHARE_NOT_PROOF.test(a.lower) },
    { label: "Langkah pemeriksaan ke sumber primer atau kriteria penilaian dinyatakan", test: (a) => VERIFY.test(a.lower) || CRITERIA.test(a.lower) || (STRENGTH.test(a.lower) && count(WEAKNESS, a) >= 1) },
  ],
  Inferensi: [
    { label: "Simpulan tidak melampaui bukti (bersyarat, tidak mutlak)", test: (a) => HEDGE.test(a.lower) && !ABSOLUTE.test(a.lower) },
    { label: "Syarat yang dapat mengubah simpulan dinyatakan", test: has(CONDITION) },
    { label: "Rantai penalaran dari bukti ke simpulan tampak", test: (a) => CHAIN.test(a.lower) && a.sentences.length >= 2 },
    { label: "Bukti/keterangan tambahan yang diperlukan disebut", test: has(MORE_EVIDENCE) },
  ],
  Eksplanasi: [
    { label: "Pendirian jelas", test: has(STANCE) },
    { label: "Sekurang-kurangnya dua alasan relevan", test: (a) => a.reasons >= 2 },
    { label: "Dasar nilai Pancasila/ketentuan disebut dan dikaitkan", test: (a) => BASE.test(a.lower) && (LINK.test(a.lower) || a.reasons >= 1) },
    { label: "Runtut (pendirian–alasan–dasar–simpulan) atau keberatan ditanggapi", test: (a) => (STANCE.test(a.lower) && CONCLUDE.test(a.lower)) || (OBJECTION.test(a.lower) && RESPONSE.test(a.lower)) },
  ],
  "Regulasi diri": [
    { label: "Kelemahan pertama menunjuk bagian argumen", test: (a) => count(WEAKNESS, a) >= 1 },
    { label: "Kelemahan kedua atau keberpihakan dikenali", test: (a) => count(WEAKNESS, a) >= 2 || BIAS.test(a.lower) },
    { label: "Asumsi yang dipergunakan disebut", test: has(ASSUMPTION) },
    { label: "Perbaikan/koreksi ditulis isinya", test: has(CORRECTION) },
  ],
};

const STAGE_TO_SKILL: Record<string, Skill> = {
  interpretation: "Interpretasi",
  analysis: "Analisis",
  evaluation: "Evaluasi",
  inference: "Inferensi",
  explanation: "Eksplanasi",
  reflection: "Regulasi diri",
  self_regulation: "Regulasi diri",
};

export function skillFromKey(key: string | null | undefined): Skill | null {
  return key ? (STAGE_TO_SKILL[key] ?? null) : null;
}

/** Menebak keterampilan dari kata kerja perintah soal. */
export function skillFromPrompt(prompt: string): Skill {
  const p = prompt.toLowerCase();
  if (/periksa(lah)? kembali|kelemahan .*argumen|refleksi|keberpihakan|koreksi/.test(p)) return "Regulasi diri";
  if (/simpulan|simpulkan|menyimpulkan|inferensi/.test(p)) return "Inferensi";
  if (/nilailah|evaluasi(lah)?|kesahihan|kekuatan dan kelemahan|setuju/.test(p)) return "Evaluasi";
  if (/susunlah argumen|tentukan sikap|pendirian|bandingkan|terapkan|penerapan|bagaimana .* diterapkan/.test(p)) return "Eksplanasi";
  if (/analisis(lah)?|pilahlah|identifikasi|hubungan antara|fakta|opini/.test(p)) return "Analisis";
  return "Interpretasi";
}

function analyse(answer: string, sourceText = ""): Analysis {
  const text = answer.trim();
  const lower = text.toLowerCase();
  const sentences = text.split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter((s) => s.length > 15);
  const src = sourceText.toLowerCase().replace(/\s+/g, " ");
  const copied = src
    ? sentences.filter((s) => s.length > 40 && src.includes(s.toLowerCase().replace(/\s+/g, " ").replace(/[.!?]$/, ""))).length
    : 0;
  const matches = lower.match(REASON) ?? [];
  const reasons = Math.max(new Set(matches).size, Math.ceil(matches.length / 2));
  return { text, lower, words: text.split(/\s+/).filter(Boolean).length, sentences, reasons, copied };
}

export type ValidatorGrade = {
  skill: Skill;
  elements: { label: string; met: boolean }[];
  blank: boolean;
  /** Skor butir 0–4 sesuai tabel konversi Bagian G. */
  itemScore: number;
  /** Persentase 0–100 (skor ÷ 4). */
  percent: number;
  feedback: string;
};

export function gradeWithValidator(input: { answer: string; skill: Skill; sourceText?: string | undefined }): ValidatorGrade {
  const a = analyse(input.answer ?? "", input.sourceText);
  const blank = a.words < 8;
  const elements = VALIDATOR_ELEMENTS[input.skill].map((d) => ({ label: d.label, met: !blank && d.test(a) }));
  const n = elements.filter((e) => e.met).length;
  const itemScore = blank ? 0 : n >= 2 ? n : 1;
  const missing = elements.flatMap((e, i) => (e.met ? [] : [`U${i + 1}: ${e.label}`]));
  return {
    skill: input.skill,
    elements,
    blank,
    itemScore,
    percent: (itemScore / 4) * 100,
    feedback: blank
      ? "Kosong atau tidak berkaitan (skor 0)."
      : `${input.skill}: ${n}/4 unsur terpenuhi, skor ${itemScore}/4.${missing.length ? ` Belum tampak — ${missing.join("; ")}.` : ""}`,
  };
}
