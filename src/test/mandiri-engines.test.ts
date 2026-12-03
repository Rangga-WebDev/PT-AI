/** @format */
// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { containsQuote, MANDIRI_LABEL, sourceSpans } from "@/lib/agents/engine";
import { localQuickSetup, localSixUnitPlan } from "@/lib/agents/local-drafts";
import { localRubricReview } from "@/lib/agents/local-review";
import { hasTraceableUnitExcerpts, unitPlanSchema } from "@/lib/ai/unit-plan";
import { validateSuggestion, type EvidencePacket } from "@/lib/ai/evidence-packet";
import { STAGE_ORDER } from "@/lib/constants/stages";
vi.mock("server-only", () => ({}));

const SOURCE = "CPMK 1: Memeriksa bukti dalam keputusan publik.\nPertemuan 1: Klaim dan bukti dalam diskusi warga.\nPertemuan 2: Memeriksa asumsi sebelum menarik simpulan.\nMusyawarah adalah proses membahas alasan dan bukti bersama sebelum membuat keputusan.";
const packet: EvidencePacket = {
  attemptId: "attempt", activityTitle: "Analisis", activityPrompt: "Periksa bukti", stageTitle: "Analisis", unitTitle: "Unit", rubricTitle: "Rubrik",
  criteria: [{ id: "criterion", code: "A1", description: "Memeriksa klaim dan bukti", dimension: "analysis", weight: 1,
    levels: [{ label: "Baik", descriptor: "Bukti mendukung klaim", score: 100 }] }],
  artifacts: [
    { id: "student", kind: "initial_response", label: "Respons awal", studentAuthored: true, content: "Klaim memerlukan bukti yang dapat diperiksa kembali." },
    { id: "ai", kind: "ai_scaffolding", label: "Bantuan", studentAuthored: false, content: "Bukti dan klaim yang sangat lengkap disusun oleh AI." },
  ],
};

describe("engine mandiri berbasis sumber literal", () => {
  it("mengekstrak RPS tanpa menambah capaian, referensi, atau kutipan", () => {
    const draft = localQuickSetup(SOURCE, "rps");
    expect(draft.learningOutcomes).toHaveLength(1);
    expect(draft.meetings.map((item) => item.sequence)).toEqual([1, 2]);
    expect(draft.references).toEqual([]);
    for (const entry of [...draft.learningOutcomes, ...draft.meetings]) expect(SOURCE).toContain(entry.sourceExcerpt);
    expect(draft.meetings.every((item) => item.objectives.length === 0)).toBe(true);
    expect(draft.warnings).toContain(MANDIRI_LABEL);
  });
  it("tidak menebak jadwal RPS tanpa penanda dan menjelaskan cara melengkapinya", () => {
    const draft = localQuickSetup("Ini paragraf bahan ajar tanpa susunan pertemuan atau capaian yang eksplisit.", "rps");
    expect(draft.meetings).toEqual([]);
    expect(draft.learningOutcomes).toEqual([]);
    expect(draft.ambiguities.join(" ")).toContain("Pertemuan 1: Topik");
  });
  it("membentuk satu pertemuan bahan ajar sebagai usulan, bukan jadwal sumber", () => {
    const draft = localQuickSetup(SOURCE.split("\n").at(-1)!, "reading");
    expect(draft.meetings).toHaveLength(1);
    expect(draft.warnings.join(" ")).toContain("bukan jadwal");
  });
  it.each(["", "  \n ", "Judul.pdf"])("menolak sumber unit yang tidak memadai: %j", (text) => {
    expect(() => localSixUnitPlan(text, "Pertemuan")).toThrow(/paragraf lengkap/);
  });
  it("menolak sumber RPS kosong", () => expect(() => localQuickSetup("\n ", "rps")).toThrow());
  it("membuat enam unit unik dan 36 tahap, semuanya dengan kutipan terverifikasi", () => {
    const plan = localSixUnitPlan(SOURCE, "Diskusi");
    expect(unitPlanSchema.safeParse(plan).success).toBe(true);
    expect(hasTraceableUnitExcerpts(plan, SOURCE)).toBe(true);
    expect(plan.units).toHaveLength(6);
    for (const unit of plan.units) {
      expect(unit.activities.map((activity) => activity.stageKey)).toEqual(STAGE_ORDER);
      expect(SOURCE).toContain(unit.sourceExcerpt);
      expect(unit.case.context).toContain("Kasus hipotetis");
    }
    expect(plan.warnings.join(" ")).toContain("dipakai ulang");
  });
  it("menjaga offset teks asli dan tidak menggabungkan kutipan terpisah", () => {
    const source = "  Klaim  pertama mempunyai bukti yang perlu diperiksa.\n\tKlaim kedua mempunyai konteks berbeda.";
    for (const span of sourceSpans(source)) expect(source.slice(span.start, span.end)).toBe(span.text);
    expect(containsQuote(source, "Klaim pertama mempunyai bukti")).toBe(true);
    expect(containsQuote(source, "Klaim pertama konteks berbeda")).toBe(false);
    expect(containsQuote(source, " ")).toBe(false);
  });
});

describe("review mandiri bukan penyekoran semantik", () => {
  it("menghasilkan checklist per rubrik dengan bukti mahasiswa saja dan skor kosong", () => {
    const suggestion = localRubricReview(packet);
    expect(validateSuggestion(packet, suggestion).ok).toBe(true);
    expect(suggestion.criteria[0]).toMatchObject({ suggestedScore: null, confidence: "low", insufficientEvidence: true });
    expect(suggestion.criteria[0]!.evidence).toEqual([{ artifactId: "student", excerpt: packet.artifacts[0]!.content }]);
    expect(suggestion.criteria[0]!.rationale).toContain("Bukti mendukung klaim");
  });
  it("meminta bukti saat artefak kosong dan tidak menggantinya dengan bantuan AI", () => {
    const suggestion = localRubricReview({ ...packet, artifacts: [packet.artifacts[1]!] });
    expect(suggestion.criteria[0]!.evidence).toEqual([]);
    expect(suggestion.limitations.join(" ")).toContain("Belum ada teks karya mahasiswa");
  });
  it("menolak teks kutipan rekaan meskipun ID valid, dan kutipan karya AI", () => {
    const suggestion = localRubricReview(packet);
    suggestion.criteria[0]!.evidence = [{ artifactId: "student", excerpt: "Simpulan yang dikarang" }];
    expect(validateSuggestion(packet, suggestion).ok).toBe(false);
    suggestion.criteria[0]!.evidence = [{ artifactId: "ai", excerpt: packet.artifacts[1]!.content }];
    expect(validateSuggestion(packet, suggestion).ok).toBe(false);
  });
});