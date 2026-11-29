/** @format */

import { describe, expect, it } from "vitest";

import { gradeEssay } from "@/lib/exams/essay-grader";

const guidance = [
  "Unsur jawaban yang diharapkan:",
  "1. Menjelaskan demokrasi sebagai kedaulatan di tangan rakyat.",
  "2. Menjelaskan hak asasi manusia sebagai hak dasar yang melekat sejak lahir.",
  "3. Menguraikan hubungan keduanya: perlindungan hak menopang demokrasi.",
  "4. Memberi contoh nyata yang relevan dan argumen yang runtut.",
].join("\n");
const prompt = "Analisislah hubungan antara demokrasi dan hak asasi manusia. Dukung dengan contoh nyata.";

describe("agen pemeriksa uraian", () => {
  it("memberi nol untuk jawaban kosong atau menyalin soal", () => {
    expect(gradeEssay({ answer: "", points: 10, prompt, guidance }).score).toBe(0);
    expect(gradeEssay({ answer: prompt, points: 10, prompt, guidance }).score).toBe(0);
  });

  it("memberi nilai lebih tinggi untuk jawaban yang lengkap dan bernalar", () => {
    const weak = gradeEssay({
      answer: "Demokrasi itu penting bagi negara dan rakyat Indonesia supaya negara maju dan rakyat senang sekali hidupnya.",
      points: 10,
      prompt,
      guidance,
    });
    const strong = gradeEssay({
      answer:
        "Demokrasi menempatkan kedaulatan di tangan rakyat, sedangkan hak asasi manusia adalah hak dasar yang melekat pada setiap orang sejak lahir. Keduanya saling menopang karena demokrasi hanya berjalan bila warga bebas berpendapat dan haknya dilindungi. Misalnya, di kampus mahasiswa dapat menyampaikan kritik terhadap kebijakan tanpa takut diintimidasi. Namun, sebagian pihak menilai kebebasan perlu dibatasi agar tidak melanggar hak orang lain. Dengan demikian, perlindungan hak asasi manusia menjadi syarat agar demokrasi sehat.",
      points: 10,
      prompt,
      guidance,
    });
    expect(strong.score).toBeGreaterThan(weak.score);
    expect(strong.score).toBeGreaterThanOrEqual(7);
    expect(strong.score).toBeLessThanOrEqual(10);
    expect(strong.feedback).toContain("Unsur pedoman");
  });
});
