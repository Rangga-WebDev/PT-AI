/** @format */

"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";

import { saveTestAction, startTestAction } from "@/actions/research/sessions";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  CT_TEST_FORMS,
  CT_TEST_INSTRUCTIONS,
  CT_TEST_TITLE,
  type CtTestForm,
} from "@/content/instruments/critical-thinking-test";
import {
  PURPOSE_LABEL,
  type SessionPurpose,
  type TestStartView,
} from "@/lib/research/instrument-types";

const AUTOSAVE_MS = 15_000;

function formatRemaining(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function formatClock(iso: string | null): string {
  if (!iso) return "";
  return new Date(iso).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

interface OnlineTestProps {
  sessionId: string;
  backHref: string;
  form: CtTestForm;
  purpose: SessionPurpose;
  durationMinutes: number;
  started: boolean;
  sessionOpen: boolean;
}

/**
 * Batas waktu dihitung di server; jam peramban hanya untuk tampilan dan
 * dikoreksi dengan selisih terhadap `serverNow` agar jam perangkat yang
 * salah tidak memperpanjang atau memotong waktu.
 */
export function OnlineTest({
  sessionId,
  backHref,
  form,
  purpose,
  durationMinutes,
  started,
  sessionOpen,
}: OnlineTestProps) {
  const [view, setView] = useState<TestStartView | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [remaining, setRemaining] = useState<number | null>(null);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [submittedAt, setSubmittedAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<"idle" | "saving" | "failed">(
    "idle",
  );
  const [isStarting, startTransition] = useTransition();

  const answersRef = useRef(answers);
  const dirtyRef = useRef(false);
  const savingRef = useRef<Promise<void> | null>(null);
  const offsetRef = useRef(0);
  const lockedRef = useRef(false);
  const finishingRef = useRef(false);

  const content = CT_TEST_FORMS[form];

  const begin = useCallback(() => {
    startTransition(async () => {
      const result = await startTestAction(sessionId);
      if (result.error || !result.data) {
        setError(result.error ?? "Tes tidak dapat dimulai.");
        return;
      }
      const data = result.data;
      offsetRef.current = new Date(data.serverNow).getTime() - Date.now();
      answersRef.current = data.answers ?? {};
      setAnswers(data.answers ?? {});
      setSubmittedAt(data.submittedAt);
      lockedRef.current = Boolean(data.submittedAt);
      setView(data);
    });
  }, [sessionId]);

  // Lembar yang sudah dimulai dilanjutkan otomatis setelah muat ulang.
  useEffect(() => {
    if (started) begin();
  }, [started, begin]);

  const save = useCallback(
    async (submit: boolean): Promise<void> => {
      if (!view || lockedRef.current) return;
      if (savingRef.current) await savingRef.current;
      if (!submit && !dirtyRef.current) return;

      const snapshot = answersRef.current;
      dirtyRef.current = false;
      setSaveState("saving");

      const task = (async () => {
        const result = await saveTestAction({
          attemptId: view.attemptId,
          answers: snapshot,
          submit,
        });
        if (result.error || !result.data) {
          // Jawaban tetap ditandai belum tersimpan agar dicoba lagi.
          dirtyRef.current = true;
          setSaveState("failed");
          setError(result.error ?? "Jawaban belum tersimpan.");
          if (
            result.error?.includes("terkunci") ||
            result.error?.includes("ditutup") ||
            result.error?.includes("habis")
          ) {
            lockedRef.current = true;
            setSubmittedAt(new Date().toISOString());
          }
          return;
        }
        setError(null);
        setSaveState("idle");
        setSavedAt(result.data.savedAt);
        if (result.data.submittedAt) {
          lockedRef.current = true;
          setSubmittedAt(result.data.submittedAt);
        }
      })();

      savingRef.current = task;
      await task;
      savingRef.current = null;
    },
    [view],
  );

  // Penghitung waktu dan simpan berkala.
  useEffect(() => {
    if (!view || submittedAt) return;
    const deadline = new Date(view.deadlineAt).getTime();

    const tick = () => {
      const left = deadline - (Date.now() + offsetRef.current);
      setRemaining(left);
      if (left <= 0 && !lockedRef.current && !finishingRef.current) {
        finishingRef.current = true;
        void save(true);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    const autosave = window.setInterval(() => void save(false), AUTOSAVE_MS);
    return () => {
      window.clearInterval(timer);
      window.clearInterval(autosave);
    };
  }, [view, submittedAt, save]);

  useEffect(() => {
    if (!view || submittedAt) return;
    const warn = (event: BeforeUnloadEvent) => {
      if (dirtyRef.current) event.preventDefault();
    };
    const hide = () => {
      if (document.visibilityState === "hidden") void save(false);
    };
    window.addEventListener("beforeunload", warn);
    document.addEventListener("visibilitychange", hide);
    return () => {
      window.removeEventListener("beforeunload", warn);
      document.removeEventListener("visibilitychange", hide);
    };
  }, [view, submittedAt, save]);

  function update(item: number, value: string) {
    const next = { ...answersRef.current, [String(item)]: value };
    answersRef.current = next;
    dirtyRef.current = true;
    setAnswers(next);
  }

  function submit() {
    const empty = content.passages
      .flatMap((passage) => passage.items)
      .filter((item) => !answersRef.current[String(item.number)]?.trim()).length;
    const message =
      empty > 0
        ? `Masih ada ${empty} butir kosong. Kumpulkan sekarang? Jawaban tidak dapat diubah lagi.`
        : "Kumpulkan jawaban sekarang? Jawaban tidak dapat diubah lagi.";
    if (!window.confirm(message)) return;
    void save(true);
  }

  const heading = `${PURPOSE_LABEL[purpose]} · ${CT_TEST_TITLE}`;

  if (submittedAt) {
    return (
      <div data-slot="online-test-done" className="flex flex-col gap-3">
        <h2 className="font-heading text-h3 font-semibold">{heading}</h2>
        <p className="text-sm text-muted-foreground">
          Jawaban Anda sudah terkumpul dan terkunci
          {submittedAt ? ` (${formatClock(submittedAt)})` : ""}. Terima kasih.
        </p>
        {error ? <p className="text-sm text-muted-foreground">{error}</p> : null}
        <div>
          <Link href={backHref} className="text-sm text-primary hover:underline">
            Kembali ke daftar tes dan angket
          </Link>
        </div>
      </div>
    );
  }

  if (!view) {
    return (
      <div data-slot="online-test-intro" className="flex flex-col gap-5">
        <div className="flex flex-col gap-1">
          <h2 className="font-heading text-h3 font-semibold">{heading}</h2>
          <p className="text-sm text-muted-foreground">
            {content.title} · {durationMinutes} menit
          </p>
        </div>
        <ol className="flex max-w-prose list-decimal flex-col gap-2 pl-5 text-sm">
          {CT_TEST_INSTRUCTIONS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
        {error ? (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        ) : null}
        <div>
          {started ? (
            <p className="text-sm text-muted-foreground">Memuat lembar…</p>
          ) : sessionOpen ? (
            <Button
              data-slot="start-test"
              disabled={isStarting}
              onClick={() => {
                if (
                  window.confirm(
                    `Waktu ${durationMinutes} menit mulai berjalan saat Anda menekan OK dan tidak dapat dihentikan.`,
                  )
                ) {
                  setError(null);
                  begin();
                }
              }}
            >
              {isStarting ? "Menyiapkan…" : "Mulai tes"}
            </Button>
          ) : (
            <p className="text-sm text-muted-foreground">Sesi tes ditutup.</p>
          )}
        </div>
      </div>
    );
  }

  const lowTime = remaining !== null && remaining < 5 * 60 * 1000;

  return (
    <div data-slot="online-test" className="flex flex-col gap-6">
      <div className="sticky top-0 z-10 -mx-1 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background/95 px-1 py-3 backdrop-blur">
        <span className="text-sm font-medium">{heading}</span>
        <span className="flex items-center gap-4">
          <span className="text-xs text-subtle" aria-live="polite">
            {saveState === "saving"
              ? "Menyimpan…"
              : saveState === "failed"
                ? "Belum tersimpan, dicoba lagi"
                : savedAt
                  ? `Tersimpan ${formatClock(savedAt)}`
                  : "Belum ada simpanan"}
          </span>
          <span
            data-slot="test-timer"
            role="timer"
            aria-label="Sisa waktu"
            className={`font-mono text-lg tabular-nums ${lowTime ? "text-destructive" : "text-foreground"}`}
          >
            {remaining === null ? "--:--" : formatRemaining(remaining)}
          </span>
        </span>
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      {content.passages.map((passage) => (
        <section
          key={passage.number}
          className="flex flex-col gap-4 border-b border-border pb-6"
        >
          <h3 className="text-sm font-medium">Wacana {passage.number}</h3>
          <div className="max-w-prose text-sm leading-relaxed whitespace-pre-line">
            {passage.text}
          </div>
          {passage.glossary ? (
            <p className="max-w-prose text-xs text-muted-foreground">
              {passage.glossary}
            </p>
          ) : null}

          {passage.items.map((item) => (
            <div key={item.number} className="flex flex-col gap-2">
              <label
                htmlFor={`item-${item.number}`}
                className="max-w-prose text-sm"
              >
                <span className="font-mono text-xs text-subtle">
                  Butir {item.number}.{" "}
                </span>
                {item.prompt}
              </label>
              {item.reviews ? (
                <p className="max-w-prose rounded-md border border-border bg-muted/40 p-3 text-xs whitespace-pre-line text-muted-foreground">
                  <span className="font-medium">
                    Jawaban Anda pada butir {item.reviews}:
                  </span>{" "}
                  {answers[String(item.reviews)]?.trim() || "(belum diisi)"}
                </p>
              ) : null}
              <Textarea
                id={`item-${item.number}`}
                data-slot="test-answer"
                rows={6}
                maxLength={10000}
                value={answers[String(item.number)] ?? ""}
                onChange={(event) => update(item.number, event.target.value)}
                onBlur={() => void save(false)}
              />
            </div>
          ))}
        </section>
      ))}

      <div className="flex flex-wrap items-center gap-3">
        <Button data-slot="submit-test" onClick={submit}>
          Kumpulkan jawaban
        </Button>
        <span className="text-xs text-subtle">
          Jawaban tersimpan otomatis setiap {AUTOSAVE_MS / 1000} detik dan saat
          Anda berpindah kotak.
        </span>
      </div>
    </div>
  );
}
