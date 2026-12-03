/** @format */

// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/lib/errors";
import type { ReviewStep } from "@/server/ai/lecturer-review";
import type { AiProvider } from "@/server/ai/types";
import { MANDIRI_MODEL } from "@/lib/agents/engine";

const requireLecturerOfClass = vi.fn();
const getAttemptReview = vi.fn();
const listRevisions = vi.fn();
const getReflectionByAttempt = vi.fn();
const listLecturerFeedback = vi.fn();
const auditInsert = vi.fn();
const touchedTables: string[] = [];
const results: Record<string, unknown[]> = {};

vi.mock("server-only", () => ({}));

vi.mock("@/lib/supabase/auth", () => ({
  requireLecturerOfClass: (id: string) => requireLecturerOfClass(id),
}));

vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: (table: string) => {
      touchedTables.push(`admin:${table}`);
      return { insert: (row: unknown) => auditInsert(row) };
    },
  }),
}));

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from(table: string) {
      touchedTables.push(table);
      const chain = {
        select: () => chain,
        eq: () => chain,
        in: () => chain,
        order: () => chain,
        then: (resolve: (value: { data: unknown[] }) => unknown) =>
          resolve({ data: results[table] ?? [] }),
      };
      return chain;
    },
  }),
}));

vi.mock("@/server/repositories/mastery", () => ({
  getAttemptReview: (id: string) => getAttemptReview(id),
}));

vi.mock("@/server/repositories/revisions", () => ({
  listRevisions: (id: string) => listRevisions(id),
  getReflectionByAttempt: (id: string) => getReflectionByAttempt(id),
  listLecturerFeedback: (id: string) => listLecturerFeedback(id),
}));

const { prepareReview, streamReview } =
  await import("@/server/ai/lecturer-review");
const { setProvider, PROVIDER_TIMEOUT_MS } = await import("@/server/ai/provider");

async function collectSteps(lecturerId = "lecturer"): Promise<ReviewStep[]> {
  const prepared = await prepareReview(ATTEMPT_ID);
  if (!prepared.ok) throw new Error(prepared.reason);
  const steps: ReviewStep[] = [];
  for await (const step of streamReview(prepared, lecturerId)) {
    steps.push(step);
  }
  return steps;
}

/** Bentuk hasil akhir aliran, setara satu permintaan tanpa aliran. */
async function requestReviewSuggestion(attemptId: string, lecturerId: string) {
  const prepared = await prepareReview(attemptId);
  if (!prepared.ok) return { ok: false as const, reason: prepared.reason };

  for await (const step of streamReview(prepared, lecturerId)) {
    if (step.type === "error") {
      return { ok: false as const, reason: step.reason };
    }
    if (step.type === "done") {
      return {
        ok: true as const,
        data: { suggestion: step.suggestion, packet: prepared.packet },
      };
    }
  }
  throw new Error("Aliran berakhir tanpa peristiwa akhir.");
}

function auditRow(action: string) {
  const call = auditInsert.mock.calls.find(
    ([row]) => (row as { action: string }).action === action,
  );
  return call?.[0] as { after: Record<string, unknown> } | undefined;
}

const ATTEMPT_ID = "11111111-1111-4111-8111-111111111111";
const CLASS_ID = "22222222-2222-4222-8222-222222222222";
const CRITERION_ID = "33333333-3333-4333-8333-333333333333";
const REVISION_ID = "44444444-4444-4444-8444-444444444444";
const SCAFFOLD_ID = "55555555-5555-4555-8555-555555555555";

let promptSeen = "";

function stub(text: string): AiProvider {
  return {
    async generateStructured({ prompt }) {
      promptSeen = prompt;
      return { text, inputTokens: 1, outputTokens: 1, latencyMs: 1 };
    },
    async embed(texts) {
      return texts.map(() => []);
    },
  };
}

function validOutput(overrides: Record<string, unknown> = {}) {
  return JSON.stringify({
    criteria: [
      {
        criterionId: CRITERION_ID,
        suggestedScore: 50,
        confidence: "medium",
        evidence: [{ artifactId: REVISION_ID, excerpt: "menambahkan asumsi" }],
        rationale: "Mahasiswa menambahkan asumsi pada revisi pertama.",
        insufficientEvidence: false,
      },
    ],
    overallObservations: [],
    suggestedFeedback: "Perkuat penelusuran bukti pada revisi berikutnya.",
    limitations: [],
    ...overrides,
  });
}

function review(overrides: Record<string, unknown> = {}) {
  return {
    attemptId: ATTEMPT_ID,
    content: "Klaim utamanya adalah kebebasan berpendapat.",
    submittedAt: "2026-09-01T09:14:00.000Z",
    studentId: "student-1",
    studentName: "Mahasiswa Uji",
    studentIdentifier: "DEV-MHS-001",
    activityId: "activity-1",
    activityTitle: "Analisis klaim",
    activityPrompt: "Uraikan klaim utama.",
    stageTitle: "Analisis",
    stageSequence: 2,
    unitTitle: "Unit 1",
    classId: CLASS_ID,
    className: "PKN A",
    rubric: {
      id: "rubric-1",
      title: "Rubrik berpikir kritis",
      criteria: [
        {
          id: CRITERION_ID,
          code: "A1",
          description: "Mengidentifikasi klaim dan asumsi.",
          dimension: "analysis",
          weight: 2,
          levels: [
            {
              label: "Belum tampak",
              descriptor: "Tidak tampak sama sekali.",
              score: 0,
            },
            {
              label: "Berkembang",
              descriptor: "Sebagian tampak.",
              score: 50,
            },
          ],
        },
      ],
    },
    existingMastery: null,
    ...overrides,
  };
}

beforeEach(() => {
  vi.clearAllMocks();
  touchedTables.length = 0;
  promptSeen = "";
  for (const key of Object.keys(results)) delete results[key];

  requireLecturerOfClass.mockResolvedValue({ id: "lecturer" });
  getAttemptReview.mockResolvedValue(review());
  listRevisions.mockResolvedValue([
    {
      id: REVISION_ID,
      revisionNumber: 1,
      content: "Saya menambahkan asumsi yang belum diperiksa.",
      submittedAt: "2026-09-01T09:34:00.000Z",
      reasons: [],
    },
  ]);
  getReflectionByAttempt.mockResolvedValue(null);
  listLecturerFeedback.mockResolvedValue([]);
  auditInsert.mockResolvedValue({ error: null });

  results["ai_feedback"] = [
    {
      id: SCAFFOLD_ID,
      kind: "hint",
      title: "Petunjuk",
      body: "Coba periksa asumsi di balik klaim itu.",
      ai_interactions: { attempt_id: ATTEMPT_ID },
    },
  ];

  setProvider(stub(validOutput()));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  setProvider(null);
  vi.unstubAllEnvs();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("otorisasi", () => {
  it("menolak dosen di luar kelas sebelum bukti dikumpulkan", async () => {
    requireLecturerOfClass.mockRejectedValue(new AuthorizationError());

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result).toEqual({ ok: false, reason: "forbidden" });
    expect(listRevisions).not.toHaveBeenCalled();
    expect(promptSeen).toBe("");
  });

  it("menolak pekerjaan yang tidak terlihat lewat sesi", async () => {
    getAttemptReview.mockResolvedValue(null);

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result).toEqual({ ok: false, reason: "attempt_not_found" });
    expect(requireLecturerOfClass).not.toHaveBeenCalled();
  });

  it("memeriksa kelas yang berasal dari pekerjaan itu sendiri", async () => {
    await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(requireLecturerOfClass).toHaveBeenCalledWith(CLASS_ID);
  });
});

describe("rubrik sebagai dasar", () => {
  it("menolak aktivitas tanpa rubrik", async () => {
    getAttemptReview.mockResolvedValue(review({ rubric: null }));

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result).toEqual({ ok: false, reason: "no_rubric" });
    expect(promptSeen).toBe("");
  });

  it("menolak rubrik tanpa kriteria", async () => {
    getAttemptReview.mockResolvedValue(
      review({ rubric: { id: "r", title: "Kosong", criteria: [] } }),
    );

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result).toEqual({ ok: false, reason: "no_rubric" });
  });

  it("mengirim deskriptor rubrik beserta skor yang sah", async () => {
    await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(promptSeen).toContain("Rubrik berpikir kritis");
    expect(promptSeen).toContain("skor 50 (Berkembang): Sebagian tampak.");
    expect(promptSeen).toContain(`criterionId: ${CRITERION_ID}`);
  });
});

describe("pemisahan karya mahasiswa dan bantuan AI", () => {
  it("menempatkan bantuan AI di bagiannya sendiri", async () => {
    await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    const student = promptSeen.split("=== KARYA MAHASISWA ===")[1] ?? "";
    const studentOnly = student.split("=== BANTUAN AI")[0] ?? "";
    const scaffolding = promptSeen.split("=== BANTUAN AI")[1] ?? "";

    expect(studentOnly).toContain(REVISION_ID);
    expect(studentOnly).not.toContain(SCAFFOLD_ID);
    expect(scaffolding).toContain(SCAFFOLD_ID);
  });

  // Larangan ini yang mencegah mahasiswa diberi kredit atas gagasan AI.
  it("menyatakan larangan memberi kredit atas bantuan AI", async () => {
    const { REVIEW_SYSTEM_INSTRUCTION } =
      await import("@/server/ai/review-prompt");
    const instruction = REVIEW_SYSTEM_INSTRUCTION.replace(/\s+/g, " ");

    expect(instruction).toContain("BUKAN karya mahasiswa");
    expect(instruction).toContain("Jangan menduga pekerjaan yang tidak ada");
    expect(instruction).toContain("Dosen yang memutuskan");
  });
});

describe("penolakan keluaran", () => {
  it("menolak keluaran yang bukan JSON", async () => {
    setProvider(stub("bukan json"));

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    expect(auditRow("ai_review_suggestion")!.after).toMatchObject({ model: MANDIRI_MODEL, fallbackReason: "external_rejected" });
  });

  it("menolak keluaran yang tidak lolos skema", async () => {
    setProvider(stub(JSON.stringify({ criteria: [] })));

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    expect(auditRow("ai_review_suggestion")!.after.model).toBe(MANDIRI_MODEL);
  });

  // Bukti karangan membatalkan seluruh usulan.
  it("menolak kutipan artefak yang tidak ada di paket", async () => {
    setProvider(
      stub(
        validOutput({
          criteria: [
            {
              criterionId: CRITERION_ID,
              suggestedScore: 50,
              confidence: "high",
              evidence: [
                { artifactId: "artefak-karangan", excerpt: "tidak ada" },
              ],
              rationale: "Mengutip bukti yang tidak pernah ada.",
              insufficientEvidence: false,
            },
          ],
        }),
      ),
    );

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    expect(auditRow("ai_review_suggestion")!.after.model).toBe(MANDIRI_MODEL);
    if (result.ok) expect(result.data.suggestion.criteria[0]!.evidence.every((item) => item.artifactId !== "artefak-karangan")).toBe(true);
  });

  it("menolak skor di luar level rubrik", async () => {
    setProvider(
      stub(
        validOutput({
          criteria: [
            {
              criterionId: CRITERION_ID,
              suggestedScore: 87,
              confidence: "high",
              evidence: [],
              rationale: "Skor yang tidak ada pada level mana pun.",
              insufficientEvidence: false,
            },
          ],
        }),
      ),
    );

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    if (result.ok) expect(result.data.suggestion.criteria[0]!.suggestedScore).toBeNull();
  });

  it("melaporkan penyedia yang gagal tanpa membocorkan pesannya", async () => {
    setProvider({
      async generateStructured() {
        throw new Error("GEMINI_API_KEY bocor di sini");
      },
      async embed() {
        return [];
      },
    });

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    expect(auditRow("ai_review_suggestion")!.after).toMatchObject({ model: MANDIRI_MODEL, fallbackReason: "external_rejected" });
    expect(JSON.stringify(result)).not.toContain("bocor");
  });
});

describe("wewenang nilai akhir", () => {
  it("tidak menulis nilai, ketuntasan, maupun percabangan", async () => {
    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    for (const table of [
      "mastery_results",
      "critical_thinking_scores",
      "branching_decisions",
      "assessment_scores",
      "feedback_records",
    ]) {
      expect(touchedTables).not.toContain(table);
    }
  });

  // `ai_interactions` menjadi sumber variabel penelitian penggunaan AI oleh
  // mahasiswa; panggilan dosen tidak boleh mencemarinya.
  it("tidak menulis ke ai_interactions", async () => {
    await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(touchedTables).not.toContain("ai_interactions");
    expect(touchedTables).not.toContain("admin:ai_interactions");
  });

  it("mencatat jejak usulan ke audit_logs", async () => {
    await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(auditInsert).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ai_review_suggestion",
        subject_table: "attempts",
        subject_id: ATTEMPT_ID,
        actor_id: "lecturer",
      }),
    );

    const row = auditRow("ai_review_suggestion")!;
    expect(row.after["evidenceIds"]).toContain(REVISION_ID);
    expect(row.after["rubricCriteriaIds"]).toContain(CRITERION_ID);
  });

  // Jejak harus cukup untuk menjawab: siapa dinilai, pekerjaan apa, oleh
  // dosen mana, dengan model dan prompt versi berapa.
  it("mencatat identitas pekerjaan, model, dan versi prompt", async () => {
    await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    const row = auditRow("ai_review_suggestion")!;
    expect(row.after["studentId"]).toBe("student-1");
    expect(row.after["activityId"]).toBe("activity-1");
    expect(row.after["classId"]).toBe(CLASS_ID);
    expect(row.after["lecturerId"]).toBe("lecturer");
    expect(row.after["model"]).toBeTruthy();
    expect(row.after["promptVersion"]).toBeTruthy();
    expect(row.after["at"]).toBeTruthy();
    expect(row.after["suggestedFeedback"]).toBe(
      "Perkuat penelusuran bukti pada revisi berikutnya.",
    );
  });

  // Usulan yang tampil tanpa jejak membuat keputusan dosen kelak tidak dapat
  // ditelusuri. Lebih baik gagal terang-terangan.
  it("menahan usulan ketika pencatatan jejak dilempar", async () => {
    auditInsert.mockRejectedValue(new Error("audit down"));

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toBe("provenance_failed");
  });

  it("menahan usulan ketika pencatatan jejak ditolak basis data", async () => {
    auditInsert.mockResolvedValue({ error: { code: "42501" } });

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(false);
    expect(result.ok === false && result.reason).toBe("provenance_failed");
  });
});

describe("bukti yang belum cukup", () => {
  // Artefak milik pekerjaan lain tidak pernah masuk paket, sehingga kutipan
  // kepadanya ditolak seperti kutipan karangan.
  it("menolak kutipan ke revisi yang bukan milik pekerjaan ini", async () => {
    listRevisions.mockResolvedValue([]);

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    expect(auditRow("ai_review_suggestion")!.after.model).toBe(MANDIRI_MODEL);
    if (result.ok) expect(result.data.suggestion.criteria[0]!.evidence.every((item) => item.artifactId !== REVISION_ID)).toBe(true);
  });

  it("menerima usulan yang menyatakan bukti belum cukup", async () => {
    setProvider(
      stub(
        validOutput({
          criteria: [
            {
              criterionId: CRITERION_ID,
              suggestedScore: null,
              confidence: "low",
              evidence: [],
              rationale: "Bukti belum cukup untuk menilai dimensi ini.",
              insufficientEvidence: true,
            },
          ],
        }),
      ),
    );

    const result = await requestReviewSuggestion(ATTEMPT_ID, "lecturer");

    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.data.suggestion.criteria[0]?.suggestedScore).toBeNull();
  });
});

describe("usulan yang mengalir per kriteria", () => {
  const SECOND_ID = "66666666-6666-4666-8666-666666666666";

  function streaming(chunks: string[]): AiProvider {
    return {
      async generateStructured() {
        throw new Error("Jalur tanpa aliran tidak boleh dipakai.");
      },
      async *streamStructured({ prompt }) {
        promptSeen = prompt;
        for (const chunk of chunks) yield chunk;
      },
      async embed(texts) {
        return texts.map(() => []);
      },
    };
  }

  const pieces = (text: string, size = 9) =>
    Array.from({ length: Math.ceil(text.length / size) }, (_, index) =>
      text.slice(index * size, (index + 1) * size),
    );

  function twoCriteria(secondEvidence: string) {
    getAttemptReview.mockResolvedValue(
      review({
        rubric: {
          id: "rubric-1",
          title: "Rubrik berpikir kritis",
          criteria: [
            review().rubric.criteria[0],
            {
              ...review().rubric.criteria[0],
              id: SECOND_ID,
              code: "E1",
              dimension: "evaluation",
            },
          ],
        },
      }),
    );

    const first = JSON.parse(validOutput()).criteria[0];
    return validOutput({
      criteria: [
        first,
        {
          ...first,
          criterionId: SECOND_ID,
          evidence: [{ artifactId: secondEvidence, excerpt: "menambahkan asumsi" }],
        },
      ],
    });
  }

  it("mengirim kriteria sebelum hasil akhir memakai aliran penyedia", async () => {
    setProvider(streaming(pieces(validOutput())));

    const steps = await collectSteps();

    expect(steps.map((step) => step.type)).toEqual(["criterion", "done"]);
    expect(steps[0]).toMatchObject({
      entry: { criterionId: CRITERION_ID, suggestedScore: 50 },
    });
  });

  it("mencatat jejak setiap kriteria sebelum kriteria itu dikirim", async () => {
    const order: string[] = [];
    auditInsert.mockImplementation(async (row: { action: string }) => {
      order.push(`jejak:${row.action}`);
      return { error: null };
    });
    setProvider(streaming(pieces(validOutput())));

    const prepared = await prepareReview(ATTEMPT_ID);
    if (!prepared.ok) throw new Error(prepared.reason);
    for await (const step of streamReview(prepared, "lecturer")) {
      order.push(`kirim:${step.type}`);
    }

    expect(order).toEqual([
      "jejak:ai_review_criterion_shown",
      "kirim:criterion",
      "jejak:ai_review_suggestion",
      "kirim:done",
    ]);
    expect(auditRow("ai_review_criterion_shown")!.after["requestId"]).toBe(
      auditRow("ai_review_suggestion")!.after["requestId"],
    );
  });

  it("mengganti seluruh hasil bila kriteria berikutnya tidak dapat ditelusuri", async () => {
    setProvider(streaming(pieces(twoCriteria("artefak-karangan"))));

    const steps = await collectSteps();

    expect(steps.map((step) => step.type)).toEqual(["criterion", "criterion", "done"]);
    expect(steps.every((step) => step.type !== "error" && step.model === MANDIRI_MODEL)).toBe(true);
    expect(auditRow("ai_review_suggestion")!.after.fallbackReason).toBe("external_rejected");
  });

  it("menahan kriteria yang jejaknya gagal dicatat", async () => {
    auditInsert.mockResolvedValue({ error: { code: "42501" } });
    setProvider(streaming(pieces(validOutput())));

    const steps = await collectSteps();

    expect(steps).toEqual([{ type: "error", reason: "provenance_failed" }]);
  });

  it("fallback seluruh aliran tanpa menampilkan skor eksternal parsial", async () => {
    const text = twoCriteria(REVISION_ID);
    setProvider({
      ...streaming([]),
      async *streamStructured() {
        yield text.slice(0, text.indexOf(SECOND_ID));
        throw new Error("koneksi putus");
      },
    });

    const steps = await collectSteps();

    expect(steps.map((step) => step.type)).toEqual(["criterion", "criterion", "done"]);
    expect(steps.every((step) => step.type !== "criterion" || step.entry.suggestedScore === null)).toBe(true);
    expect(auditRow("ai_review_suggestion")!.after.model).toBe(MANDIRI_MODEL);
  });

  it("review tanpa key menggunakan checklist mandiri yang diaudit", async () => {
    setProvider(null); vi.stubEnv("AI_PROVIDER_MODE", ""); vi.stubEnv("GEMINI_API_KEY", "");
    const steps = await collectSteps();
    expect(steps.map((step) => step.type)).toEqual(["criterion", "done"]);
    expect(promptSeen).toBe("");
    expect(auditRow("ai_review_suggestion")!.after).toMatchObject({ model: MANDIRI_MODEL, fallbackReason: "not_configured" });
  });

  it("aliran eksternal menggantung dibatasi deadline sebelum fallback", async () => {
    vi.useFakeTimers();
    setProvider({ ...stub(""), async *streamStructured() { await new Promise(() => {}); yield ""; } });
    const pending = collectSteps();
    await vi.advanceTimersByTimeAsync(PROVIDER_TIMEOUT_MS);
    expect((await pending).map((step) => step.type)).toEqual(["criterion", "done"]);
    expect(auditRow("ai_review_suggestion")!.after.fallbackReason).toBe("external_timeout");
  });
});
