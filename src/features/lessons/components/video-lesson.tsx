/** @format */

"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import type { LessonSlide } from "@/lib/lessons/video-lesson";

const TRANSITIONS = ["lesson-in-slide", "lesson-in-fade", "lesson-in-zoom", "lesson-in-rise"] as const;

function pickVoice(): SpeechSynthesisVoice | null {
  const voices = window.speechSynthesis?.getVoices() ?? [];
  const id = voices.filter((v) => v.lang.toLowerCase().startsWith("id"));
  return (
    id.find((v) => /ardi|male|pria|laki/i.test(v.name)) ??
    id.find((v) => /google/i.test(v.name)) ??
    id[0] ??
    null
  );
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
  const [supported] = useState(() => typeof window === "undefined" || "speechSynthesis" in window);
  const playingRef = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const speakRef = useRef<(i: number) => void>(() => {});

  const stop = useCallback(() => {
    playingRef.current = false;
    setPlaying(false);
    setSpeaking(false);
    if (timer.current) clearTimeout(timer.current);
    window.speechSynthesis?.cancel();
  }, []);

  const speak = useCallback(
    (i: number) => {
      const slide = slides[i];
      if (!slide || !playingRef.current) return;
      setIndex(i);
      const advance = () => {
        setSpeaking(false);
        if (!playingRef.current) return;
        if (i + 1 < slides.length) timer.current = setTimeout(() => speakRef.current(i + 1), 700);
        else stop();
      };
      if (!window.speechSynthesis) {
        // Tanpa suara: tampilkan slide selama waktu baca.
        setSpeaking(true);
        timer.current = setTimeout(advance, Math.max(4000, slide.narration.split(/\s+/).length * 400));
        return;
      }
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(slide.narration);
      u.lang = "id-ID";
      const voice = pickVoice();
      if (voice) u.voice = voice;
      u.rate = 1;
      u.pitch = 0.9;
      u.onstart = () => setSpeaking(true);
      u.onend = advance;
      u.onerror = advance;
      window.speechSynthesis.speak(u);
    },
    [slides, stop],
  );

  useEffect(() => {
    speakRef.current = speak;
  }, [speak]);

  useEffect(() => {
    window.speechSynthesis?.getVoices();
    return () => {
      if (timer.current) clearTimeout(timer.current);
      window.speechSynthesis?.cancel();
    };
  }, []);

  const play = () => {
    playingRef.current = true;
    setPlaying(true);
    speak(index);
  };
  const go = (i: number) => {
    const next = Math.max(0, Math.min(slides.length - 1, i));
    if (playingRef.current) {
      window.speechSynthesis?.cancel();
      if (timer.current) clearTimeout(timer.current);
      speak(next);
    } else setIndex(next);
  };

  const slide = slides[index]!;

  return (
    <section aria-label="Video materi" className="flex flex-col gap-3">
      <div className="relative aspect-video w-full overflow-hidden rounded-xl border border-border bg-card">
        <div key={index} className={`${TRANSITIONS[index % TRANSITIONS.length]} absolute inset-0 flex flex-col justify-center gap-4 p-6 pr-[28%] md:p-10 md:pr-[26%]`}>
          <p className="font-mono text-xs uppercase tracking-wider text-muted-foreground">
            {slide.kind} · {index + 1}/{slides.length}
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
          <div className="h-full bg-primary transition-all duration-500" style={{ width: `${((index + 1) / slides.length) * 100}%` }} />
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={() => go(index - 1)} disabled={index === 0}>
          ← Sebelumnya
        </Button>
        {playing ? (
          <Button type="button" size="sm" onClick={stop}>
            Jeda
          </Button>
        ) : (
          <Button type="button" size="sm" onClick={play}>
            {index === 0 ? "Putar video" : "Lanjutkan"}
          </Button>
        )}
        <Button type="button" size="sm" variant="outline" onClick={() => go(index + 1)} disabled={index === slides.length - 1}>
          Berikutnya →
        </Button>
        <span className="text-xs text-muted-foreground">
          ±{minutes} menit · {supported ? "narasi suara Gustaf" : "peramban tidak mendukung suara; slide berjalan otomatis"}
        </span>
      </div>
    </section>
  );
}
