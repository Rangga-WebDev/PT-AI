import { describe, expect, it } from "vitest";

import { examPhase, generatedQuestionsSchema, shuffle, suggestDuration } from "@/lib/exams/exams";

describe("pengacakan soal", () => {
  it("tetap sama untuk benih yang sama dan berbeda antarmahasiswa", () => {
    const items = Array.from({ length: 12 }, (_, i) => i);
    expect(shuffle(items, "lembar-1")).toEqual(shuffle(items, "lembar-1"));
    expect(shuffle(items, "lembar-1")).not.toEqual(shuffle(items, "lembar-2"));
    expect([...shuffle(items, "lembar-1")].sort((a, b) => a - b)).toEqual(items);
  });
});

describe("sesi tugas dan ujian", () => {
  it("mengusulkan durasi sesuai jumlah dan jenis soal, dibulatkan ke 5 menit", () => {
    expect(suggestDuration({ pilihan_ganda: 10, uraian: 2 })).toBe(30);
    expect(suggestDuration({ pilihan_ganda: 1, uraian: 0 })).toBe(5);
    expect(suggestDuration({ pilihan_ganda: 0, uraian: 3 })).toBe(20);
  });

  it("menentukan fase sesi dari jendela waktu dosen", () => {
    const base = { status: "published", opensAt: "2026-12-01T01:00:00Z", closesAt: "2026-12-01T03:00:00Z" };
    expect(examPhase(base, new Date("2026-12-01T00:59:00Z"))).toBe("belum_dibuka");
    expect(examPhase(base, new Date("2026-12-01T02:00:00Z"))).toBe("berlangsung");
    expect(examPhase(base, new Date("2026-12-01T03:00:00Z"))).toBe("ditutup");
    expect(examPhase({ ...base, status: "draft" }, new Date("2026-12-01T02:00:00Z"))).toBe("draft");
  });

  it("menolak keluaran AI pilihan ganda dengan indeks jawaban di luar rentang", () => {
    const bad = generatedQuestionsSchema.safeParse({
      questions: [{ kind: "pilihan_ganda", prompt: "Pertanyaan yang cukup panjang?", options: ["a", "b", "c"], correctOption: 7 }],
    });
    expect(bad.success).toBe(false);
  });
});
