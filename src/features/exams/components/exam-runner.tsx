/** @format */

"use client";

import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, useTransition } from "react";

import { reportViolation, saveExam, startExam, submitExam } from "@/actions/learning/exams";
import { Button } from "@/components/ui/button";
import { shuffle, type ExamState, type ViolationKind } from "@/lib/exams/exams";
import type { ExamQuestion } from "@/server/repositories/exams";

function fmt(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  const pad = (n: number) => String(n).padStart(2, "0");
  return h > 0 ? `${h}:${pad(m)}:${pad(sec)}` : `${pad(m)}:${pad(sec)}`;
}

export function ExamStart({
  examId,
  durationMinutes,
  penaltyMinutes,
  canStart,
}: {
  examId: string;
  durationMinutes: number;
  penaltyMinutes: number;
  canStart: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [agree, setAgree] = useState(false);

  return (
    <div className="flex flex-col gap-4">
      <ul className="list-disc pl-5 text-sm leading-relaxed">
        <li>Waktu pengerjaan {durationMinutes} menit, dihitung sejak Anda menekan Mulai dan tetap berjalan bila halaman ditutup.</li>
        <li>
          Jangan keluar dari halaman ini (pindah tab, membuka aplikasi lain, atau meminimalkan peramban). Setiap kali keluar,
          sisa waktu dipotong {penaltyMinutes} menit.
        </li>
        <li>Menyalin, menempel, memotong teks, dan klik kanan tidak diizinkan dan tercatat.</li>
        <li>Jawaban tersimpan otomatis. Bila waktu habis, jawaban dikumpulkan otomatis.</li>
      </ul>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="size-4" />
        Saya memahami aturan di atas.
      </label>
      {error ? <p className="text-sm text-destructive">{error}</p> : null}
      <div>
        <Button
          disabled={!canStart || !agree || pending}
          onClick={() =>
            start(async () => {
              const r = await startExam(examId);
              if (!r.ok) setError(r.error);
              else router.refresh();
            })
          }
        >
          {pending ? "Menyiapkan…" : "Mulai mengerjakan"}
        </Button>
      </div>
    </div>
  );
}

export function ExamRunner({
  attemptId,
  initialState,
  questions,
  initialAnswers,
  penaltyMinutes,
}: {
  attemptId: string;
  initialState: ExamState;
  questions: ExamQuestion[];
  initialAnswers: Record<string, string>;
  penaltyMinutes: number;
}) {
  const router = useRouter();
  const storageKey = `ptai-exam-${attemptId}`;
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers);
  const [state, setState] = useState<ExamState>(initialState);
  const [offset] = useState(() => Date.parse(initialState.serverNow) - Date.now());
  const [now, setNow] = useState(() => Date.now());
  const [notice, setNotice] = useState<string | null>(null);
  const [saving, setSaving] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const dirty = useRef(false);
  const away = useRef(false);
  const lastReport = useRef<Record<string, number>>({});
  const answersRef = useRef(answers);
  const finishing = useRef(false);
  const markDirty = useCallback(() => {
    dirty.current = true;
  }, []);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  useEffect(() => {
    try {
      const local = JSON.parse(window.localStorage.getItem(storageKey) ?? "null") as Record<string, string> | null;
      if (local) {
        // Sinkron satu kali dari sistem luar (localStorage) setelah hidrasi.
        // eslint-disable-next-line react-hooks/set-state-in-effect
        setAnswers((prev) => ({ ...prev, ...local }));
        markDirty();
      }
    } catch {
      // Cadangan lokal rusak diabaikan; jawaban server tetap dipakai.
    }
  }, [storageKey, markDirty]);

  const remaining = Date.parse(state.deadlineAt) - (now + offset);
  const done = state.submittedAt !== null;

  const finish = useCallback(
    async (auto: boolean) => {
      if (finishing.current) return;
      finishing.current = true;
      const r = await submitExam(attemptId, answersRef.current);
      if (r.ok) {
        window.localStorage.removeItem(storageKey);
        setState(r.state);
        router.refresh();
      } else {
        finishing.current = false;
        setNotice(auto ? `Waktu habis, tetapi pengumpulan gagal: ${r.error}` : r.error);
      }
    },
    [attemptId, router, storageKey],
  );

  const report = useCallback(
    async (kind: ViolationKind) => {
      if (done) return;
      const t = Date.now();
      if (t - (lastReport.current[kind] ?? 0) < 3000) return;
      lastReport.current[kind] = t;
      const r = await reportViolation(attemptId, kind);
      if (r.ok) {
        setState(r.state);
        if (kind === "keluar_halaman" && penaltyMinutes > 0) {
          setNotice(`Anda keluar dari halaman ujian. Sisa waktu dipotong ${penaltyMinutes} menit.`);
        } else {
          setNotice("Menyalin, menempel, dan klik kanan tidak diizinkan. Tindakan ini tercatat.");
        }
        if (r.state.submittedAt) router.refresh();
      }
    },
    [attemptId, done, penaltyMinutes, router],
  );

  // Hitung mundur dan kumpul otomatis.
  useEffect(() => {
    if (done) return;
    const id = window.setInterval(() => setNow(Date.now()), 500);
    return () => window.clearInterval(id);
  }, [done]);
  useEffect(() => {
    if (!done && remaining <= 0) void finish(true);
  }, [done, remaining, finish]);

  // Pengawasan: keluar halaman, salin, tempel, potong, klik kanan.
  useEffect(() => {
    if (done) return;
    const leave = () => {
      if (away.current) return;
      away.current = true;
      void report("keluar_halaman");
    };
    const back = () => {
      if (document.visibilityState === "visible" && document.hasFocus()) away.current = false;
    };
    const onVisibility = () => (document.visibilityState === "hidden" ? leave() : back());
    const block = (kind: ViolationKind) => (e: Event) => {
      e.preventDefault();
      void report(kind);
    };
    const onCopy = block("salin");
    const onPaste = block("tempel");
    const onCut = block("potong");
    const onContext = block("klik_kanan");
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", leave);
    window.addEventListener("focus", back);
    document.addEventListener("copy", onCopy);
    document.addEventListener("paste", onPaste);
    document.addEventListener("cut", onCut);
    document.addEventListener("contextmenu", onContext);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", leave);
      window.removeEventListener("focus", back);
      document.removeEventListener("copy", onCopy);
      document.removeEventListener("paste", onPaste);
      document.removeEventListener("cut", onCut);
      document.removeEventListener("contextmenu", onContext);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [done, report]);

  // Simpan otomatis: cadangan lokal seketika, server tiap 15 detik.
  useEffect(() => {
    if (done) return;
    const id = window.setInterval(async () => {
      if (!dirty.current) return;
      dirty.current = false;
      setSaving("saving");
      const r = await saveExam(attemptId, answersRef.current);
      if (r.ok) {
        setState(r.state);
        setSaving("saved");
        if (r.state.submittedAt) router.refresh();
      } else {
        dirty.current = true;
        setSaving("error");
      }
    }, 15000);
    return () => window.clearInterval(id);
  }, [attemptId, done, router]);

  function setAnswer(id: string, value: string) {
    const next = { ...answersRef.current, [id]: value };
    answersRef.current = next;
    window.localStorage.setItem(storageKey, JSON.stringify(next));
    markDirty();
    setAnswers(next);
  }

  // Urutan soal dan pilihan diacak per mahasiswa (tetap sama bila halaman dimuat ulang).
  // Jawaban pilihan ganda tetap disimpan sebagai indeks asli agar penilaian tidak berubah.
  const ordered = useMemo(
    () =>
      shuffle(questions, attemptId).map((q) => ({
        ...q,
        order: shuffle(
          q.options.map((_, i) => i),
          `${attemptId}:${q.id}`,
        ),
      })),
    [questions, attemptId],
  );

  const answered = questions.filter((q) => (answers[q.id] ?? "").trim() !== "").length;
  const low = remaining < 5 * 60 * 1000;

  return (
    <div className="flex flex-col gap-6 select-none">
      <div className="sticky top-0 z-10 -mx-4 flex flex-wrap items-center justify-between gap-3 border-b border-border bg-background/95 px-4 py-3 backdrop-blur">
        <div className="flex flex-col">
          <span className="text-xs text-muted-foreground">Sisa waktu</span>
          <span
            className={`font-mono text-2xl font-semibold ${low ? "text-destructive" : ""}`}
            aria-live="polite"
            suppressHydrationWarning
          >
            {fmt(remaining)}
          </span>
        </div>
        <div className="text-sm text-muted-foreground">
          Terjawab {answered}/{questions.length} · Pelanggaran {state.violations} ·{" "}
          {saving === "saving" ? "Menyimpan…" : saving === "saved" ? "Tersimpan" : saving === "error" ? "Gagal menyimpan, dicoba lagi" : "Tersimpan otomatis"}
        </div>
        <Button
          onClick={() => {
            if (window.confirm("Kumpulkan sekarang? Jawaban tidak dapat diubah lagi.")) void finish(false);
          }}
        >
          Kumpulkan
        </Button>
      </div>

      {notice ? (
        <p role="alert" className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {notice}
        </p>
      ) : null}

      <ol className="flex flex-col gap-8">
        {ordered.map((q, n) => (
          <li key={q.id} className="flex flex-col gap-3 border-b border-border pb-6 last:border-b-0">
            <p className="text-sm font-medium leading-relaxed">
              <span className="mr-2 font-mono text-muted-foreground">{n + 1}.</span>
              {q.prompt}
              <span className="ml-2 text-xs font-normal text-muted-foreground">({q.points} poin)</span>
            </p>
            {q.kind === "pilihan_ganda" ? (
              <div role="radiogroup" className="flex flex-col gap-2">
                {q.order.map((i, shown) => (
                  <label
                    key={i}
                    className="flex cursor-pointer items-start gap-3 rounded-lg border border-input px-3 py-2 text-sm has-[:checked]:border-foreground has-[:checked]:bg-surface-active"
                  >
                    <input
                      type="radio"
                      name={`q_${q.id}`}
                      checked={answers[q.id] === String(i)}
                      onChange={() => setAnswer(q.id, String(i))}
                      className="mt-0.5"
                    />
                    <span>
                      <span className="mr-2 font-mono">{String.fromCharCode(65 + shown)}.</span>
                      {q.options[i]}
                    </span>
                  </label>
                ))}
              </div>
            ) : (
              <textarea
                value={answers[q.id] ?? ""}
                onChange={(e) => setAnswer(q.id, e.target.value)}
                rows={8}
                spellCheck={false}
                autoComplete="off"
                aria-label={`Jawaban soal ${n + 1}`}
                className="w-full rounded-lg border border-input bg-transparent p-3 text-sm outline-none select-text focus-visible:ring-2 focus-visible:ring-ring/50"
              />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}
