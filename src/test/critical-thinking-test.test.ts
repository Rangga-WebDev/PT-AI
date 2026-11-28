import { describe, expect, it } from "vitest";

import {
  cohenKappa,
  icc21,
  ITEMS,
  scoreSheet,
  type SheetMarks,
} from "@/lib/research/critical-thinking-test";

function marks(counts: Record<number, number | "blank">): SheetMarks {
  const out: SheetMarks = {};
  for (const item of ITEMS) {
    const c = counts[item.no] ?? 0;
    out[String(item.no)] =
      c === "blank"
        ? { u: [false, false, false, false], blank: true }
        : { u: [0, 1, 2, 3].map((i) => i < c) as [boolean, boolean, boolean, boolean], blank: false };
  }
  return out;
}

describe("Instrumen 1 — penskoran", () => {
  it("mengonversi jumlah unsur menjadi skor 0–4", () => {
    const s = scoreSheet(marks({ 1: 4, 2: 3, 3: 2, 4: 1, 5: 0, 7: "blank" }));
    expect([s.items[1], s.items[2], s.items[3], s.items[4], s.items[5], s.items[7]]).toEqual([4, 3, 2, 1, 1, 0]);
  });

  it("memberi kode K pada butir 6 dan 12 bila butir sumber berskor 0", () => {
    const s = scoreSheet(marks({ 5: "blank", 6: 4, 11: 3, 12: 4 }));
    expect(s.items[6]).toBe(0);
    expect(s.kCodes).toEqual([6]);
    expect(s.items[12]).toBe(4);
  });

  it("menghitung skor total dan nilai", () => {
    const all4 = Object.fromEntries(ITEMS.map((i) => [i.no, 4]));
    const s = scoreSheet(marks(all4));
    expect(s.total).toBe(48);
    expect(s.grade).toBe(100);
  });
});

describe("reliabilitas antarpenilai", () => {
  it("Kappa = 1 bila seluruhnya sepakat", () => {
    expect(cohenKappa([[1, 1], [2, 2], [3, 3], [4, 4]])).toBe(1);
  });

  it("Kappa sesuai contoh hitung manual", () => {
    // po = 0.6, pe = 0.5 -> kappa = 0.2
    const pairs: Array<[number, number]> = [[1, 1], [1, 1], [1, 2], [2, 2], [2, 1]];
    expect(cohenKappa(pairs)).toBeCloseTo((0.6 - 0.52) / (1 - 0.52), 6);
  });

  it("ICC(2,1) = 1 bila skor identik dan bervariasi", () => {
    expect(icc21([[10, 10], [20, 20], [30, 30]])).toBeCloseTo(1, 6);
  });

  it("ICC(2,1) sesuai rumus untuk data contoh", () => {
    // Shrout & Fleiss style manual: rows (9,8),(6,5),(8,8),(7,6)
    const v = icc21([[9, 8], [6, 5], [8, 8], [7, 6]]);
    expect(v).not.toBeNull();
    expect(v!).toBeGreaterThan(0.6);
    expect(v!).toBeLessThan(1);
  });
});
