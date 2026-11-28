/** @format */

import { describe, expect, it } from "vitest";

import {
  aikenV,
  applyDependentRule,
  cohenKappa,
  gregoryVI,
  icc21,
  percentScore,
  scoreFromMarking,
  skillScores,
  totalScore,
  validityCategory,
} from "@/lib/research/statistics";

describe("penyekoran butir tes", () => {
  it("mengikuti tabel konversi unsur", () => {
    expect(scoreFromMarking({ met: ["U1", "U2", "U3", "U4"], related: true })).toBe(4);
    expect(scoreFromMarking({ met: ["U1", "U3", "U4"], related: true })).toBe(3);
    expect(scoreFromMarking({ met: ["U2", "U4"], related: true })).toBe(2);
    expect(scoreFromMarking({ met: ["U1"], related: false })).toBe(1);
    expect(scoreFromMarking({ met: [], related: true })).toBe(1);
    expect(scoreFromMarking({ met: [], related: false })).toBe(0);
  });

  it("tidak menghitung unsur ganda dua kali", () => {
    expect(scoreFromMarking({ met: ["U1", "U1", "U1"], related: true })).toBe(1);
  });

  it("memberi kode K pada butir 6 dan 12 bila butir yang diperiksa berskor 0", () => {
    const { scores, flagged } = applyDependentRule({ 5: 0, 6: 3, 11: 2, 12: 4 });
    expect(scores[6]).toBe(0);
    expect(scores[12]).toBe(4);
    expect(flagged).toEqual([6]);
  });

  it("menghitung total, nilai, dan skor per kecakapan", () => {
    const scores: Record<number, number> = {};
    for (let item = 1; item <= 12; item += 1) scores[item] = 2;
    expect(totalScore(scores)).toBe(24);
    expect(percentScore(24)).toBe(50);
    expect(skillScores(scores).self_regulation).toBe(4);
    expect(percentScore(48)).toBe(100);
  });
});

describe("validasi ahli", () => {
  it("menghitung Aiken V untuk skala 1–4", () => {
    expect(aikenV([4, 4, 3, 3, 4, 4])).toBeCloseTo(16 / 18, 6);
    expect(aikenV([1, 1])).toBe(0);
    expect(aikenV([])).toBeNull();
  });

  it("menghitung Gregory dari tabulasi silang dua penilai", () => {
    const result = gregoryVI([4, 3, 2, 4, 1], [4, 2, 3, 4, 2]);
    expect(result).toMatchObject({ a: 1, b: 1, c: 1, d: 2 });
    expect(result.vi).toBeCloseTo(0.4, 6);
  });

  it("menggolongkan rerata ke kategori kevalidan", () => {
    expect(validityCategory(3.6)).toBe("Sangat valid");
    expect(validityCategory(2.6)).toBe("Valid");
    expect(validityCategory(2.59)).toBe("Cukup valid");
    expect(validityCategory(1.2)).toBe("Tidak valid");
  });
});

describe("reliabilitas antarpenilai", () => {
  it("menghitung Cohen's kappa", () => {
    expect(
      cohenKappa([
        [1, 1],
        [1, 1],
        [2, 2],
        [2, 1],
      ]),
    ).toBeCloseTo(0.5, 6);
    expect(cohenKappa([])).toBeNull();
    expect(cohenKappa([[3, 3], [3, 3]])).toBe(1);
  });

  it("menghitung ICC(2,1) sesuai contoh Shrout & Fleiss", () => {
    const value = icc21([
      [9, 2, 5, 8],
      [6, 1, 3, 2],
      [8, 4, 6, 8],
      [7, 1, 2, 6],
      [10, 5, 6, 9],
      [6, 2, 4, 7],
    ]);
    expect(value).toBeCloseTo(0.29, 2);
    expect(icc21([[1, 2]])).toBeNull();
  });
});
