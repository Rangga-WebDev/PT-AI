/** @format */
import type { EvidencePacket } from "@/lib/ai/evidence-packet";
import { reviewSuggestionSchema, type ReviewSuggestion } from "@/lib/ai/review-schema";
import { MANDIRI_LABEL, MANDIRI_LIMITATION, lexicalOverlap, sourceSpans } from "./engine";

/** Evidence locator and rubric checklist, deliberately not a semantic/automated scorer. */
export function localRubricReview(packet: EvidencePacket): ReviewSuggestion {
  const artifacts = packet.artifacts.filter((item) => item.studentAuthored && !["ai_scaffolding", "lecturer_feedback"].includes(item.kind));
  return reviewSuggestionSchema.parse({
    criteria: packet.criteria.map((criterion) => {
      const candidates = artifacts.flatMap((artifact) => sourceSpans(artifact.content.slice(0, 24_000), 600)
        .map((span) => ({ artifactId: artifact.id, excerpt: span.text, overlap: lexicalOverlap(span.text, criterion.description) })));
      const evidence = candidates.filter((item) => item.overlap > 0).sort((a, b) => b.overlap - a.overlap)
        .slice(0, 2).map(({ artifactId, excerpt }) => ({ artifactId, excerpt }));
      const levels = criterion.levels.map((level) => `${level.label}: ${level.descriptor}`).join("; ").slice(0, 650);
      return {
        criterionId: criterion.id, suggestedScore: null, confidence: "low", evidence,
        insufficientEvidence: true,
        rationale: `${MANDIRI_LABEL}. ${evidence.length ? "Kutipan dipilih karena kecocokan kata, bukan bukti ketercapaian." : "Tidak ditemukan kutipan dengan kata yang cocok; ini bukan bukti mahasiswa gagal."} Periksa kriteria: ${criterion.description.slice(0, 400)}. Bandingkan dengan deskriptor: ${levels}. Skor dikosongkan karena engine ini tidak menilai mutu penalaran.`,
      };
    }),
    overallObservations: ["Hanya artefak karya mahasiswa yang diperiksa; bantuan AI dan umpan balik dosen tidak dihitung sebagai capaian."],
    suggestedFeedback: `${MANDIRI_LABEL}. Tunjukkan bagian pekerjaan Anda yang memenuhi setiap kriteria rubrik, jelaskan hubungan klaim dan bukti, dan lengkapi bagian yang belum dapat diverifikasi. Catatan ini adalah templat untuk disunting dosen, bukan kesimpulan penilaian.`,
    limitations: [MANDIRI_LIMITATION, "Semua skor tetap kosong. Dosen harus membaca pekerjaan lengkap dan memilih level rubrik sendiri.",
      ...(artifacts.some((artifact) => artifact.content.trim()) ? [] : ["Belum ada teks karya mahasiswa. Minta respons atau revisi sebelum melakukan penilaian."])],
  });
}