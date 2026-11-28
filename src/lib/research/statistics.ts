/** @format */

import {
  CT_TEST_DEPENDENT_ITEMS,
  CT_TEST_ITEM_COUNT,
  CT_TEST_ITEM_SKILL,
  CT_TEST_MAX_TOTAL,
} from "@/content/instruments/critical-thinking-test";
import type { CtDimension } from "@/lib/constants/stages";

/**
 * Statistik instrumen penelitian. Seluruh fungsi murni agar dapat diuji
 * tanpa basis data; basis data menyimpan skor mentah, bukan hasil hitungan.
 */

// === Penyekoran butir tes ===================================================

export interface ItemMarking {
  /** Unsur U1–U4 yang terpenuhi. */
  met: string[];
  /** Jawaban berkaitan dengan wacana dan pertanyaan. */
  related: boolean;
}

/** Tabel konversi Bagian G: 4→4, 3→3, 2→2, ≤1 berkaitan→1, selainnya→0. */
export function scoreFromMarking(marking: ItemMarking): number {
  const met = new Set(marking.met).size;
  if (met >= 2) return Math.min(met, 4);
  if (met === 1 || marking.related) return 1;
  return 0;
}

/**
 * Aturan butir bergantung (Bagian I): butir 6/12 bernilai 0 dengan kode K
 * bila butir 5/11 berskor 0. Mengembalikan skor akhir dan butir berkode K.
 */
export function applyDependentRule(scores: Record<number, number>): {
  scores: Record<number, number>;
  flagged: number[];
} {
  const result = { ...scores };
  const flagged: number[] = [];
  for (const [dependent, source] of Object.entries(CT_TEST_DEPENDENT_ITEMS)) {
    if ((scores[source] ?? 0) === 0) {
      result[Number(dependent)] = 0;
      flagged.push(Number(dependent));
    }
  }
  return { scores: result, flagged };
}

export function totalScore(scores: Record<number, number>): number {
  let total = 0;
  for (let item = 1; item <= CT_TEST_ITEM_COUNT; item += 1) {
    total += scores[item] ?? 0;
  }
  return total;
}

/** Nilai 0–100 = total/48 × 100, dibulatkan dua desimal. */
export function percentScore(total: number): number {
  return Math.round((total / CT_TEST_MAX_TOTAL) * 10000) / 100;
}

/** Skor per kecakapan 0–8 (dua butir × 4). */
export function skillScores(
  scores: Record<number, number>,
): Record<CtDimension, number> {
  const result = {
    interpretation: 0,
    analysis: 0,
    evaluation: 0,
    inference: 0,
    explanation: 0,
    self_regulation: 0,
  } satisfies Record<CtDimension, number>;
  for (const [item, skill] of Object.entries(CT_TEST_ITEM_SKILL)) {
    result[skill] += scores[Number(item)] ?? 0;
  }
  return result;
}

// === Validasi ahli ==========================================================

/**
 * Aiken V = Σ(r − l₀) / [n(c − 1)], dengan l₀ = 1 dan c = 4 untuk skala 1–4.
 * Mengembalikan null bila belum ada penilai.
 */
export function aikenV(ratings: number[], categories = 4): number | null {
  if (ratings.length === 0) return null;
  const sum = ratings.reduce((acc, rating) => acc + (rating - 1), 0);
  return sum / (ratings.length * (categories - 1));
}

/**
 * Koefisien validitas isi Gregory untuk dua penilai: skor 1–2 = relevansi
 * lemah, 3–4 = relevansi kuat. VI = D / (A + B + C + D), dengan D adalah
 * butir yang dinilai kuat oleh kedua penilai.
 */
export function gregoryVI(
  raterOne: number[],
  raterTwo: number[],
): {
  a: number;
  b: number;
  c: number;
  d: number;
  vi: number | null;
} {
  const length = Math.min(raterOne.length, raterTwo.length);
  let a = 0;
  let b = 0;
  let c = 0;
  let d = 0;
  for (let index = 0; index < length; index += 1) {
    const first = (raterOne[index] ?? 0) >= 3;
    const second = (raterTwo[index] ?? 0) >= 3;
    if (!first && !second) a += 1;
    else if (first && !second) b += 1;
    else if (!first && second) c += 1;
    else d += 1;
  }
  return { a, b, c, d, vi: length === 0 ? null : d / length };
}

export type ValidityCategory =
  | "Sangat valid"
  | "Valid"
  | "Cukup valid"
  | "Tidak valid";

export function validityCategory(mean: number): ValidityCategory {
  if (mean >= 3.6) return "Sangat valid";
  if (mean >= 2.6) return "Valid";
  if (mean >= 1.6) return "Cukup valid";
  return "Tidak valid";
}

export function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, value) => acc + value, 0) / values.length;
}

// === Reliabilitas antarpenilai ==============================================

/**
 * Cohen's kappa tak berbobot untuk dua penilai pada kategori yang sama.
 * Mengembalikan null bila tidak ada pasangan, dan 1 bila kesepakatan
 * peluang sudah sempurna dan seluruh pasangan sepakat.
 */
export function cohenKappa(pairs: [number, number][]): number | null {
  if (pairs.length === 0) return null;
  const n = pairs.length;
  const categories = new Set<number>();
  const first = new Map<number, number>();
  const second = new Map<number, number>();
  let agree = 0;
  for (const [x, y] of pairs) {
    categories.add(x);
    categories.add(y);
    first.set(x, (first.get(x) ?? 0) + 1);
    second.set(y, (second.get(y) ?? 0) + 1);
    if (x === y) agree += 1;
  }
  const observed = agree / n;
  let expected = 0;
  for (const category of categories) {
    expected += ((first.get(category) ?? 0) / n) * ((second.get(category) ?? 0) / n);
  }
  if (expected === 1) return observed === 1 ? 1 : 0;
  return (observed - expected) / (1 - expected);
}

/**
 * ICC(2,1): model acak dua arah, kesepakatan mutlak, penilai tunggal
 * (Shrout & Fleiss, 1979). `ratings[i]` berisi skor dari k penilai untuk
 * subjek ke-i. Butuh sekurang-kurangnya dua subjek.
 */
export function icc21(ratings: number[][]): number | null {
  const n = ratings.length;
  if (n < 2) return null;
  const k = ratings[0]?.length ?? 0;
  if (k < 2 || ratings.some((row) => row.length !== k)) return null;

  const grand =
    ratings.reduce((acc, row) => acc + row.reduce((s, v) => s + v, 0), 0) /
    (n * k);
  const rowMeans = ratings.map((row) => row.reduce((s, v) => s + v, 0) / k);
  const colMeans = Array.from(
    { length: k },
    (_, j) => ratings.reduce((s, row) => s + (row[j] ?? 0), 0) / n,
  );

  let ssRows = 0;
  for (const value of rowMeans) ssRows += k * (value - grand) ** 2;
  let ssCols = 0;
  for (const value of colMeans) ssCols += n * (value - grand) ** 2;
  let ssTotal = 0;
  for (const row of ratings) for (const value of row) ssTotal += (value - grand) ** 2;
  const ssError = ssTotal - ssRows - ssCols;

  const msr = ssRows / (n - 1);
  const msc = ssCols / (k - 1);
  const mse = ssError / ((n - 1) * (k - 1));
  const denominator = msr + (k - 1) * mse + (k * (msc - mse)) / n;
  if (denominator === 0) return null;
  return (msr - mse) / denominator;
}

/** Tafsiran Landis & Koch (1977) untuk kappa. */
export function kappaLabel(kappa: number): string {
  if (kappa < 0) return "Buruk";
  if (kappa <= 0.2) return "Sangat lemah";
  if (kappa <= 0.4) return "Lemah";
  if (kappa <= 0.6) return "Sedang";
  if (kappa <= 0.8) return "Kuat";
  return "Hampir sempurna";
}

/** Tafsiran Koo & Li (2016) untuk ICC. */
export function iccLabel(icc: number): string {
  if (icc < 0.5) return "Rendah";
  if (icc < 0.75) return "Sedang";
  if (icc < 0.9) return "Baik";
  return "Sangat baik";
}

export function round(value: number | null, digits = 3): number | null {
  if (value === null || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}
