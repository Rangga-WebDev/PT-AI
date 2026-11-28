/** @format */

"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { submitQuestionnaireAction } from "@/actions/research/sessions";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  QUESTIONNAIRES,
  QUESTIONNAIRE_SCALE,
  questionnaireItemCodes,
  type QuestionnaireKey,
} from "@/content/instruments/questionnaires";
import {
  LikertRow,
  ScaleLegend,
} from "@/features/research/components/likert-scale";

export function QuestionnaireForm({
  classId,
  sessionId,
  instrumentKey,
  responded,
  open,
  backHref,
}: {
  classId: string;
  sessionId: string;
  instrumentKey: QuestionnaireKey;
  responded: boolean;
  open: boolean;
  backHref: string;
}) {
  const router = useRouter();
  const questionnaire = QUESTIONNAIRES[instrumentKey];
  const codes = questionnaireItemCodes(instrumentKey);
  const [answers, setAnswers] = useState<Record<string, number>>({});
  const [openAnswer, setOpenAnswer] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(responded);
  const [isPending, startTransition] = useTransition();

  const answered = codes.filter((code) => answers[code] !== undefined).length;

  function submit() {
    setError(null);
    startTransition(async () => {
      const result = await submitQuestionnaireAction({
        classId,
        sessionId,
        answers,
        openAnswer,
      });
      if (result.error) {
        setError(result.error);
        return;
      }
      setDone(true);
      router.refresh();
    });
  }

  if (done) {
    return (
      <div className="flex flex-col gap-3">
        <h2 className="font-heading text-h3 font-semibold">
          {questionnaire.title}
        </h2>
        <p className="text-sm text-muted-foreground">
          Angket sudah Anda isi. Terima kasih.
        </p>
        <Link href={backHref} className="text-sm text-primary hover:underline">
          Kembali ke daftar tes dan angket
        </Link>
      </div>
    );
  }

  return (
    <div data-slot="questionnaire-form" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 className="font-heading text-h3 font-semibold">
          {questionnaire.title}
        </h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          {questionnaire.intro}
        </p>
        <ScaleLegend scale={QUESTIONNAIRE_SCALE} />
      </div>

      {questionnaire.aspects.map((aspect) => (
        <section key={aspect.title} className="flex flex-col">
          <h3 className="pb-1 text-sm font-medium">{aspect.title}</h3>
          {aspect.items.map((item) => (
            <LikertRow
              key={item.code}
              name={sessionId}
              code={item.code}
              text={item.text}
              scale={QUESTIONNAIRE_SCALE}
              value={answers[item.code]}
              disabled={!open || isPending}
              onChange={(value) =>
                setAnswers((current) => ({ ...current, [item.code]: value }))
              }
            />
          ))}
        </section>
      ))}

      <div className="flex flex-col gap-1.5">
        <Label htmlFor="open-answer">{questionnaire.openQuestion}</Label>
        <Textarea
          id="open-answer"
          rows={4}
          maxLength={4000}
          value={openAnswer}
          disabled={!open || isPending}
          onChange={(event) => setOpenAnswer(event.target.value)}
        />
      </div>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <div className="flex flex-wrap items-center gap-3">
        <Button
          data-slot="submit-questionnaire"
          disabled={!open || isPending || answered < codes.length}
          onClick={submit}
        >
          {isPending ? "Mengirim…" : "Kirim angket"}
        </Button>
        <span className="font-mono text-xs text-subtle">
          {answered}/{codes.length} terjawab
        </span>
        {!open ? (
          <span className="text-sm text-muted-foreground">Angket ditutup.</span>
        ) : null}
      </div>
    </div>
  );
}
