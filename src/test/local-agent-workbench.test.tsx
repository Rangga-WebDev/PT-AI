/** @format */

import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { LocalAgentWorkbench } from "@/features/agents/components/local-agent-workbench";
import {
  LOCAL_ENGINE_LABEL,
  LOCAL_SOURCE_LIMIT,
  limitLocalSource,
  localModuleToText,
  prepareLocalCoach,
  prepareLocalModule,
  prepareLocalQuestions,
  prepareLocalSource,
  prepareLocalVideo,
} from "@/lib/agents/local-workbench";
import { generatedQuestionsSchema } from "@/lib/exams/exams";
import * as selfAgent from "@/lib/exams/self-agent";
import * as videoBuilder from "@/lib/lessons/video-lesson";

// Synthetic teaching text: deterministic coverage, not production student data.
const SOURCE = `Musyawarah adalah proses pembahasan bersama untuk mencapai keputusan yang dapat diterima oleh peserta.
Demokrasi merupakan sistem pemerintahan yang menempatkan kedaulatan di tangan rakyat melalui perwakilan.
Konstitusi ialah hukum dasar tertulis yang mengatur penyelenggaraan negara dan hubungan antar lembaga.
Hak asasi manusia adalah hak dasar yang melekat pada setiap manusia dan perlu dilindungi oleh negara.
Identitas nasional adalah ciri khas suatu bangsa yang membedakannya dari bangsa lain dalam kehidupan bersama.
Musyawarah memberi kesempatan kepada peserta untuk menyampaikan alasan sebelum keputusan bersama ditetapkan.
Demokrasi membutuhkan partisipasi warga negara agar keputusan bersama dapat diperiksa melalui perwakilan.
Konstitusi memberikan dasar bagi perlindungan hak asasi manusia dalam penyelenggaraan negara sehari hari.
Identitas nasional dapat dibahas melalui bahasa persatuan serta pengalaman warga negara dalam kehidupan bersama.
Hak asasi manusia menjadi pertimbangan dalam musyawarah agar keputusan tidak mengabaikan kepentingan peserta.
Demokrasi dan konstitusi perlu dibahas bersama ketika warga negara memeriksa dasar suatu keputusan publik.
Musyawarah dalam demokrasi memerlukan alasan yang jelas serta kesempatan untuk memeriksa pendapat peserta.`;
const MATERIAL = { id: "synthetic-material", title: "Diskusi kewarganegaraan", text: SOURCE };
const ACTIONS = ["Siapkan draf modul", "Buat draf soal campuran", "Pratinjau video", "Pratinjau coach dosen"];
const RESULTS = ["Hasil draf modul", "Hasil draf soal", "Hasil pratinjau video", "Hasil panduan coach"];
const fetchGuard = vi.fn(() => { throw new Error("External fetch is forbidden in a local preview"); });
let xhrGuard: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  fetchGuard.mockClear();
  vi.stubGlobal("fetch", fetchGuard);
  xhrGuard = vi.spyOn(XMLHttpRequest.prototype, "open").mockImplementation(() => { throw new Error("External XHR is forbidden"); });
});

afterEach(() => {
  cleanup();
  expect(fetchGuard).not.toHaveBeenCalled();
  expect(xhrGuard).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe("local workbench pure functions", () => {
  it("caps the source before analysis and exports honest coverage with only exact source spans", () => {
    const text = SOURCE.replaceAll(" adalah ", "  adalah\t") + "\n" + " ".repeat(LOCAL_SOURCE_LIMIT) + "JANGAN_DIPROSES";
    const source = { ...MATERIAL, text };
    const limited = limitLocalSource(source);
    expect(limited.text).toHaveLength(LOCAL_SOURCE_LIMIT);
    expect(limited.originalCharacters).toBe(text.length);
    expect(limited.coverage).toContain("Sumber dipotong: hanya 20.000 karakter pertama");
    const prepared = prepareLocalSource(source);
    const draft = prepareLocalModule(prepared);
    expect(draft.summary.length).toBeGreaterThan(0);
    for (const excerpt of [...draft.summary, ...draft.definitions.map((item) => item.excerpt)]) {
      expect(text.slice(excerpt.start, excerpt.end)).toBe(excerpt.text);
      expect(excerpt.end).toBeLessThanOrEqual(LOCAL_SOURCE_LIMIT);
    }
    const exported = localModuleToText(draft);
    expect(exported).toContain(LOCAL_ENGINE_LABEL);
    expect(exported).toContain(limited.coverage);
    expect(exported).toContain("DEFINISI DALAM SUMBER");
    expect(exported).not.toContain("JANGAN_DIPROSES");
    expect(prepareLocalQuestions(prepared).questions.every((question) => !question.prompt.includes("JANGAN_DIPROSES"))).toBe(true);
    const build = vi.spyOn(videoBuilder, "buildVideoLesson");
    prepareLocalVideo(prepared);
    expect(build).toHaveBeenCalledOnce();
    expect(build.mock.calls[0]![0].text.length).toBeLessThanOrEqual(LOCAL_SOURCE_LIMIT);
    expect(build.mock.calls[0]![0].text).not.toContain("JANGAN_DIPROSES");
  });

  it("generates a deterministic, schema-valid mixed draft with literal evidence and bounded counts", () => {
    const prepared = prepareLocalSource({ ...MATERIAL, text: SOURCE.replaceAll(" adalah ", "  adalah\t") });
    const result = prepareLocalQuestions(prepared);
    expect(result.counts).toEqual({ multipleChoice: 5, essay: 2 });
    expect(result.shortage).toEqual({ multipleChoice: 0, essay: 0 });
    expect(generatedQuestionsSchema.safeParse(result).success).toBe(true);
    expect(prepareLocalQuestions(prepared)).toEqual(result);
    for (const question of result.questions) {
      expect(prepared.source.text).toContain(question.sourceExcerpt);
      expect(question.excerpts.length).toBeGreaterThan(0);
      for (const excerpt of question.excerpts) expect(prepared.source.text.slice(excerpt.start, excerpt.end)).toBe(excerpt.text);
      if (question.kind === "pilihan_ganda") expect(question.correctOption).toBeLessThan(question.options.length);
    }
  });

  it("recovers separated and shortened evidence without falsely presenting joined text as an exact quote", () => {
    const prepared = prepareLocalSource(MATERIAL);
    const first = prepared.excerpts[0]!;
    const other = prepared.excerpts[4]!;
    vi.spyOn(selfAgent, "generateSelfQuestions").mockReturnValue([{
      kind: "uraian", prompt: "Bandingkan dua konsep berdasarkan kutipan sumber.", guidance: "Jelaskan kedua konsep dan dasar perbandingannya.",
      sourceExcerpt: `${first.sentence} ${other.sentence.slice(0, 70)}…`, meta: { pattern: "perbandingan", terms: [] },
    }]);
    const result = prepareLocalQuestions(prepared);
    expect(result.questions).toHaveLength(1);
    expect(result.questions[0]!.sourceExcerpt).toBe(first.text);
    expect(result.questions[0]!.excerpts.map((excerpt) => excerpt.text)).toEqual([first.text, other.text]);
    expect(result.shortage).toEqual({ multipleChoice: 5, essay: 1 });
  });

  it("rejects unsupported excerpts, invalid structures, duplicate choices, and out-of-range answer keys", () => {
    const prepared = prepareLocalSource(MATERIAL);
    const candidate: selfAgent.AgentQuestion = {
      kind: "pilihan_ganda", prompt: "Pilih konsep yang sesuai dengan kutipan berikut.", options: ["Konsep satu", "Konsep dua", "Konsep tiga"],
      correctOption: 0, explanation: "Periksa kutipan.", sourceExcerpt: prepared.excerpts[0]!.sentence,
      meta: { pattern: "definisi", terms: [] },
    };
    vi.spyOn(selfAgent, "generateSelfQuestions").mockReturnValue([
      { ...candidate, sourceExcerpt: "Klaim yang tidak pernah ada dalam sumber ini sama sekali." },
      { ...candidate, prompt: "x" },
      { ...candidate, options: ["Sama", "sama", "Berbeda"] },
      { ...candidate, correctOption: 4 },
    ]);
    expect(prepareLocalQuestions(prepared).questions).toEqual([]);
    expect(prepareLocalQuestions(prepared).shortage).toEqual({ multipleChoice: 5, essay: 2 });
  });

  it("reports sparse/noisy sources rather than inventing content, scores, or coach answers", () => {
    const prepared = prepareLocalSource({ ...MATERIAL, text: "Tabel 1\n42\nSingkat." });
    expect(prepareLocalModule(prepared).summary).toEqual([]);
    expect(prepareLocalQuestions(prepared).shortage).toEqual({ multipleChoice: 5, essay: 2 });
    expect(prepareLocalVideo(prepared).slides).toEqual([]);
    expect(prepareLocalCoach(prepared).questions).toEqual([]);
    const coach = prepareLocalCoach(prepareLocalSource(MATERIAL));
    expect(coach.questions).toHaveLength(6);
    for (const question of coach.questions) {
      expect(SOURCE).toContain(question.excerpt.text);
      expect(question.prompt).toContain("kutipan ini");
      expect(question).not.toHaveProperty("answer");
      expect(question).not.toHaveProperty("score");
    }
  });
});

describe("LocalAgentWorkbench interactions (real local engines, no provider mocks)", () => {
  it("provides anchors, labelled inputs, and four disabled explicit actions for an empty source", () => {
    const learn = vi.spyOn(selfAgent, "learnCourse");
    render(<LocalAgentWorkbench classId="class-a" material={undefined} />);
    expect(screen.getByText(LOCAL_ENGINE_LABEL)).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Alat dosen mandiri" })).toHaveAttribute("id", "mandiri");
    expect(screen.getByRole("heading", { name: "Draf latihan campuran" })).toHaveAttribute("id", "latihan");
    expect(screen.getByRole("heading", { name: "Pratinjau video materi" })).toHaveAttribute("id", "video");
    expect(screen.getByLabelText("Teks sumber")).toBeInTheDocument();
    for (const name of ACTIONS) expect(screen.getByRole("button", { name })).toBeDisabled();
    expect(screen.getByRole("group", {name:"Sumber kerja"})).toHaveAttribute("id", "sumber-agen");
    const hints = screen.getAllByRole("link", {name:"Isi atau pilih Sumber kerja"});
    expect(hints).toHaveLength(4);
    for (const hint of hints) expect(hint).toHaveAttribute("href", "#sumber-agen");
    expect(learn).not.toHaveBeenCalled();
  });

  it.each([0, 1, 2, 3])("runs action %i independently from selected material, with no eager or repeated generation", async (action) => {
    const user = userEvent.setup();
    const learn = vi.spyOn(selfAgent, "learnCourse");
    const generate = vi.spyOn(selfAgent, "generateSelfQuestions");
    const build = vi.spyOn(videoBuilder, "buildVideoLesson");
    render(<LocalAgentWorkbench classId="class-a" material={MATERIAL} />);
    expect(screen.getByLabelText("Teks materi terpilih")).toHaveAttribute("readonly");
    expect(learn).not.toHaveBeenCalled();
    expect(generate).not.toHaveBeenCalled();
    expect(build).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: ACTIONS[action]! }));
    expect(screen.getByRole("region", { name: RESULTS[action]! })).toBeInTheDocument();
    for (const [index, name] of RESULTS.entries()) if (index !== action) expect(screen.queryByRole("region", { name })).not.toBeInTheDocument();
    const count = learn.mock.calls.length;
    await user.click(screen.getByRole("button", { name: ACTIONS[action]! }));
    expect(learn).toHaveBeenCalledTimes(count);
    expect(generate).toHaveBeenCalledTimes(action === 1 ? 1 : 0);
    expect(build).toHaveBeenCalledTimes(action === 2 ? 1 : 0);
    if (action === 1) {
      expect(screen.getByText("Tersedia 5/5 pilihan ganda dan 2/2 uraian.")).toBeInTheDocument();
      const region = screen.getByRole("region", { name: RESULTS[action]! });
      for (const quote of region.querySelectorAll("blockquote")) expect(SOURCE).toContain(quote.textContent);
    }
    if (action === 2) {
      await user.click(screen.getByRole("button", { name: "Berikutnya →" }));
      expect(screen.getByRole("button", { name: "← Sebelumnya" })).toBeEnabled();
      await user.click(screen.getByText("Baca naskah tanpa suara"));
      expect(screen.getByText("Baca naskah tanpa suara").parentElement).toHaveAttribute("open");
    }
  });

  it("works from pasted text, shares analysis across actions, and clears all outputs on every edit or source switch", async () => {
    const user = userEvent.setup();
    const learn = vi.spyOn(selfAgent, "learnCourse");
    const generate = vi.spyOn(selfAgent, "generateSelfQuestions");
    render(<LocalAgentWorkbench classId="class-a" material={MATERIAL} />);
    await user.click(screen.getByRole("radio", { name: "Tempel teks sendiri" }));
    await user.type(screen.getByLabelText("Judul sumber (opsional)"), "Materi lokal");
    fireEvent.change(screen.getByLabelText("Teks sumber"), { target: { value: SOURCE } });
    expect(learn).not.toHaveBeenCalled();
    for (const name of [ACTIONS[0]!, ACTIONS[1]!, ACTIONS[3]!]) await user.click(screen.getByRole("button", { name }));
    expect(learn).toHaveBeenCalledOnce();
    expect(generate).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: ACTIONS[2]! }));
    for (const name of RESULTS) expect(screen.getByRole("region", { name })).toBeInTheDocument();
    const count = learn.mock.calls.length;
    await user.type(screen.getByLabelText("Teks sumber"), " Tambahan");
    for (const name of RESULTS) expect(screen.queryByRole("region", { name })).not.toBeInTheDocument();
    expect(learn).toHaveBeenCalledTimes(count);
    expect(generate).toHaveBeenCalledOnce();
    await user.click(screen.getByRole("button", { name: ACTIONS[0]! }));
    expect(learn).toHaveBeenCalledTimes(count + 1);
    await user.type(screen.getByLabelText("Judul sumber (opsional)"), " baru");
    expect(screen.queryByRole("region", { name: RESULTS[0]! })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: ACTIONS[0]! }));
    await user.click(screen.getByRole("radio", { name: /Materi terpilih:/ }));
    expect(screen.queryByRole("region", { name: RESULTS[0]! })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: "Tempel teks sendiri" }));
    expect(screen.queryByRole("region", { name: RESULTS[0]! })).not.toBeInTheDocument();
  });

  it.each(["class", "id", "title", "text", "removed"])("invalidates results on parent %s changes but not equivalent props", async (change) => {
    const user = userEvent.setup();
    const { rerender } = render(<LocalAgentWorkbench classId="class-a" material={MATERIAL} />);
    await user.click(screen.getByRole("button", { name: ACTIONS[0]! }));
    rerender(<LocalAgentWorkbench classId="class-a" material={{ ...MATERIAL }} />);
    expect(screen.getByRole("region", { name: RESULTS[0]! })).toBeInTheDocument();
    const material = change === "removed" ? undefined : { ...MATERIAL, ...(change !== "class" ? { [change]: `${MATERIAL[change as keyof typeof MATERIAL]} changed` } : {}) };
    rerender(<LocalAgentWorkbench classId={change === "class" ? "class-b" : "class-a"} material={material} />);
    expect(screen.queryByRole("region", { name: RESULTS[0]! })).not.toBeInTheDocument();
  });

  it("shows shortage and useful empty-state messages instead of silently filling missing content", async () => {
    const user = userEvent.setup();
    render(<LocalAgentWorkbench classId="class-a" />);
    fireEvent.change(screen.getByLabelText("Teks sumber"), { target: { value: "Teks singkat." } });
    for (const name of ACTIONS) await user.click(screen.getByRole("button", { name }));
    expect(screen.getByText(/Kekurangan: 5 pilihan ganda dan 2 uraian/)).toBeInTheDocument();
    expect(screen.getByText(/Belum ada kalimat yang layak dikutip/)).toBeInTheDocument();
    expect(screen.getByText(/Belum cukup kalimat untuk video/)).toBeInTheDocument();
    expect(screen.getByText(/Belum ada kutipan yang dapat dipakai/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Unduh draf TXT" })).not.toBeInTheDocument();
  });

  it("keeps oversized pasted text intact, displays the cutoff, and excludes the tail from output", async () => {
    const user = userEvent.setup();
    const text = SOURCE + "\n" + " ".repeat(LOCAL_SOURCE_LIMIT) + "RAHASIA_DI_LUAR_BATAS";
    render(<LocalAgentWorkbench classId="class-a" />);
    fireEvent.change(screen.getByLabelText("Teks sumber"), { target: { value: text } });
    expect(screen.getByLabelText("Teks sumber")).toHaveValue(text);
    expect(screen.getByText(/Sumber dipotong: hanya 20.000 karakter pertama/)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: ACTIONS[0]! }));
    expect(screen.getByRole("region", { name: RESULTS[0]! })).not.toHaveTextContent("RAHASIA_DI_LUAR_BATAS");
  });

  it("downloads an actual TXT blob locally and releases its object URL", () => {
    vi.useFakeTimers();
    const create = vi.fn<(blob: Blob) => string>(() => "blob:local-module");
    const revoke = vi.fn();
    vi.stubGlobal("URL", class extends URL { static createObjectURL = create; static revokeObjectURL = revoke; });
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    render(<LocalAgentWorkbench classId="class-a" material={MATERIAL} />);
    fireEvent.click(screen.getByRole("button", { name: ACTIONS[0]! }));
    fireEvent.click(screen.getByRole("button", { name: "Unduh draf TXT" }));
    expect(create).toHaveBeenCalledOnce();
    const blob = create.mock.calls[0]?.[0];
    expect(blob).toBeInstanceOf(Blob);
    expect(blob?.type).toBe("text/plain;charset=utf-8");
    expect(blob?.size).toBeGreaterThan(100);
    expect(click.mock.instances[0]).toHaveAttribute("download", "draf-modul-mandiri.txt");
    expect(click.mock.instances[0]).toHaveAttribute("href", "blob:local-module");
    expect(document.querySelector("a[download]")).toBeNull();
    vi.runOnlyPendingTimers();
    expect(revoke).toHaveBeenCalledWith("blob:local-module");
  });

  it("contains a local failure to its action and can retry without losing other outputs", async () => {
    const user = userEvent.setup();
    render(<LocalAgentWorkbench classId="class-a" material={MATERIAL} />);
    await user.click(screen.getByRole("button", { name: ACTIONS[0]! }));
    vi.spyOn(selfAgent, "generateSelfQuestions").mockImplementationOnce(() => { throw new Error("synthetic error"); });
    await user.click(screen.getByRole("button", { name: ACTIONS[1]! }));
    expect(screen.getByRole("alert")).toHaveTextContent("Pratinjau lokal gagal");
    expect(within(screen.getByRole("region", { name: RESULTS[0]! })).getByRole("button", { name: "Unduh draf TXT" })).toBeEnabled();
    await user.click(screen.getByRole("button", { name: ACTIONS[1]! }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: RESULTS[1]! })).toBeInTheDocument();
  });
});