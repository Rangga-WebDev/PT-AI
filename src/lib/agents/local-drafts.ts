/** @format */

import { quickSetupDraftSchema, type QuickSetupDocumentType, type QuickSetupDraft } from "@/lib/ai/quick-setup-schema";
import { unitPlanSchema, type UnitPlan } from "@/lib/ai/unit-plan";
import { STAGE_LABEL, STAGE_ORDER, type StageKey } from "@/lib/constants/stages";
import { MANDIRI_LABEL, MANDIRI_LIMITATION, sourceSpans } from "./engine";

export const SOURCE_NEEDED = "Materi belum memadai. Unggah atau tempel paragraf lengkap yang dapat dibaca; nama berkas atau judul saja tidak cukup.";

/** Recognizes explicit text headings, not document meaning or arbitrary PDF tables. */
export function localQuickSetup(text: string, documentType: QuickSetupDocumentType): QuickSetupDraft {
  if (!text.trim()) throw new Error(SOURCE_NEEDED);
  const draft: QuickSetupDraft = {
    learningOutcomes: [], meetings: [], references: [],
    warnings: [MANDIRI_LABEL, MANDIRI_LIMITATION,
      "Hanya pola baris CPMK/Sub-CPMK dan Pertemuan/Minggu bernomor yang diekstrak. Tabel PDF kompleks, metode, asesmen, dan referensi tidak disimpulkan."],
    ambiguities: [],
  };
  const seen = new Set<number>();
  for (const raw of text.split(/\r?\n/u)) {
    const line = raw.trim();
    const outcome = /^(Sub[ -]?CPMK|CPMK)\s*[- ]?\s*(\d+(?:\.\d+)*)\s*[:.)–-]?\s*(.{3,400})$/iu.exec(line);
    if (outcome && draft.learningOutcomes.length < 40) {
      draft.learningOutcomes.push({
        code: `${outcome[1]} ${outcome[2]}`.slice(0, 40), title: outcome[3]!,
        type: /^sub/iu.test(outcome[1]!) ? "Sub-CPMK" : "CPMK",
        sourceExcerpt: line.slice(0, 800),
      });
    }
    const meeting = /^(?:Pertemuan|Minggu)\s*(?:ke[- ]*)?(\d{1,2})\s*[:.)–-]?\s*(.{3,300})$/iu.exec(line);
    if (!meeting) continue;
    const sequence = Number(meeting[1]);
    if (sequence < 1 || sequence > 64 || seen.has(sequence) || draft.meetings.length >= 32) continue;
    seen.add(sequence);
    draft.meetings.push({
      sequence, title: meeting[2]!, topic: meeting[2]!, sourceExcerpt: line.slice(0, 800),
      objectives: [], suggestedMaterials: [], assessmentSuggestions: [],
      suggestedActivities: ["Usulan templat: baca materi, tandai klaim dan bukti, lalu diskusikan keterbatasannya."],
      criticalThinkingDimensions: [], ptaiCandidate: false,
    });
  }
  draft.meetings.sort((a, b) => a.sequence - b.sequence);
  if (!draft.learningOutcomes.length) draft.ambiguities.push("Tidak ada pola CPMK yang terbaca. Lengkapi capaian secara manual; tidak dibuat capaian rekaan.");
  if (!draft.meetings.length) {
    const excerpt = sourceSpans(text, 300)[0];
    if (["module", "reading"].includes(documentType) && excerpt) {
      draft.meetings.push({
        sequence: 1, title: excerpt.text, topic: excerpt.text, sourceExcerpt: excerpt.text,
        objectives: [], suggestedMaterials: [], assessmentSuggestions: [],
        suggestedActivities: ["Usulan templat: identifikasi klaim dan periksa bukti dalam kutipan materi."],
        criticalThinkingDimensions: [], ptaiCandidate: false,
      });
      draft.warnings.push("Satu pertemuan usulan dibentuk dari kutipan bahan ajar, bukan jadwal yang ditemukan di dokumen. Tentukan sendiri urutan dan tujuan pertemuan.");
    } else draft.ambiguities.push("Tidak ada pertemuan bernomor yang terbaca. Gunakan baris seperti ‘Pertemuan 1: Topik’ atau lengkapi draf manual; jadwal tidak ditebak.");
  }
  return quickSetupDraftSchema.parse(draft);
}

const FOCUS = [
  ["Makna istilah", "Jelaskan makna istilah dalam konteks kutipan tanpa menambah definisi yang tidak tertulis."],
  ["Klaim dan asumsi", "Pisahkan klaim, alasan, dan asumsi yang perlu diuji pada kutipan."],
  ["Kecukupan bukti", "Periksa jenis bukti dan keterbatasan yang perlu diverifikasi sebelum menerima klaim."],
  ["Alternatif simpulan", "Bandingkan kemungkinan simpulan dan nyatakan batasnya berdasarkan kutipan."],
  ["Penjelasan argumen", "Susun penjelasan dengan klaim, bukti terverifikasi, dan alasan penghubung."],
  ["Refleksi penalaran", "Tinjau perubahan penalaran, asumsi pribadi, dan kebutuhan bukti tambahan."],
] as const;

const ACTIVITY: Record<StageKey, string> = {
  interpretation: "Baca kutipan sumber pada kasus. Tuliskan pemahaman awal dengan kata sendiri dan tandai istilah yang belum jelas. Jangan meminta jawaban sebelum respons awal tersimpan.",
  analysis: "Pisahkan klaim, alasan, dan asumsi dalam kutipan. Jelaskan hubungan di antaranya menggunakan respons Anda sendiri, bukan jawaban contoh.",
  evaluation: "Periksa asal, konteks, dan kecukupan bukti pada kutipan. Catat hal yang dapat diverifikasi serta keterbatasan sumber; jangan mengarang rujukan tambahan.",
  inference: "Ajukan kemungkinan simpulan dan alternatifnya. Bedakan yang didukung kutipan dari dugaan yang masih memerlukan bukti.",
  explanation: "Tulis klaim Anda, bukti yang sudah diperiksa, dan alasan yang menghubungkan keduanya. Jelaskan batas kesimpulan tanpa menyalin saran sebagai jawaban.",
  reflection: "Bandingkan respons awal dan hasil pemeriksaan Anda. Nyatakan alasan perubahan, bias yang mungkin muncul, serta langkah belajar berikutnya.",
};

/** Six lenses, each with all six stages. This is a pedagogical template, not six inferred topics. */
export function localSixUnitPlan(sourceText: string, moduleTitle: string): UnitPlan {
  const excerpts = sourceSpans(sourceText, 700);
  if (!excerpts.length) throw new Error(SOURCE_NEEDED);
  return unitPlanSchema.parse({
    kind: "six_unit_plan",
    units: FOCUS.map(([focus, objective], index) => {
      const sourceExcerpt = excerpts[index % excerpts.length]!.text;
      return {
        title: `${index + 1}. ${focus} — ${moduleTitle.slice(0, 130)}`,
        objective, sourceExcerpt,
        case: {
          title: `Latihan ${index + 1}: ${focus}`,
          context: "Kasus hipotetis berupa diskusi kelas. Skenario ini adalah templat latihan, bukan kejadian yang dilaporkan sumber.",
          body: `Dalam latihan ini, peserta diskusi diminta memeriksa kutipan berikut. Tidak ada posisi atau jawaban yang ditentukan.\n\nKutipan sumber:\n${sourceExcerpt}\n\nFokus latihan: ${focus}. Catat pertanyaan yang belum dapat dijawab dari sumber.`,
          keyQuestion: `${objective} Bukti apa yang masih perlu Anda periksa?`,
        },
        activities: STAGE_ORDER.map((stageKey) => ({
          stageKey, title: `${STAGE_LABEL[stageKey]}: ${focus}`,
          prompt: `${ACTIVITY[stageKey]} Fokus unit: ${focus}.`,
          responseSchema: stageKey === "explanation" ? "cer" : "free_text",
        })),
      };
    }),
    warnings: [MANDIRI_LABEL, MANDIRI_LIMITATION,
      "Enam fokus adalah templat pedagogis, bukan enam topik yang disimpulkan dari sumber. Kutipan tidak membuktikan seluruh skenario atau tujuan tertulis di sumber.",
      ...(excerpts.length < 6 ? ["Sumber menyediakan kurang dari enam kutipan; beberapa kutipan dipakai ulang dengan fokus latihan berbeda. Tambahkan materi untuk memperluas cakupan."] : []),
    ],
  });
}