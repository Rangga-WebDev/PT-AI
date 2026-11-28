/** @format */

import "server-only";

import { normalizeVector } from "@/lib/ai/vector";
import { STAGE_ORDER, STAGE_LABEL } from "@/lib/constants/stages";

import type { AiProvider } from "./types";

/** Bentuk keluaran Quick Setup; sengaja memuat satu ambiguitas agar UI-nya teruji. */
function quickSetupSample() {
  return {
    course: { title: "Pendidikan Kewarganegaraan" },
    learningOutcomes: [
      {
        code: "CPMK1",
        title: "Menganalisis kedudukan warga negara dalam konstitusi",
        type: "CPMK",
      },
      {
        code: "CPMK2",
        title: "Mengevaluasi argumen tentang kebijakan publik",
        type: "CPMK",
      },
    ],
    meetings: [
      {
        sequence: 1,
        title: "Kedudukan warga negara",
        topic: "Hak dan kewajiban konstitusional",
        objectives: ["Menjelaskan dasar konstitusional kewarganegaraan"],
        suggestedMaterials: ["UUD 1945 Pasal 26-28"],
        suggestedActivities: ["Diskusi kasus status kewarganegaraan"],
        assessmentSuggestions: ["Esai argumentatif singkat"],
        criticalThinkingDimensions: ["interpretation", "analysis"],
        ptaiCandidate: false,
      },
      {
        sequence: 2,
        title: "Demokrasi dan ruang publik digital",
        topic: "Partisipasi warga di kanal digital",
        objectives: ["Membandingkan bentuk partisipasi luring dan daring"],
        suggestedMaterials: [],
        suggestedActivities: ["Analisis klaim pada satu kasus kebijakan"],
        assessmentSuggestions: ["Penilaian rubrik argumen"],
        criticalThinkingDimensions: ["evaluation", "inference"],
        ptaiCandidate: true,
        ptaiRationale:
          "Topik memuat isu publik yang menuntut penimbangan bukti dan argumentasi.",
      },
    ],
    references: [{ title: "Kaelan, Pendidikan Kewarganegaraan" }],
    warnings: [],
    ambiguities: ["Jumlah pertemuan tidak dinyatakan eksplisit di dokumen."],
  };
}

/**
 * Usulan penilaian yang mengutip artefak nyata dari prompt. Id diambil dari
 * paket bukti, bukan dikarang, supaya validasi kutipan ikut teruji.
 */
function reviewSample(prompt: string) {
  const criterionId = /criterionId: ([0-9a-f-]{36})/.exec(prompt)?.[1] ?? "";
  const artifactId = /artifactId: ([0-9a-f-]{36})/.exec(prompt)?.[1] ?? "";
  const firstScore = /skor (\d+(?:\.\d+)?) \(/.exec(prompt)?.[1];

  return {
    criteria: [
      {
        criterionId,
        suggestedScore: firstScore === undefined ? null : Number(firstScore),
        confidence: "medium",
        evidence: artifactId
          ? [
              {
                artifactId,
                excerpt: "Kutipan uji dari karya mahasiswa.",
              },
            ]
          : [],
        rationale:
          "Usulan uji yang bersandar pada bukti yang tercantum di paket.",
        insufficientEvidence: firstScore === undefined,
      },
    ],
    overallObservations: ["Pengamatan uji atas proses mahasiswa."],
    suggestedFeedback:
      "Kekuatan utamanya ada pada penyusunan klaim. Bagian yang perlu diperbaiki adalah penelusuran bukti.",
    limitations: ["Usulan ini dihasilkan penyedia uji, bukan model sungguhan."],
  };
}

/**
 * Provider deterministik untuk pengujian ujung-ke-ujung. Dipakai hanya ketika
 * AI_PROVIDER_MODE=fake agar E2E tidak memanggil penyedia sungguhan, tidak
 * menghabiskan kuota, dan hasilnya dapat diprediksi.
 *
 * Kebenaran integrasi dengan Gemini diuji terpisah lewat `npm run ai:check`.
 */
export const fakeProvider: AiProvider = {
  async generateStructured({ prompt }) {
    if (prompt.includes("=== SOAL TES ===")) {
      const mc = Number(/Buat tepat (\d+) soal pilihan ganda/.exec(prompt)?.[1] ?? 2);
      const es = Number(/dan (\d+) soal uraian/.exec(prompt)?.[1] ?? 1);
      return {
        text: JSON.stringify({
          questions: [
            ...Array.from({ length: mc }, (_, i) => ({
              kind: "pilihan_ganda",
              prompt: `Soal uji pilihan ganda ${i + 1}: manakah pernyataan yang paling sesuai dengan materi?`,
              options: ["Pilihan A", "Pilihan B", "Pilihan C", "Pilihan D"],
              correctOption: i % 4,
              explanation: "Penjelasan dari penyedia uji.",
              sourceExcerpt: "",
            })),
            ...Array.from({ length: es }, (_, i) => ({
              kind: "uraian",
              prompt: `Soal uji uraian ${i + 1}: analisis persoalan dalam materi beserta alasannya.`,
              guidance: "Jawaban memuat pokok persoalan, alasan, dan bukti dari materi.",
              sourceExcerpt: "",
            })),
          ],
        }),
        inputTokens: 200,
        outputTokens: 400,
        latencyMs: 1,
      };
    }
    if (prompt.includes("=== RENCANA ENAM UNIT ===")) {
      const sourceExcerpt = (
        prompt
          .split("=== ISI DOKUMEN ===")[1]
          ?.split("=== AKHIR DOKUMEN ===")[0] ?? ""
      )
        .trim()
        .slice(0, 300);
      return {
        text: JSON.stringify({
          kind: "six_unit_plan",
          warnings: ["Draf dari penyedia uji, bukan model sungguhan."],
          units: Array.from({ length: 6 }, (_, index) => ({
            title: `Latihan kewarganegaraan ${index + 1}`,
            objective:
              "Menilai bukti dan menyusun argumentasi tentang partisipasi warga.",
            sourceExcerpt,
            case: {
              title: `Diskusi kebijakan ${index + 1}`,
              context: "Kasus hipotetis untuk pengujian draf pembelajaran.",
              body: "Warga membahas rencana kebijakan bersama. Sebagian mendukung dan sebagian mempertanyakan dasar buktinya. Telaah materi sumber sebelum menyusun posisi Anda.",
              keyQuestion:
                "Bukti apa yang diperlukan untuk menilai usulan kebijakan?",
            },
            activities: STAGE_ORDER.map((stageKey) => ({
              stageKey,
              title: STAGE_LABEL[stageKey],
              prompt: `Tuliskan ${STAGE_LABEL[stageKey].toLowerCase()} Anda atas kasus dan periksa alasan serta buktinya.`,
              responseSchema: stageKey === "explanation" ? "cer" : "free_text",
            })),
          })),
        }),
        inputTokens: 300,
        outputTokens: 1200,
        latencyMs: 1,
      };
    }
    if (prompt.includes("=== KARYA MAHASISWA ===")) {
      return {
        text: JSON.stringify(reviewSample(prompt)),
        inputTokens: 300,
        outputTokens: 150,
        latencyMs: 1,
      };
    }
    if (prompt.includes("=== ISI DOKUMEN ===")) {
      return {
        text: JSON.stringify(quickSetupSample()),
        inputTokens: 200,
        outputTokens: 120,
        latencyMs: 1,
      };
    }

    // chunkId pertama pada prompt dipakai agar keterlacakan kutipan ikut teruji.
    const match = /chunkId: ([0-9a-f-]{36})/.exec(prompt);
    const chunkId = match?.[1] ?? "";

    const items = [
      {
        kind: "guiding_question",
        title: "Bukti apa yang menopang klaim Anda?",
        body: "Tunjukkan bagian sumber yang Anda pakai, lalu nyatakan keterbatasannya.",
        citations: chunkId
          ? [{ chunkId, quotedText: "Kutipan uji dari potongan sumber." }]
          : [],
      },
      {
        kind: "gap",
        title: "Kutipan tanpa asal yang jelas",
        body: "Butir ini sengaja mengutip sumber di luar daftar agar keterlacakan diuji.",
        citations: [
          {
            chunkId: "00000000-0000-4000-8000-000000000000",
            quotedText: "Kutipan yang tidak ada dalam source pack.",
          },
        ],
      },
    ];

    return {
      text: JSON.stringify({ items }),
      inputTokens: 100,
      outputTokens: 50,
      latencyMs: 1,
    };
  },

  async embed(texts) {
    // Vektor tetap dan ternormalisasi; nilai persisnya tidak penting karena
    // retrieval hanya perlu mengembalikan potongan yang ada.
    return texts.map(() =>
      normalizeVector(
        Array.from({ length: 1536 }, (_, index) => Math.sin(index + 1)),
      ),
    );
  },
};
