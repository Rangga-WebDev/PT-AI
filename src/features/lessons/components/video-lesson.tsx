/** @format */

"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import type { LessonSlide } from "@/lib/lessons/video-lesson";

const TRANSITIONS = ["lesson-in-slide", "lesson-in-fade", "lesson-in-zoom", "lesson-in-rise"] as const;
const SLIDE_GAP_MS = 700;

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const id = voices.filter((v) => /^id(?:[-_]|$)/i.test(v.lang));
  return (
    id.find((v) => /ardi|male|pria|laki/i.test(v.name)) ??
    id.find((v) => /google/i.test(v.name)) ??
    id[0] ??
    null
  );
}

type SpeechSupport = "checking" | "unsupported" | "no-voice" | "ready";

function getSpeechSupport(): SpeechSupport {
  if (
    typeof window === "undefined" ||
    typeof window.SpeechSynthesisUtterance !== "function" ||
    typeof window.speechSynthesis?.speak !== "function" ||
    typeof window.speechSynthesis?.cancel !== "function"
  ) return "unsupported";
  try {
    return pickVoice() ? "ready" : "no-voice";
  } catch {
    return "unsupported";
  }
}

function subscribeToVoices(onChange: () => void) {
  const synthesis = window.speechSynthesis;
  synthesis?.addEventListener?.("voiceschanged", onChange);
  return () => synthesis?.removeEventListener?.("voiceschanged", onChange);
}

const getServerSpeechSupport = (): SpeechSupport => "checking";

/** ~150 kata/menit, dibatasi agar layanan suara yang macet tidak menahan slide. */
function readingDuration(narration: string) {
  const words = narration.trim().split(/\s+/).filter(Boolean).length;
  return Math.min(120_000, Math.max(4_000, words * 400));
}

/** Karakter Gustaf: pria berkacamata; mulut bergerak saat narasi berjalan. */
function Gustaf({ talking }: { talking: boolean }) {
  return (
    <svg viewBox="0 0 120 160" className="h-full w-full" aria-hidden="true">
      <rect x="22" y="100" width="76" height="60" rx="18" className="fill-primary/80" />
      <path d="M50 100 L60 118 L70 100" className="fill-background" />
      <circle cx="60" cy="62" r="34" fill="#e8b98f" />
      <path d="M26 56 C28 26 92 22 94 56 C90 40 70 34 60 36 C48 34 32 40 26 56 Z" fill="#2b2118" />
      <g className="fill-none stroke-foreground" strokeWidth="2.5">
        <circle cx="47" cy="62" r="8" />
        <circle cx="73" cy="62" r="8" />
        <path d="M55 62 H65" />
      </g>
      <circle cx="47" cy="62" r="2.5" className="fill-foreground lesson-blink" />
      <circle cx="73" cy="62" r="2.5" className="fill-foreground lesson-blink" />
      <ellipse cx="60" cy="82" rx="8" ry={talking ? 5 : 1.5} fill="#7a3b2e" className={talking ? "lesson-talk" : undefined} />
    </svg>
  );
}

export function VideoLesson({ slides, minutes }: { slides: LessonSlide[]; minutes: number }) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [speaking, setSpeaking] = useState(false);
  const support = useSyncExternalStore(subscribeToVoices, getSpeechSupport, getServerSpeechSupport);
  const [silent, setSilent] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const silentRef = useRef(false);
  const playingRef = useRef(false);
  const generation = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const utterance = useRef<SpeechSynthesisUtterance | null>(null);
  const speakRef = useRef<(i: number) => void>(() => {});

  const cancelSpeech = useCallback(() => {
    const current = utterance.current;
    utterance.current = null;
    if (!current) return;
    // Detach before cancel(): some engines dispatch cancellation synchronously.
    current.onstart = null;
    current.onend = null;
    current.onerror = null;
    try {
      window.speechSynthesis?.cancel();
    } catch {
      // Playback invalidation and the reading timer must still work.
    }
  }, []);

  const clearPlayback = useCallback(() => {
    generation.current += 1;
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
    cancelSpeech();
  }, [cancelSpeech]);

  const stop = useCallback(() => {
    playingRef.current = false;
    clearPlayback();
    setPlaying(false);
    setSpeaking(false);
  }, [clearPlayback]);

  const speak = useCallback(
    (i: number) => {
      clearPlayback();
      const slide = slides[i];
      if (!slide || !playingRef.current) {
        stop();
        return;
      }
      setIndex(i);
      setSpeaking(false);
      const token = generation.current;
      const isCurrent = () => playingRef.current && generation.current === token;
      const advance = () => {
        if (!isCurrent()) return;
        // Also invalidates duplicate end/error events and already queued timers.
        clearPlayback();
        setSpeaking(false);
        if (i + 1 < slides.length) {
          const nextToken = generation.current;
          timer.current = setTimeout(() => {
            if (playingRef.current && generation.current === nextToken) speakRef.current(i + 1);
          }, SLIDE_GAP_MS);
        } else stop();
      };
      const fallBack = (message: string) => {
        if (!isCurrent()) return;
        silentRef.current = true;
        setSilent(true);
        setFailure(message);
        setSpeaking(false);
        cancelSpeech();
        // Keep the existing reading deadline; an error must not skip the slide.
      };

      // One bounded deadline covers silent reading, missing start, and missing end.
      timer.current = setTimeout(() => {
        if (!isCurrent()) return;
        if (utterance.current) fallBack("Narasi tidak merespons; pemutaran dilanjutkan tanpa suara.");
        advance();
      }, readingDuration(slide.narration));
      if (silentRef.current) return;

      try {
        const availability = getSpeechSupport();
        if (availability !== "ready") {
          fallBack(availability === "no-voice"
            ? "Suara bahasa Indonesia belum tersedia di peramban."
            : "Peramban tidak mendukung narasi suara.");
          return;
        }
        const voice = pickVoice();
        if (!voice) {
          fallBack("Suara bahasa Indonesia belum tersedia di peramban.");
          return;
        }
        const u = new SpeechSynthesisUtterance(slide.narration);
        u.lang = "id-ID";
        u.voice = voice;
        u.rate = 1;
        u.pitch = 0.9;
        utterance.current = u;
        const isCurrentSpeech = () => isCurrent() && utterance.current === u;
        u.onstart = () => { if (isCurrentSpeech()) setSpeaking(true); };
        u.onend = () => { if (isCurrentSpeech()) advance(); };
        u.onerror = () => { if (isCurrentSpeech()) fallBack("Narasi gagal; pemutaran dilanjutkan tanpa suara."); };
        window.speechSynthesis.speak(u);
      } catch {
        fallBack("Narasi gagal; pemutaran dilanjutkan tanpa suara.");
      }
    },
    [slides, stop, clearPlayback, cancelSpeech],
  );

  useEffect(() => {
    speakRef.current = speak;
  }, [speak]);

  // Replacing the lesson or unmounting invalidates all speech and timer callbacks.
  useEffect(() => stop, [slides, stop]);

  const currentIndex = Math.max(0, Math.min(slides.length - 1, index));
  const slide = slides[currentIndex];

  const play = () => {
    if (!slide) return;
    playingRef.current = true;
    setPlaying(true);
    speak(currentIndex);
  };
  const go = (i: number) => {
    if (!slides.length) return;
    const next = Math.max(0, Math.min(slides.length - 1, i));
    if (playingRef.current) {
      speak(next);
    } else setIndex(next);
  };

  const withoutAudio = silent || support !== "ready";
  const status = failure ?? (
    support === "checking" ? "Memeriksa dukungan narasi suara." :
    support === "unsupported" ? "Peramban tidak mendukung narasi suara." :
    support === "no-voice" ? "Suara bahasa Indonesia belum tersedia di peramban." :
    silent ? "Slide berjalan sesuai waktu baca saat diputar." :
    speaking ? "Narasi sintetis sedang diputar." :
    playing ? "Menunggu narasi sintetis peramban." : "Narasi sintetis peramban tersedia."
  );

  return (
    <section aria-label="Video materi" className="flex flex-col gap-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-card">
        {slide ? <>
        <div key={currentIndex} className={`${TRANSITIONS[currentIndex % TRANSITIONS.length]} absolute inset-0 flex flex-col justify-center gap-4 p-6 pr-[28%] md:p-10 md:pr-[26%]`}>
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            {slide.kind} · {currentIndex + 1}/{slides.length}
          </p>
          <h3 className={`font-heading font-semibold ${slide.kind === "pembuka" ? "text-h2" : "text-h3"}`}>{slide.heading}</h3>
          <ul className="flex flex-col gap-2 text-sm md:text-base">
            {slide.body.map((line, i) => (
              <li key={i} className="lesson-line border-l-2 border-primary pl-3" style={{ animationDelay: `${200 + i * 250}ms` }}>
                {line}
              </li>
            ))}
          </ul>
        </div>
        <div className="absolute right-2 bottom-0 h-[70%] w-[24%]">
          <Gustaf talking={speaking} />
        </div>
        <p className="absolute right-3 bottom-2 rounded bg-background/80 px-2 py-0.5 text-xs">Gustaf</p>
        <div className="absolute inset-x-0 bottom-0 h-1 bg-border">
          <div className="h-full bg-primary transition-all duration-500 motion-reduce:transition-none" style={{ width: `${((currentIndex + 1) / slides.length) * 100}%` }} />
        </div>
        </> : <p className="absolute inset-0 flex items-center justify-center p-6 text-sm text-muted-foreground">Belum ada slide untuk diputar.</p>}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => go(currentIndex - 1)} disabled={!slide || currentIndex === 0}>
          ← Sebelumnya
        </Button>
        {playing && slide ? (
          <Button type="button" size="sm" onClick={stop}>
            Jeda
          </Button>
        ) : (
          <Button type="button" size="sm" onClick={play} disabled={!slide}>
            {currentIndex === 0 ? "Putar video" : "Lanjutkan"}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={() => go(currentIndex + 1)} disabled={!slide || currentIndex === slides.length - 1}>
          Berikutnya →
        </Button>
        <span className="text-xs text-muted-foreground">
          ±{minutes} menit{slide && withoutAudio ? " · Tanpa suara" : ""}
        </span>
      </div>
      {slide && <>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
          <label className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={withoutAudio}
              disabled={support !== "ready"}
              onChange={(event) => {
                stop();
                silentRef.current = event.target.checked;
                setSilent(event.target.checked);
                setFailure(null);
              }}
            />
            Tanpa suara
          </label>
          <span>Narasi memakai suara sintetis peramban, bukan rekaman suara Gustaf.</span>
        </div>
        <p role="status" className="text-xs text-muted-foreground">{status}</p>
        <div className="border-t border-border pt-3">
          <p className="mb-1 text-xs font-semibold text-muted-foreground">Transkrip slide</p>
          <p className="text-sm leading-relaxed">{slide.narration}</p>
        </div>
      </>}
    </section>
  );
}
