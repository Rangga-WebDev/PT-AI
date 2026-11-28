/** @format */

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveValidationAction } from "@/actions/research/validation";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  VALIDATION_CONCLUSIONS,
  VALIDATION_SCALE,
  VALIDATION_SHEETS,
  validationItemCodes,
  type ValidationConclusion,
  type ValidationSheetKey,
} from "@/content/instruments/expert-validation";
import type { ValidationResponseView } from "@/lib/research/instrument-types";

import { LikertRow, ScaleLegend } from "./likert-scale";

export function ValidationSheetForm({
  token,
  sheetKey,
  response,
}: {
  token: string;
  sheetKey: ValidationSheetKey;
  response: ValidationResponseView | null;
}) {
  const router = useRouter();
  const sheet = VALIDATION_SHEETS[sheetKey];
  const codes = validationItemCodes(sheetKey);
  const locked = Boolean(response?.submittedAt);

  const [scores, setScores] = useState<Record<string, number>>(
    response?.scores ?? {},
  );
  const [suggestion, setSuggestion] = useState(response?.suggestion ?? "");
  const [conclusion, setConclusion] = useState<ValidationConclusion | null>(
    response?.conclusion ?? null,
  );
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  const answered = codes.filter((code) => scores[code] !== undefined).length;
  const complete = answered === codes.length && conclusion !== null;

  function save(submit: boolean) {
    if (
      submit &&
      !window.confirm("Kirim lembar ini? Lembar terkirim tidak dapat diubah.")
    ) {
      return;
    }
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await saveValidationAction({
        token,
        sheet: sheetKey,
        scores,
        suggestion,
        conclusion,
        submit,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setNotice(submit ? "Lembar terkirim. Terima kasih." : "Draf tersimpan.");
      router.refresh();
    });
  }

  return (
    <section
      data-slot="validation-sheet"
      className="flex flex-col gap-5 border-t border-border pt-6"
    >
      <div className="flex flex-col gap-1">
        <h2 className="text-lg font-semibold">{sheet.title}</h2>
        <p className="text-sm text-muted-foreground">{sheet.validator}</p>
      </div>
      <ScaleLegend scale={VALIDATION_SCALE} />

      {sheet.aspects.map((aspect) => (
        <div key={aspect.title} className="flex flex-col gap-3">
          <h3 className="text-sm font-medium">{aspect.title}</h3>
          {aspect.items.map((item) => (
            <LikertRow
              key={item.code}
              name={`${sheetKey}-${item.code}`}
              code={item.code}
              text={item.text}
              scale={VALIDATION_SCALE}
              value={scores[item.code]}
              disabled={locked || isPending}
              onChange={(value) =>
                setScores((current) => ({ ...current, [item.code]: value }))
              }
            />
          ))}
        </div>
      ))}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor={`suggestion-${sheetKey}`}>Saran perbaikan</Label>
        <Textarea
          id={`suggestion-${sheetKey}`}
          rows={4}
          maxLength={8000}
          value={suggestion}
          disabled={locked || isPending}
          onChange={(event) => setSuggestion(event.target.value)}
        />
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Simpulan</legend>
        {VALIDATION_CONCLUSIONS.map((option) => (
          <label
            key={option.value}
            className="flex cursor-pointer items-center gap-2 text-sm"
          >
            <input
              type="radio"
              name={`conclusion-${sheetKey}`}
              value={option.value}
              className="size-4 accent-[var(--color-primary)]"
              checked={conclusion === option.value}
              disabled={locked || isPending}
              onChange={() => setConclusion(option.value)}
            />
            {option.value}. {option.label}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <span className="font-mono text-xs text-subtle">
          {answered}/{codes.length} butir
        </span>
        {locked ? (
          <span className="text-sm text-success">
            Terkirim{" "}
            {new Date(response!.submittedAt!).toLocaleString("id-ID")}
          </span>
        ) : (
          <>
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => save(false)}
            >
              Simpan draf
            </Button>
            <Button disabled={isPending || !complete} onClick={() => save(true)}>
              Kirim lembar
            </Button>
          </>
        )}
        {error ? (
          <span role="alert" className="text-sm text-destructive">
            {error}
          </span>
        ) : null}
        {notice ? (
          <span className="text-sm text-muted-foreground">{notice}</span>
        ) : null}
      </div>
    </section>
  );
}
