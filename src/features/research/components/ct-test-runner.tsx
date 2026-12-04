/** @format */

"use client";

import { useEffect, useRef, useState } from "react";

import { saveCtTest } from "@/actions/research/respondents";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { FocusLock } from "@/features/research/components/focus-lock";
import { ITEMS, PASSAGES, STUDENT_INSTRUCTIONS, TEST_SETS, type TestSet } from "@/lib/research/critical-thinking-test";

/** Lembar Instrumen 1 untuk mahasiswa: simpan otomatis tiap 20 detik dan saat kirim. */
export function CtTestRunner({
  id,
  sheetCode,
  testSet,
  initialAnswers,
}: {
  id: string;
  sheetCode: string;
  testSet: TestSet;
  initialAnswers: Record<string, string>;
}) {
  const [answers, setAnswers] = useState<Record<string, string>>(initialAnswers);
  const [status, setStatus] = useState<string>("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const dirty = useRef(false);
  const latest = useRef(answers);

  useEffect(() => {
    latest.current = answers;
  }, [answers]);

  useEffect(() => {
    const t = setInterval(async () => {
      if (!dirty.current) return;
      dirty.current = false;
      const r = await saveCtTest(id, latest.current, false);
      setStatus(r.ok ? `Tersimpan otomatis ${new Date().toLocaleTimeString("id-ID")}` : r.error);
    }, 20000);
    return () => clearInterval(t);
  }, [id]);

  const empty = ITEMS.filter((it) => !answers[String(it.no)]?.trim()).length;
  const [confirming, setConfirming] = useState(false);

  async function submit() {
    setConfirming(false);
    setBusy(true);
    const r = await saveCtTest(id, answers, true);
    setBusy(false);
    if (r.ok) setDone(true);
    else setStatus(r.error);
  }

  if (done) {
    return (
      <p className="border-y border-border py-6">
        Lembar <span className="font-mono">{sheetCode}</span> sudah dikumpulkan. Terima kasih.
      </p>
    );
  }

  return (
    <FocusLock>
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-1 text-sm">
        <p>
          {TEST_SETS[testSet].label} · kode lembar <span className="font-mono">{sheetCode}</span>
        </p>
        <ol className="list-decimal pl-5 text-muted-foreground">
          {STUDENT_INSTRUCTIONS.map((s) => (
            <li key={s}>{s}</li>
          ))}
        </ol>
      </div>

      {PASSAGES.map((p) => (
        <section key={p.no} className="flex flex-col gap-4 border-t border-border pt-6">
          <h2 className="font-heading text-h4 font-semibold">
            Wacana {p.no} <span className="font-normal text-muted-foreground">· {p.title[testSet]}</span>
          </h2>
          <p className="text-sm leading-relaxed">{p.text[testSet]}</p>
          {p.glossary ? <p className="text-sm text-muted-foreground">Keterangan istilah. {p.glossary[testSet]}</p> : null}
          {ITEMS.filter((it) => it.passage === p.no).map((it) => (
            <div key={it.no} className="flex flex-col gap-2">
              <label htmlFor={`ct-${it.no}`} className="text-sm">
                <span className="font-mono">{it.no}.</span> {it.prompt[testSet]}
              </label>
              <Textarea
                id={`ct-${it.no}`}
                rows={6}
                maxLength={5000}
                value={answers[String(it.no)] ?? ""}
                onChange={(e) => {
                  dirty.current = true;
                  setAnswers((prev) => ({ ...prev, [String(it.no)]: e.target.value }));
                }}
              />
            </div>
          ))}
        </section>
      ))}

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-background py-3">
        {confirming ? (
          <>
            <span className="text-sm">
              {empty > 0 ? `${empty} butir masih kosong. ` : ""}Kumpulkan sekarang? Jawaban tidak dapat diubah setelahnya.
            </span>
            <Button type="button" onClick={submit} disabled={busy}>
              {busy ? "Mengirim…" : "Ya, kumpulkan"}
            </Button>
            <Button type="button" variant="outline" onClick={() => setConfirming(false)} disabled={busy}>
              Batal
            </Button>
          </>
        ) : (
          <Button type="button" onClick={() => setConfirming(true)} disabled={busy}>
            {busy ? "Mengirim…" : "Kumpulkan lembar"}
          </Button>
        )}
        <span className="text-xs text-muted-foreground">
          {ITEMS.length - empty}/{ITEMS.length} butir terisi{status ? ` · ${status}` : ""}
        </span>
      </div>
    </div>
    </FocusLock>
  );
}
