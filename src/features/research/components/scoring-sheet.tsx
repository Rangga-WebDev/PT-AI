/** @format */

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveRaterScoreAction } from "@/actions/research/scoring";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  DEPENDENT_ITEM_RULE,
  SCORE_CONVERSION,
  SCORING_ANCHORS,
  SCORING_GUIDE,
  SCORING_NOTE,
} from "@/content/instruments/critical-thinking-scoring";
import {
  CT_TEST_DEPENDENT_ITEMS,
  CT_TEST_ITEM_COUNT,
  CT_TEST_ITEM_SKILL,
  CT_TEST_MAX_TOTAL,
  itemsOf,
} from "@/content/instruments/critical-thinking-test";
import { DIMENSION_LABEL } from "@/lib/constants/stages";
import type { RaterSheetView } from "@/lib/research/instrument-types";
import {
  applyDependentRule,
  scoreFromMarking,
  totalScore,
  type ItemMarking,
} from "@/lib/research/statistics";

/** Jangkar hanya ada untuk butir 1–6; butir 7–12 memakai butir sekecakapan. */
function anchorItemFor(item: number): number {
  if (SCORING_ANCHORS[item]) return item;
  const skill = CT_TEST_ITEM_SKILL[item];
  for (let candidate = 1; candidate <= 6; candidate += 1) {
    if (CT_TEST_ITEM_SKILL[candidate] === skill) return candidate;
  }
  return item;
}

const DEPENDENT_SOURCE = Object.fromEntries(
  Object.entries(CT_TEST_DEPENDENT_ITEMS).map(([dependent, source]) => [
    Number(dependent),
    source,
  ]),
) as Record<number, number>;

export function ScoringSheet({ sheet }: { sheet: RaterSheetView }) {
  const router = useRouter();
  const items = itemsOf(sheet.form);
  const locked = Boolean(sheet.submittedAt);

  const [marking, setMarking] = useState<Record<string, ItemMarking>>(
    sheet.marking ?? {},
  );
  const [notes, setNotes] = useState(sheet.notes ?? "");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const rawScores: Record<number, number> = {};
  for (const [key, value] of Object.entries(marking)) {
    rawScores[Number(key)] = scoreFromMarking(value);
  }
  const { scores, flagged } = applyDependentRule(rawScores);
  const reviewed = Object.keys(marking).length;
  const total = totalScore(scores);

  function patch(item: number, change: Partial<ItemMarking>) {
    setMarking((current) => {
      const previous = current[String(item)] ?? { met: [], related: true };
      return { ...current, [String(item)]: { ...previous, ...change } };
    });
  }

  function toggleElement(item: number, code: string, checked: boolean) {
    const previous = marking[String(item)] ?? { met: [], related: true };
    const met = checked
      ? [...new Set([...previous.met, code])].sort()
      : previous.met.filter((value) => value !== code);
    patch(item, { met, related: previous.related || met.length > 0 });
  }

  function save(submit: boolean) {
    if (
      submit &&
      !window.confirm(
        "Kirim skor lembar ini? Skor yang terkirim terkunci dan tidak dapat diubah.",
      )
    ) {
      return;
    }
    setError(null);
    setMessage(null);
    startTransition(async () => {
      const result = await saveRaterScoreAction({
        attemptId: sheet.attemptId,
        marking,
        notes,
        submit,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setMessage(
        submit
          ? "Skor terkirim."
          : `Draf tersimpan (total ${result.data?.total ?? total}).`,
      );
      if (submit) router.push("/app/lecturer/scoring");
      else router.refresh();
    });
  }

  return (
    <div data-slot="scoring-sheet" className="flex flex-col gap-6">
      <details className="rounded-lg border border-border p-4 text-sm">
        <summary className="cursor-pointer font-medium">
          Tabel konversi dan aturan
        </summary>
        <ul className="mt-3 flex flex-col gap-1">
          {SCORE_CONVERSION.map((row) => (
            <li key={row.score}>
              <span className="font-mono">{row.score}</span> — {row.condition}
            </li>
          ))}
        </ul>
        <p className="mt-3 text-muted-foreground">{SCORING_NOTE}</p>
        <p className="mt-2 text-muted-foreground">{DEPENDENT_ITEM_RULE}</p>
      </details>

      {items.map((item) => {
        const key = String(item.number);
        const current = marking[key];
        const score = scores[item.number];
        const isFlagged = flagged.includes(item.number) && current !== undefined;
        const answer = sheet.answers[key]?.trim();
        const anchorItem = anchorItemFor(item.number);
        const anchors = SCORING_ANCHORS[anchorItem] ?? [];
        const source = DEPENDENT_SOURCE[item.number];

        return (
          <section
            key={item.number}
            data-slot="scoring-item"
            className="flex flex-col gap-3 border-b border-border pb-6"
          >
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="text-sm font-medium">
                Butir {item.number}{" "}
                <span className="font-normal text-muted-foreground">
                  · {DIMENSION_LABEL[item.skill]}
                </span>
              </h2>
              <span className="font-mono text-sm" aria-live="polite">
                {current === undefined
                  ? "belum diperiksa"
                  : `skor ${score ?? 0}${isFlagged ? " · K" : ""}`}
              </span>
            </div>
            <p className="max-w-prose text-sm text-muted-foreground">
              {item.prompt}
            </p>
            {source ? (
              <p className="max-w-prose rounded-md border border-border bg-muted/40 p-3 text-xs whitespace-pre-line">
                <span className="font-medium">Jawaban butir {source}:</span>{" "}
                {sheet.answers[String(source)]?.trim() || "(kosong)"}
              </p>
            ) : null}
            <blockquote className="max-w-prose border-l-2 border-primary/40 pl-3 text-sm whitespace-pre-line">
              {answer || <span className="text-subtle">(tidak dijawab)</span>}
            </blockquote>

            <div className="flex flex-col gap-2">
              {(SCORING_GUIDE[item.number] ?? []).map((element) => {
                const example =
                  sheet.form === "A" ? element.exampleA : element.exampleB;
                const id = `u-${item.number}-${element.code}`;
                return (
                  <label
                    key={element.code}
                    htmlFor={id}
                    className="flex cursor-pointer items-start gap-2 text-sm"
                  >
                    <input
                      id={id}
                      type="checkbox"
                      className="mt-1 size-4 accent-[var(--color-primary)]"
                      checked={current?.met.includes(element.code) ?? false}
                      disabled={locked || isPending}
                      onChange={(event) =>
                        toggleElement(
                          item.number,
                          element.code,
                          event.target.checked,
                        )
                      }
                    />
                    <span>
                      <span className="font-mono text-xs">{element.code}</span>{" "}
                      {element.criterion}
                      {example ? (
                        <span className="block text-xs text-muted-foreground">
                          Contoh: {example}
                        </span>
                      ) : null}
                    </span>
                  </label>
                );
              })}
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant={
                  current && current.met.length === 0 && current.related
                    ? "primary"
                    : "outline"
                }
                size="sm"
                disabled={locked || isPending}
                onClick={() => patch(item.number, { met: [], related: true })}
              >
                Berkaitan, ≤1 unsur (skor 1 bila 0 unsur)
              </Button>
              <Button
                variant={
                  current && current.met.length === 0 && !current.related
                    ? "primary"
                    : "outline"
                }
                size="sm"
                disabled={locked || isPending}
                onClick={() => patch(item.number, { met: [], related: false })}
              >
                Kosong / tidak berkaitan (skor 0)
              </Button>
            </div>

            {anchors.length > 0 ? (
              <details className="text-sm">
                <summary className="cursor-pointer text-muted-foreground">
                  Lembar jangkar
                  {anchorItem !== item.number
                    ? ` (Perangkat A butir ${anchorItem}, kecakapan sama)`
                    : ""}
                </summary>
                <ul className="mt-2 flex flex-col gap-3">
                  {anchors.map((anchor) => (
                    <li key={anchor.score} className="flex flex-col gap-1">
                      <span className="font-mono text-xs">
                        Skor {anchor.score}
                      </span>
                      <span className="max-w-prose">{anchor.answer}</span>
                      <span className="text-xs text-muted-foreground">
                        {anchor.elements}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            ) : null}
          </section>
        );
      })}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="rater-notes">Catatan penilai (opsional)</Label>
        <Textarea
          id="rater-notes"
          rows={3}
          maxLength={4000}
          value={notes}
          disabled={locked || isPending}
          onChange={(event) => setNotes(event.target.value)}
        />
      </div>

      <div className="sticky bottom-0 flex flex-wrap items-center gap-3 border-t border-border bg-background/95 py-3 backdrop-blur">
        <span className="font-mono text-sm">
          Total {total}/{CT_TEST_MAX_TOTAL} · {reviewed}/{CT_TEST_ITEM_COUNT}{" "}
          butir diperiksa
        </span>
        {locked ? (
          <span className="text-sm text-success">Skor sudah terkirim.</span>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => save(false)}
            >
              Simpan draf
            </Button>
            <Button
              data-slot="submit-score"
              disabled={isPending || reviewed < CT_TEST_ITEM_COUNT}
              onClick={() => save(true)}
            >
              Kirim skor
            </Button>
          </>
        )}
        {error ? (
          <span role="alert" className="text-sm text-destructive">
            {error}
          </span>
        ) : null}
        {message ? (
          <span className="text-sm text-muted-foreground">{message}</span>
        ) : null}
      </div>
    </div>
  );
}
