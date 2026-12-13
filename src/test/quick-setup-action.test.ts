/** @format */

// @vitest-environment node

import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { AuthorizationError } from "@/lib/errors";

const requireLecturerOfClass = vi.fn();
const generateQuickSetupDraft = vi.fn();
const insert = vi.fn();
const update = vi.fn();
const read = vi.fn();
const consumeRateLimit = vi.fn(async () => true);
const touchedTables: string[] = [];

vi.mock("server-only", () => ({}));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

vi.mock("@/lib/supabase/auth", () => ({
  requireLecturerOfClass: (classId: string) => requireLecturerOfClass(classId),
}));

vi.mock("@/server/services/rate-limit", () => ({
  consumeRateLimit: () => consumeRateLimit(),
  RATE_LIMIT_MESSAGE: { quick_setup: "Terlalu banyak penyusunan draf." },
}));

vi.mock("@/server/ai/quick-setup", async () => {
  const actual = await vi.importActual<
    typeof import("@/server/ai/quick-setup")
  >("@/server/ai/quick-setup");
  return {
    ...actual,
    generateQuickSetupDraft: (input: unknown) => generateQuickSetupDraft(input),
  };
});

vi.mock("@/lib/supabase/server", () => ({
  createClient: async () => ({
    from: (table: string) => {
      touchedTables.push(table);
      const chain = {
        eq: () => chain,
        is: () => chain,
        maybeSingle: () => read(table),
        then: (resolve: (value: { error: null }) => unknown) => resolve({ error: null }),
      };
      return {
        select: () => chain,
        insert: (row: Record<string, unknown>) => insert(row),
        update: (patch: Record<string, unknown>) => {
          update(patch);
          return chain;
        },
      };
    },
  }),
}));

const {
  approveQuickSetupDraftAction,
  discardQuickSetupDraftAction,
  generateQuickSetupDraftAction,
  updateQuickSetupDraftAction,
} = await import("@/actions/courses/quick-setup");

const CLASS_ID = "11111111-1111-4111-8111-111111111111";
const RESOURCE_ID = "22222222-2222-4222-8222-222222222222";
const DRAFT_ID = "33333333-3333-4333-8333-333333333333";

const DRAFT = {
  learningOutcomes: [{ title: "Menganalisis kedudukan warga negara" }],
  meetings: [
    {
      sequence: 1,
      title: "Kedudukan warga negara",
      objectives: ["Menjelaskan dasar konstitusional"],
      suggestedMaterials: [],
      suggestedActivities: ["Diskusi kasus"],
      assessmentSuggestions: [],
      criticalThinkingDimensions: [],
      ptaiCandidate: true,
    },
  ],
  references: [],
  warnings: [],
  ambiguities: [],
};

const PROVENANCE = {
  resourceId: RESOURCE_ID,
  resourceTitle: "RPS Pendidikan Kewarganegaraan",
  checksum: "abc123",
  extractedAt: "2026-08-31T00:00:00.000Z",
  documentType: "rps" as const,
  instruction: null,
  model: "gemini-3.5-flash-lite",
  promptVersion: 1,
  truncated: false,
};

function form(extra: Record<string, string> = {}): FormData {
  const data = new FormData();
  data.set("classId", CLASS_ID);
  data.set("resourceId", RESOURCE_ID);
  data.set("documentType", "rps");
  for (const [key, value] of Object.entries(extra)) data.set(key, value);
  return data;
}

beforeEach(() => {
  vi.clearAllMocks();
  touchedTables.length = 0;
  consumeRateLimit.mockResolvedValue(true);
  requireLecturerOfClass.mockResolvedValue({ id: "lecturer" });
  generateQuickSetupDraft.mockResolvedValue({
    ok: true,
    draft: DRAFT,
    provenance: PROVENANCE,
  });
  insert.mockResolvedValue({ error: null });
  read.mockImplementation((table: string) => Promise.resolve({ data: table === "ai_material_drafts"
    ? { source_resource_id: RESOURCE_ID, instruction: {} }
    : { extraction_status: "succeeded", extracted_text: "Pertemuan 1: Kedudukan warga negara dalam konstitusi." } }));
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe("penyusunan draf", () => {
  it.each([undefined, "mandiri", "auto"])("meneruskan pilihan %s; field hilang berarti mandiri", async (preferredEngine) => {
    await generateQuickSetupDraftAction({}, form(preferredEngine === undefined ? {} : { preferredEngine }));
    expect(generateQuickSetupDraft).toHaveBeenCalledWith(expect.objectContaining({ preferredEngine: preferredEngine ?? "mandiri" }));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ instruction: expect.objectContaining({ preferredEngine: preferredEngine ?? "mandiri" }) }));
  });

  it.each(["", "gemini", "fake", "secret"])("menolak pilihan mesin tidak sah: %s", async (preferredEngine) => {
    const state = await generateQuickSetupDraftAction({}, form({ preferredEngine }));
    expect(state.fieldErrors?.preferredEngine).toBeDefined();
    expect(requireLecturerOfClass).not.toHaveBeenCalled();
    expect(consumeRateLimit).not.toHaveBeenCalled();
    expect(generateQuickSetupDraft).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("rate limit tetap berlaku untuk mandiri default", async () => {
    consumeRateLimit.mockResolvedValue(false);
    expect((await generateQuickSetupDraftAction({}, form())).error).toContain("Terlalu banyak");
    expect(generateQuickSetupDraft).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("menyimpan kategori penolakan eksternal dan menampilkannya pada hasil aksi", async () => {
    generateQuickSetupDraft.mockResolvedValue({ ok: true, draft: DRAFT, provenance: {
      ...PROVENANCE, model: "mandiri-extractive-template-v1", preferredEngine: "auto",
      fallbackReason: "external_rejected", externalFailureCategory: "invalid_output",
    } });
    const state = await generateQuickSetupDraftAction({}, form({ preferredEngine: "auto" }));
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ instruction: expect.objectContaining({
      preferredEngine: "auto", fallbackReason: "external_rejected", externalFailureCategory: "invalid_output",
    }) }));
    expect(state.message).toContain("JSON atau struktur draf tidak valid");
    expect(state.message).toContain("Draf disusun dengan Mandiri");
  });

  it("tidak mengarang kategori kegagalan untuk hasil tanpa kegagalan eksternal", async () => {
    await generateQuickSetupDraftAction({}, form());
    expect(insert.mock.calls[0]![0].instruction).not.toHaveProperty("externalFailureCategory");
  });

  it("menolak dosen di luar kelas sebelum AI dipanggil", async () => {
    requireLecturerOfClass.mockRejectedValue(new AuthorizationError());

    const state = await generateQuickSetupDraftAction({}, form());

    expect(state.ok).toBeUndefined();
    expect(generateQuickSetupDraft).not.toHaveBeenCalled();
    expect(insert).not.toHaveBeenCalled();
  });

  it("menyimpan draf agar bertahan setelah halaman ditutup", async () => {
    const state = await generateQuickSetupDraftAction({}, form());

    expect(state.ok).toBe(true);
    expect(insert).toHaveBeenCalledTimes(1);
    const row = insert.mock.calls[0]![0] as Record<string, unknown>;
    expect(JSON.parse(row["output"] as string)).toMatchObject({
      meetings: [{ sequence: 1 }],
    });
  });

  it("menautkan draf ke dokumen sumber beserta sidik isinya", async () => {
    await generateQuickSetupDraftAction({}, form());

    const row = insert.mock.calls[0]![0] as Record<string, unknown>;
    expect(row["source_resource_id"]).toBe(RESOURCE_ID);
    expect(row["grounding"]).toBe("source_bound");
    expect(row["model"]).toBe("gemini-3.5-flash-lite");
    expect(row["prompt_version"]).toBe(1);
    expect(row["instruction"]).toMatchObject({
      checksum: "abc123",
      extractedAt: "2026-08-31T00:00:00.000Z",
      documentType: "rps",
    });
  });

  it("menyimpan identitas engine mandiri, hash sumber, dan alasan fallback", async () => {
    generateQuickSetupDraft.mockResolvedValue({ ok: true, draft: DRAFT,
      provenance: { ...PROVENANCE, model: "mandiri-extractive-template-v1", fallbackReason: "not_configured", sourceTextHash: "a".repeat(64) } });
    await generateQuickSetupDraftAction({}, form());
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({ model: "mandiri-extractive-template-v1",
      instruction: expect.objectContaining({ fallbackReason: "not_configured", sourceTextHash: "a".repeat(64) }) }));
  });

  // Draf adalah artefak penyusunan. Tidak boleh ada satu pun baris struktur
  // kelas yang lahir dari sini.
  it("tidak menyentuh tabel struktur kelas mana pun", async () => {
    await generateQuickSetupDraftAction({}, form());

    expect(touchedTables).toEqual(["ai_material_drafts"]);
  });

  it("tidak menerbitkan apa pun", async () => {
    await generateQuickSetupDraftAction({}, form());

    const row = insert.mock.calls[0]![0] as Record<string, unknown>;
    expect(row["status"]).toBeUndefined();
    expect(row["published_resource_id"]).toBeUndefined();
    expect(row["approved_by"]).toBeUndefined();
  });

  it("menyusun ulang sebagai draf baru, tanpa menimpa yang lama", async () => {
    await generateQuickSetupDraftAction({}, form());
    await generateQuickSetupDraftAction({}, form({ instruction: "ringkas" }));

    expect(insert).toHaveBeenCalledTimes(2);
    expect(update).not.toHaveBeenCalled();
  });

  it("meneruskan pesan penolakan ekstraksi apa adanya", async () => {
    generateQuickSetupDraft.mockResolvedValue({
      ok: false,
      reason: "extraction_pending",
    });

    const state = await generateQuickSetupDraftAction({}, form());

    expect(state.error).toContain("belum dapat dibaca");
    expect(insert).not.toHaveBeenCalled();
  });

  it("menolak jenis dokumen yang tidak dikenal", async () => {
    const state = await generateQuickSetupDraftAction(
      {},
      form({ documentType: "skripsi" }),
    );

    expect(state.fieldErrors?.["documentType"]).toBeDefined();
    expect(generateQuickSetupDraft).not.toHaveBeenCalled();
  });
});

describe("keputusan dosen atas draf", () => {
  function statusForm(): FormData {
    const data = new FormData();
    data.set("draftId", DRAFT_ID);
    data.set("classId", CLASS_ID);
    return data;
  }

  it("menyetujui draf tanpa membuat struktur kelas", async () => {
    const state = await approveQuickSetupDraftAction({}, statusForm());

    expect(state.ok).toBe(true);
    expect(update).toHaveBeenCalledWith(
      expect.objectContaining({ status: "approved" }),
    );
    expect(touchedTables).toEqual(["ai_material_drafts"]);
    expect(state.message).toContain("belum dilakukan");
  });

  it("membuang draf tanpa menyetujuinya", async () => {
    await discardQuickSetupDraftAction({}, statusForm());

    expect(update).toHaveBeenCalledWith({ status: "discarded" });
  });

  it("menolak pembuangan oleh dosen di luar kelas", async () => {
    requireLecturerOfClass.mockRejectedValue(new AuthorizationError());

    await discardQuickSetupDraftAction({}, statusForm());

    expect(update).not.toHaveBeenCalled();
  });

  it.each(["Pertemuan 1: Kedudukan warga negara dalam konstitusi.", "Kutipan rekaan dari klien"])("memverifikasi kutipan sumber saat menyimpan: %s", async (sourceExcerpt) => {
    const result = await updateQuickSetupDraftAction({ draftId: DRAFT_ID, classId: CLASS_ID,
      draft: { ...DRAFT, meetings: [{ ...DRAFT.meetings[0], sourceExcerpt }] } });
    if (sourceExcerpt.startsWith("Pertemuan")) {
      expect(result).toEqual({ ok: true });
      expect(update).toHaveBeenCalledOnce();
    } else {
      expect(result).toMatchObject({ ok: false, error: expect.stringContaining("kutipan rekaan") });
      expect(update).not.toHaveBeenCalled();
    }
  });
});
