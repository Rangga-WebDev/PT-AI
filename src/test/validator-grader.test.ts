/** @format */

import { describe, expect, it } from "vitest";

import { gradeWithValidator, skillFromKey, skillFromPrompt } from "@/lib/assessment/validator-grader";

describe("agen penilai berbasis validator (Instrumen 1)", () => {
  it("memetakan tahap dan perintah soal ke keterampilan", () => {
    expect(skillFromKey("reflection")).toBe("Regulasi diri");
    expect(skillFromKey("inference")).toBe("Inferensi");
    expect(skillFromPrompt("Nilailah kesahihan klaim dalam unggahan tersebut.")).toBe("Evaluasi");
    expect(skillFromPrompt("Simpulan apa yang dapat Anda tarik?")).toBe("Inferensi");
  });

  it("jawaban kosong diberi skor 0, jawaban berkaitan minimal 1", () => {
    expect(gradeWithValidator({ answer: "", skill: "Inferensi" }).itemScore).toBe(0);
    const weak = gradeWithValidator({
      answer: "Menurut saya hal ini cukup penting untuk diperhatikan oleh kita semua sebagai warga negara yang baik.",
      skill: "Inferensi",
    });
    expect(weak.itemScore).toBeGreaterThanOrEqual(1);
    expect(weak.itemScore).toBeLessThanOrEqual(2);
  });

  it("inferensi bersyarat dengan bukti tambahan memenuhi empat unsur", () => {
    const g = gradeWithValidator({
      skill: "Inferensi",
      answer:
        "Keberadaan ketentuan itu belum dapat dipastikan. Unggahan tidak menyebut nomor peraturan, sehingga klaimnya lemah. Jika lembaga resmi menerbitkan dokumennya, simpulan dapat berubah. Masih diperlukan dokumen resmi dan konfirmasi dari kementerian untuk memastikannya.",
    });
    expect(g.elements.every((e) => e.met)).toBe(true);
    expect(g.itemScore).toBe(4);
  });

  it("simpulan mutlak tidak memenuhi U1 inferensi", () => {
    const g = gradeWithValidator({
      skill: "Inferensi",
      answer: "Ketentuan itu pasti hoaks karena tidak ada di berita televisi, jadi semua orang harus mengabaikannya saja.",
    });
    expect(g.elements[0]!.met).toBe(false);
  });

  it("regulasi diri menuntut kelemahan, asumsi, dan perbaikan", () => {
    const g = gradeWithValidator({
      skill: "Regulasi diri",
      answer:
        "Kelemahan pertama argumen saya ada pada alasan kedua yang belum didukung data. Saya juga berpihak pada pedagang. Asumsi saya, semua pedagang setuju relokasi. Perbaikan saya: menambahkan data survei pedagang dan mempertimbangkan kepentingan pemerintah kota.",
    });
    expect(g.itemScore).toBe(4);
  });
});
