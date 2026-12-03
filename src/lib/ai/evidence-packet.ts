/** @format */

import type { CriterionSuggestion, ReviewSuggestion } from "./review-schema";
import { containsQuote } from "@/lib/agents/engine";

/**
 * Paket bukti yang dikirim ke asisten. Setiap potongan punya id yang berasal
 * dari basis data, sehingga kutipan yang dikembalikan model dapat ditagih
 * kebenarannya. Model tidak pernah boleh menentukan id sendiri.
 */

export type ArtifactKind =
  | "initial_response"
  | "revision"
  | "revision_reason"
  | "source_verification"
  | "claim_verification"
  | "reflection"
  | "lecturer_feedback"
  | "ai_scaffolding";

export interface EvidenceArtifact {
  id: string;
  kind: ArtifactKind;
  label: string;
  content: string;
  /**
   * Karya mahasiswa atau bukan. Bantuan AI ikut dikirim sebagai konteks
   * proses, tetapi tidak boleh dihitung sebagai capaian mahasiswa.
   */
  studentAuthored: boolean;
}

export interface EvidenceCriterion {
  id: string;
  code: string;
  description: string;
  dimension: string;
  weight: number;
  /** Skor yang sah menurut rubrik. Kosong berarti rubrik belum punya level. */
  levels: { label: string; descriptor: string; score: number }[];
}

export interface EvidencePacket {
  attemptId: string;
  activityTitle: string;
  activityPrompt: string;
  stageTitle: string;
  unitTitle: string;
  rubricTitle: string;
  criteria: EvidenceCriterion[];
  artifacts: EvidenceArtifact[];
}

export type CitationRejection =
  | { kind: "unknown_criterion"; id: string }
  | { kind: "duplicate_criterion"; id: string }
  | { kind: "unknown_artifact"; id: string }
  | { kind: "untraceable_excerpt"; id: string }
  | { kind: "non_student_evidence"; id: string }
  | { kind: "incoherent_score"; id: string }
  | { kind: "score_outside_rubric"; id: string; score: number }
  | { kind: "score_without_levels"; id: string };

export type SuggestionValidation =
  | { ok: true; suggestion: ReviewSuggestion }
  | { ok: false; rejections: CitationRejection[] };

/**
 * Kutipan yang tidak dapat ditelusuri ke paket bukti membatalkan seluruh
 * hasil, bukan hanya butirnya. Menyaring diam-diam akan menyisakan penilaian
 * yang tampak beralasan padahal alasannya sudah dibuang.
 */
export function validateSuggestion(
  packet: EvidencePacket,
  suggestion: ReviewSuggestion,
): SuggestionValidation {
  const rejections = validateCriteria(packet, suggestion.criteria);
  if (rejections.length > 0) return { ok: false, rejections };
  return { ok: true, suggestion };
}

/** Dipakai juga saat usulan mengalir, sebelum butir berikutnya tiba. */
export function validateCriteria(
  packet: EvidencePacket,
  criteria: CriterionSuggestion[],
): CitationRejection[] {
  const criteriaById = new Map(packet.criteria.map((item) => [item.id, item]));
  const artifacts = new Map(packet.artifacts.map((item) => [item.id, item]));
  const seen = new Set<string>();
  const rejections: CitationRejection[] = [];

  for (const entry of criteria) {
    const criterion = criteriaById.get(entry.criterionId);

    if (!criterion) {
      rejections.push({ kind: "unknown_criterion", id: entry.criterionId });
      continue;
    }

    if (seen.has(entry.criterionId)) {
      rejections.push({ kind: "duplicate_criterion", id: entry.criterionId });
    }
    seen.add(entry.criterionId);

    for (const reference of entry.evidence) {
      const artifact = artifacts.get(reference.artifactId);
      if (!artifact) {
        rejections.push({
          kind: "unknown_artifact",
          id: reference.artifactId,
        });
      } else if (!artifact.studentAuthored || ["ai_scaffolding", "lecturer_feedback"].includes(artifact.kind)) {
        rejections.push({ kind: "non_student_evidence", id: artifact.id });
      } else if (!containsQuote(artifact.content, reference.excerpt)) {
        rejections.push({ kind: "untraceable_excerpt", id: artifact.id });
      }
    }

    if (!isCoherent(entry)) rejections.push({ kind: "incoherent_score", id: entry.criterionId });
    if (entry.suggestedScore !== null) {
      if (criterion.levels.length === 0) {
        rejections.push({ kind: "score_without_levels", id: criterion.id });
      } else if (
        !criterion.levels.some((level) => level.score === entry.suggestedScore)
      ) {
        rejections.push({
          kind: "score_outside_rubric",
          id: criterion.id,
          score: entry.suggestedScore,
        });
      }
    }
  }

  return rejections;
}

/** Butir yang ditandai kurang bukti tidak boleh sekaligus membawa skor. */
export function isCoherent(entry: CriterionSuggestion): boolean {
  return !(entry.insufficientEvidence && entry.suggestedScore !== null);
}

export function studentArtifacts(packet: EvidencePacket): EvidenceArtifact[] {
  return packet.artifacts.filter((item) => item.studentAuthored);
}

export function scaffoldingArtifacts(
  packet: EvidencePacket,
): EvidenceArtifact[] {
  return packet.artifacts.filter((item) => !item.studentAuthored);
}
