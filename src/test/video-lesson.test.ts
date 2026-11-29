/** @format */

import { describe, expect, it } from "vitest";

import { buildVideoLesson, lessonMinutes } from "@/lib/lessons/video-lesson";

const TEXT = `Pancasila adalah dasar negara dan pandangan hidup bangsa Indonesia yang dirumuskan oleh para pendiri bangsa.
Demokrasi merupakan sistem pemerintahan yang menempatkan kedaulatan di tangan rakyat dan dijalankan melalui wakil rakyat.
Hak asasi manusia adalah hak dasar yang melekat pada setiap manusia sejak lahir sebagai anugerah Tuhan Yang Maha Esa.
Warga negara yang memahami Pancasila akan menghormati hak asasi manusia dalam kehidupan bermasyarakat sehari-hari.
Demokrasi Pancasila menuntut musyawarah untuk mufakat dalam pengambilan keputusan bersama di tingkat desa maupun negara.
Pelanggaran hak asasi manusia melemahkan demokrasi karena warga negara kehilangan rasa aman untuk menyampaikan pendapat.`;

describe("agen video materi", () => {
  it("menyusun slide pembuka, konsep, ringkasan, dan refleksi dari modul", () => {
    const slides = buildVideoLesson({ title: "Pancasila dan Demokrasi", text: TEXT });
    const kinds = slides.map((s) => s.kind);
    expect(kinds[0]).toBe("pembuka");
    expect(kinds).toContain("konsep");
    expect(kinds.at(-2)).toBe("ringkasan");
    expect(kinds.at(-1)).toBe("refleksi");
    expect(slides.every((s) => s.narration.length > 20)).toBe(true);
    expect(lessonMinutes(slides)).toBeGreaterThanOrEqual(1);
  });

  it("tidak membuat video untuk teks yang terlalu sedikit", () => {
    expect(buildVideoLesson({ title: "x", text: "Pendek." })).toEqual([]);
  });
});
