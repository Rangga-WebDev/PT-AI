/** @format */

import { describe, expect, it } from "vitest";

import { generatedQuestionSchema } from "@/lib/exams/exams";
import { generateSelfQuestions, learnCourse, learnFromFeedback, splitSentences } from "@/lib/exams/self-agent";

const MODULE = `Pancasila adalah dasar negara dan pandangan hidup bangsa Indonesia yang dirumuskan oleh para pendiri bangsa.
Demokrasi merupakan sistem pemerintahan yang menempatkan kedaulatan di tangan rakyat dan dijalankan melalui wakil rakyat.
Hak asasi manusia adalah hak dasar yang melekat pada setiap manusia sejak lahir sebagai anugerah Tuhan Yang Maha Esa.
Konstitusi ialah hukum dasar tertulis yang mengatur penyelenggaraan negara serta hubungan negara dan warga negara.
Identitas nasional adalah ciri khas yang dimiliki bangsa Indonesia yang membedakannya dengan bangsa lain di dunia.
Warga negara yang memahami Pancasila akan menghormati hak asasi manusia dalam kehidupan bermasyarakat sehari-hari.
Demokrasi Pancasila menuntut musyawarah untuk mufakat dalam pengambilan keputusan bersama di tingkat desa maupun negara.
Konstitusi menjamin hak asasi manusia sehingga negara wajib melindungi setiap warga negara tanpa diskriminasi apa pun.
Identitas nasional diperkuat oleh bahasa persatuan, lambang negara, dan nilai Pancasila yang hidup di tengah masyarakat.
Pelanggaran hak asasi manusia melemahkan demokrasi karena warga negara kehilangan rasa aman untuk menyampaikan pendapat.
Pendidikan kewarganegaraan membentuk warga negara yang kritis terhadap kebijakan publik dan setia pada konstitusi negara.
Musyawarah untuk mufakat mencerminkan nilai Pancasila sila keempat dalam praktik demokrasi di Indonesia saat ini.`;

const OTHER = `Wawasan nusantara adalah cara pandang bangsa Indonesia tentang diri dan lingkungannya yang serba beragam.
Ketahanan nasional merupakan kondisi dinamis bangsa yang berisi keuletan dan ketangguhan dalam menghadapi ancaman.
Integrasi nasional adalah proses penyatuan berbagai kelompok budaya dan sosial ke dalam satu kesatuan wilayah.
Wawasan nusantara memperkuat ketahanan nasional karena seluruh wilayah dipandang sebagai satu kesatuan utuh.`;

describe("agen soal mandiri", () => {
  const knowledge = learnCourse([
    { id: "m1", title: "Pancasila dan Demokrasi", text: MODULE },
    { id: "m2", title: "Wawasan Nusantara", text: OTHER },
  ]);

  it("mempelajari definisi dari seluruh modul mata kuliah", () => {
    const terms = knowledge.definitions.map((d) => d.term.toLowerCase());
    expect(terms).toContain("pancasila");
    expect(terms).toContain("wawasan nusantara");
    expect(splitSentences(MODULE).length).toBeGreaterThan(8);
  });

  it("menyusun soal campuran yang valid tanpa layanan luar", () => {
    const questions = generateSelfQuestions({ knowledge, focusDocId: "m1", multipleChoice: 5, essay: 2, seed: "x" });
    const mc = questions.filter((q) => q.kind === "pilihan_ganda");
    const essay = questions.filter((q) => q.kind === "uraian");
    expect(mc.length).toBe(5);
    expect(essay.length).toBe(2);
    for (const q of questions) {
      expect(generatedQuestionSchema.safeParse(q).success).toBe(true);
      if (q.kind === "pilihan_ganda") {
        expect(new Set(q.options.map((o) => o.toLowerCase())).size).toBe(q.options.length);
        expect(q.correctOption).toBeGreaterThanOrEqual(0);
        expect(q.correctOption).toBeLessThan(q.options.length);
      }
    }
  });

  it("menghindari pola yang sering dihapus dosen", () => {
    const weights = learnFromFeedback(
      Array.from({ length: 20 }, () => ({ pattern: "rumpang", term: null, signal: -1 })),
    );
    const questions = generateSelfQuestions({ knowledge, focusDocId: "m1", multipleChoice: 4, essay: 0, seed: "y", weights });
    expect(questions.filter((q) => q.meta.pattern === "rumpang").length).toBeLessThanOrEqual(1);
  });
});
