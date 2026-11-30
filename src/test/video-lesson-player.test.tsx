/** @format */

import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import { hydrateRoot } from "react-dom/client";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { VideoLesson } from "@/features/lessons/components/video-lesson";
import type { LessonSlide } from "@/lib/lessons/video-lesson";

const SLIDES: LessonSlide[] = [
  { kind: "pembuka", heading: "Pembuka", body: ["Poin pertama"], narration: "Mari membaca materi pertama bersama." },
  { kind: "konsep", heading: "Konsep", body: ["Poin kedua"], narration: "Berikutnya kita membahas konsep kedua." },
  { kind: "ringkasan", heading: "Ringkasan", body: ["Poin terakhir"], narration: "Inilah rangkuman materi yang dipelajari." },
];
const ID_VOICE: SpeechSynthesisVoice = {
  name: "Indonesian test voice", lang: "id-ID", voiceURI: "test:id", localService: true, default: false,
};

class MockUtterance {
  constructor(public text: string) {}
  lang = "";
  voice: SpeechSynthesisVoice | null = null;
  rate = 1;
  pitch = 1;
  onstart: SpeechSynthesisUtterance["onstart"] = null;
  onend: SpeechSynthesisUtterance["onend"] = null;
  onerror: SpeechSynthesisUtterance["onerror"] = null;
}

function mockSpeech() {
  return Object.assign(new EventTarget(), {
    getVoices: vi.fn<() => SpeechSynthesisVoice[]>(() => [ID_VOICE]),
    speak: vi.fn<(utterance: SpeechSynthesisUtterance) => void>(),
    cancel: vi.fn<() => void>(),
  });
}

let synthesis: ReturnType<typeof mockSpeech>;
const fetchGuard = vi.fn(() => { throw new Error("The video player must not fetch external audio"); });

beforeEach(() => {
  vi.useFakeTimers();
  synthesis = mockSpeech();
  vi.stubGlobal("speechSynthesis", synthesis);
  vi.stubGlobal("SpeechSynthesisUtterance", MockUtterance);
  fetchGuard.mockClear();
  vi.stubGlobal("fetch", fetchGuard);
});

afterEach(() => {
  cleanup();
  expect(fetchGuard).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

function click(name: string) {
  fireEvent.click(screen.getByRole("button", { name }));
}

function tick(ms: number) {
  act(() => { vi.advanceTimersByTime(ms); });
}

function expectSlide(index: number) {
  expect(screen.getByRole("heading", { name: SLIDES[index]!.heading })).toBeInTheDocument();
  expect(screen.getByText(SLIDES[index]!.narration)).toBeVisible();
}

function spoken(index = 0) {
  const utterance = synthesis.speak.mock.calls[index]?.[0];
  expect(utterance).toBeDefined();
  return utterance!;
}

// Capture handlers before cancellation to simulate events already queued by a browser.
function callbacks(utterance: SpeechSynthesisUtterance) {
  const { onstart, onend, onerror } = utterance;
  return {
    start: () => onstart?.call(utterance, new Event("start") as SpeechSynthesisEvent),
    end: () => onend?.call(utterance, new Event("end") as SpeechSynthesisEvent),
    error: () => onerror?.call(utterance, new Event("error") as SpeechSynthesisErrorEvent),
  };
}

describe("VideoLesson playback reliability", () => {
  it("preserves control order, speaks only after start, and advances once for duplicate end events", () => {
    const { container } = render(<VideoLesson slides={SLIDES} minutes={1} />);
    expect(screen.getAllByRole("button").map((button) => button.textContent)).toEqual([
      "← Sebelumnya", "Putar video", "Berikutnya →",
    ]);
    expect(screen.getByText(/bukan rekaman suara Gustaf/)).toBeVisible();
    click("Putar video");
    expect(container.querySelector(".lesson-talk")).toBeNull();
    expect(spoken()).toMatchObject({ text: SLIDES[0]!.narration, lang: "id-ID", voice: ID_VOICE });
    const first = callbacks(spoken());
    act(first.start);
    expect(container.querySelector(".lesson-talk")).not.toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("Narasi sintetis sedang diputar");
    act(first.end);
    tick(350);
    act(first.end);
    tick(350);
    expectSlide(1);
    expect(synthesis.speak).toHaveBeenCalledTimes(2);
    expect(container.querySelector(".lesson-talk")).toBeNull();
    act(callbacks(spoken(1)).end);
    tick(700);
    expectSlide(2);
    act(callbacks(spoken(2)).end);
    expect(screen.getByRole("button", { name: "Lanjutkan" })).toBeEnabled();
    expect(vi.getTimerCount()).toBe(0);
  });

  it("ignores synchronous cancellation events and stale callbacks even after restarting the same slide", () => {
    const { container } = render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    const oldUtterance = spoken();
    const old = callbacks(oldUtterance);
    synthesis.cancel.mockImplementationOnce(() => {
      old.start();
      old.error();
      old.end();
    });
    click("Jeda");
    expect(oldUtterance).toMatchObject({ onstart: null, onend: null, onerror: null });
    expect(vi.getTimerCount()).toBe(0);
    act(old.start);
    expect(container.querySelector(".lesson-talk")).toBeNull();
    click("Putar video");
    act(callbacks(spoken(1)).start);
    act(() => { old.end(); old.error(); old.start(); });
    tick(700);
    expectSlide(0);
    expect(synthesis.speak).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).not.toBeChecked();
    expect(container.querySelector(".lesson-talk")).not.toBeNull();
  });

  it("invalidates speech on both next and previous navigation", () => {
    render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    const first = callbacks(spoken());
    click("Berikutnya →");
    const second = callbacks(spoken(1));
    act(() => { first.end(); first.error(); });
    tick(700);
    expectSlide(1);
    expect(synthesis.speak).toHaveBeenCalledTimes(2);
    click("← Sebelumnya");
    act(() => { second.end(); second.error(); first.end(); });
    tick(700);
    expectSlide(0);
    expect(synthesis.speak).toHaveBeenCalledTimes(3);
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).not.toBeChecked();
  });

  it("cancels a pending inter-slide transition when paused", () => {
    render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    const first = callbacks(spoken());
    act(first.end);
    tick(300);
    click("Jeda");
    click("Putar video");
    act(first.end);
    tick(700);
    expectSlide(0);
    expect(synthesis.speak).toHaveBeenCalledTimes(2);
  });

  it("provides explicit silent playback without audio status or talking animation", () => {
    const { container } = render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    const old = callbacks(spoken());
    act(old.start);
    fireEvent.click(screen.getByRole("checkbox", { name: "Tanpa suara" }));
    expect(screen.getByRole("button", { name: "Putar video" })).toBeEnabled();
    expect(synthesis.cancel).toHaveBeenCalledOnce();
    click("Putar video");
    act(() => { old.start(); old.end(); old.error(); });
    tick(4_699);
    expectSlide(0);
    expect(container.querySelector(".lesson-talk")).toBeNull();
    expect(screen.getByRole("status")).toHaveTextContent("waktu baca");
    tick(1);
    expectSlide(1);
    expect(synthesis.speak).toHaveBeenCalledOnce();
    act(() => { vi.runAllTimers(); });
    expectSlide(2);
    expect(screen.getByRole("button", { name: "Lanjutkan" })).toBeEnabled();
  });

  it.each(["synthesis", "constructor", "voice lookup"])("falls back when %s is unavailable", (missing) => {
    if (missing === "synthesis") vi.stubGlobal("speechSynthesis", undefined);
    if (missing === "constructor") vi.stubGlobal("SpeechSynthesisUtterance", undefined);
    if (missing === "voice lookup") synthesis.getVoices.mockImplementation(() => { throw new Error("Unavailable"); });
    const { container } = render(<VideoLesson slides={SLIDES} minutes={1} />);
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Peramban tidak mendukung narasi suara");
    click("Putar video");
    tick(700);
    expectSlide(0);
    expect(container.querySelector(".lesson-talk")).toBeNull();
    tick(4_000);
    expectSlide(1);
    expect(synthesis.speak).not.toHaveBeenCalled();
  });

  it.each([
    { label: "no voices", voices: [] },
    { label: "English only", voices: [{ ...ID_VOICE, lang: "en-US" }] },
  ])("does not substitute an arbitrary voice when Indonesian voices are absent: $label", ({ voices }) => {
    synthesis.getVoices.mockReturnValue(voices);
    render(<VideoLesson slides={SLIDES} minutes={1} />);
    expect(screen.getByRole("status")).toHaveTextContent("Suara bahasa Indonesia belum tersedia");
    expect(screen.getByText(SLIDES[0]!.narration)).toBeVisible();
    click("Putar video");
    tick(4_700);
    expectSlide(1);
    expect(synthesis.speak).not.toHaveBeenCalled();
  });

  it("discovers asynchronously loaded voices without starting audio automatically", () => {
    synthesis.getVoices.mockReturnValue([]);
    render(<VideoLesson slides={SLIDES} minutes={1} />);
    synthesis.getVoices.mockReturnValue([ID_VOICE]);
    act(() => { synthesis.dispatchEvent(new Event("voiceschanged")); });
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).not.toBeChecked();
    expect(synthesis.speak).not.toHaveBeenCalled();
    click("Putar video");
    expect(spoken().voice).toBe(ID_VOICE);
  });

  it("retains the reading deadline after a speech error and ignores subsequent speech callbacks", () => {
    const { container } = render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    const first = callbacks(spoken());
    act(first.start);
    tick(1_000);
    act(first.error);
    act(() => { first.start(); first.end(); first.error(); });
    expect(screen.getByRole("status")).toHaveTextContent("Narasi gagal");
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).toBeChecked();
    expect(container.querySelector(".lesson-talk")).toBeNull();
    tick(3_699);
    expectSlide(0);
    tick(1);
    expectSlide(1);
    expect(synthesis.speak).toHaveBeenCalledOnce();
    expect(screen.getByRole("status")).toHaveTextContent("Narasi gagal");
  });

  it.each(["speak", "constructor"])("contains synchronous %s failures without skipping or getting stuck", (source) => {
    if (source === "speak") synthesis.speak.mockImplementation(() => { throw new Error("Failed"); });
    else vi.stubGlobal("SpeechSynthesisUtterance", class { constructor() { throw new Error("Failed"); } });
    render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    expect(screen.getByRole("status")).toHaveTextContent("Narasi gagal");
    tick(700);
    expectSlide(0);
    tick(4_000);
    expectSlide(1);
  });

  it.each([false, true])("uses the watchdog when speech stalls (start received: %s)", (started) => {
    const { container } = render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    const first = callbacks(spoken());
    if (started) act(first.start);
    tick(3_999);
    expectSlide(0);
    expect(screen.getByRole("status")).not.toHaveTextContent("tidak merespons");
    tick(1);
    expect(screen.getByRole("status")).toHaveTextContent("Narasi tidak merespons");
    expect(container.querySelector(".lesson-talk")).toBeNull();
    expect(synthesis.cancel).toHaveBeenCalledOnce();
    act(() => { first.start(); first.error(); first.end(); });
    tick(700);
    expectSlide(1);
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).toBeChecked();
    expect(synthesis.speak).toHaveBeenCalledOnce();
  });

  it.each([[0, 4_000], [20, 8_000], [1_000, 120_000]])("bounds the reading watchdog for %i words to %i ms", (words, duration) => {
    const slides = [{ ...SLIDES[0]!, narration: "kata ".repeat(words) }, ...SLIDES.slice(1)];
    render(<VideoLesson slides={slides} minutes={1} />);
    click("Putar video");
    tick(duration - 1);
    expect(screen.getByRole("status")).not.toHaveTextContent("tidak merespons");
    tick(1);
    expect(screen.getByRole("status")).toHaveTextContent("tidak merespons");
    tick(700);
    expectSlide(1);
  });

  it("allows an explicit retry after speech failure", () => {
    render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    act(callbacks(spoken()).error);
    fireEvent.click(screen.getByRole("checkbox", { name: "Tanpa suara" }));
    expect(screen.getByRole("status")).not.toHaveTextContent("Narasi gagal");
    expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).not.toBeChecked();
    click("Putar video");
    expect(synthesis.speak).toHaveBeenCalledTimes(2);
  });

  it("renders empty slides safely and can load a lesson later", () => {
    const { container, rerender } = render(<VideoLesson slides={[]} minutes={0} />);
    expect(screen.getByText("Belum ada slide untuk diputar.")).toBeVisible();
    for (const button of screen.getAllByRole("button")) expect(button).toBeDisabled();
    expect(container.innerHTML).not.toMatch(/NaN|Infinity/);
    click("Putar video");
    expect(synthesis.speak).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
    rerender(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    expectSlide(0);
    expect(synthesis.speak).toHaveBeenCalledOnce();
  });

  it("stops replaced lessons and clamps an out-of-range slide index", () => {
    const { rerender } = render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Berikutnya →");
    click("Berikutnya →");
    click("Lanjutkan");
    const old = callbacks(spoken());
    rerender(<VideoLesson slides={[]} minutes={0} />);
    act(() => { old.start(); old.end(); old.error(); });
    expect(vi.getTimerCount()).toBe(0);
    expect(synthesis.cancel).toHaveBeenCalledOnce();
    rerender(<VideoLesson slides={SLIDES.slice(0, 1)} minutes={1} />);
    expectSlide(0);
    expect(screen.getByRole("button", { name: "Putar video" })).toBeEnabled();
  });

  it.each(["speech", "silent", "transition"])("cleans up %s playback, queued callbacks, and voice listeners on unmount", (mode) => {
    const removeListener = vi.spyOn(synthesis, "removeEventListener");
    const { unmount } = render(<StrictMode><VideoLesson slides={SLIDES} minutes={1} /></StrictMode>);
    if (mode === "silent") fireEvent.click(screen.getByRole("checkbox", { name: "Tanpa suara" }));
    click("Putar video");
    const old = mode === "silent" ? null : callbacks(spoken());
    if (mode === "transition") act(old!.end);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(removeListener).toHaveBeenCalledWith("voiceschanged", expect.any(Function));
    const calls = synthesis.speak.mock.calls.length;
    act(() => { old?.start(); old?.end(); old?.error(); vi.runAllTimers(); });
    expect(vi.getTimerCount()).toBe(0);
    expect(synthesis.speak).toHaveBeenCalledTimes(calls);
    if (mode !== "silent") {
      expect(synthesis.cancel).toHaveBeenCalledOnce();
      expect(spoken()).toMatchObject({ onstart: null, onend: null, onerror: null });
    }
  });

  it("still invalidates playback when the browser throws during cancel", () => {
    render(<VideoLesson slides={SLIDES} minutes={1} />);
    click("Putar video");
    const old = callbacks(spoken());
    synthesis.cancel.mockImplementation(() => { throw new Error("Cancellation failed"); });
    click("Jeda");
    act(() => { old.start(); old.end(); old.error(); vi.runAllTimers(); });
    expect(vi.getTimerCount()).toBe(0);
    expectSlide(0);
    expect(screen.getByRole("button", { name: "Putar video" })).toBeEnabled();
  });

  it("hydrates deterministic server markup in a browser without speech support", async () => {
    const element = <VideoLesson slides={SLIDES} minutes={1} />;
    const html = renderToString(element);
    expect(html).toContain("Memeriksa dukungan narasi suara.");
    Reflect.deleteProperty(window, "speechSynthesis");
    vi.stubGlobal("SpeechSynthesisUtterance", undefined);
    expect(renderToString(element)).toBe(html);
    const container = document.createElement("div");
    container.innerHTML = html;
    document.body.append(container);
    const onRecoverableError = vi.fn();
    let root: ReturnType<typeof hydrateRoot> | undefined;
    try {
      await act(async () => { root = hydrateRoot(container, element, { onRecoverableError }); });
      expect(onRecoverableError).not.toHaveBeenCalled();
      expect(screen.getByRole("status")).toHaveTextContent("Peramban tidak mendukung narasi suara");
      expect(screen.getByRole("checkbox", { name: "Tanpa suara" })).toBeChecked();
    } finally {
      act(() => { root?.unmount(); });
      container.remove();
    }
  });
});