/** @format */
"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState } from "react";
import { useFormStatus } from "react-dom";
import type { FormState } from "@/actions/administration/accounts";
import { saveStudentResearchResponseAction } from "@/actions/research/student-forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FocusLock } from "@/features/research/components/focus-lock";
import { IDENTIFIED_CONSENT_STATEMENT } from "@/lib/research/student-forms";
import { ratingLabels, ratingMaximum } from "@/lib/research/questionnaire-source";
import type { StudentResearchForm, StudentResearchResponse } from "@/server/repositories/student-research-forms";

function Buttons({ onSubmitClick }: { onSubmitClick: (event: React.MouseEvent<HTMLButtonElement>) => void }) {
  const { pending } = useFormStatus();
  return <div className="flex flex-col gap-3 sm:flex-row">
    <Button type="submit" name="intent" value="submit" disabled={pending} onClick={onSubmitClick}>
      {pending ? "Mengirim…" : "Kumpulkan jawaban"}
    </Button>
    <Button type="submit" name="intent" value="draft" variant="outline" disabled={pending} formNoValidate>
      Simpan draft dulu
    </Button>
  </div>;
}

export function StudentResearchResponseForm({ form, response }: { form: StudentResearchForm; response: StudentResearchResponse | null }) {
  const [state, action] = useActionState<FormState, FormData>(saveStudentResearchResponseAction, {});
  const router = useRouter();
  const [affiliation, setAffiliation] = useState(response?.affiliation ?? { university: "", faculty: "", program: "", provenance: "respondent_reported" as const });
  const [answers, setAnswers] = useState<Record<string, string | number>>(response?.answers ?? {});
  const [attested, setAttested] = useState(false);
  const [missing, setMissing] = useState<string[]>([]);

  useEffect(() => {
    if (state.ok && state.redirectTo) router.push(state.redirectTo);
  }, [state, router]);

  function checkBeforeSubmit(event: React.MouseEvent<HTMLButtonElement>) {
    const problems: string[] = [];
    if (!affiliation.university.trim()) problems.push("Universitas asal");
    if (!affiliation.faculty.trim()) problems.push("Fakultas");
    if (!affiliation.program.trim()) problems.push("Program studi");
    form.questions.forEach((q, index) => {
      const value = answers[q.id];
      if (q.required && (value === undefined || value === "" || (typeof value === "string" && !value.trim()))) problems.push(`Pertanyaan ${index + 1}`);
    });
    if (!attested) problems.push("Centang persetujuan di atas tombol");
    setMissing(problems);
    if (problems.length) event.preventDefault();
  }

  return <FocusLock><form action={action} className="flex flex-col gap-6" noValidate>
    <input type="hidden" name="formId" value={form.id} />
    <input type="hidden" name="audience" value={form.audience} />
    <input type="hidden" name="revision" value={response?.revision ?? 0} />
    <fieldset className="space-y-4 border-b border-border pb-6">
      <legend className="mb-2 font-semibold">Afiliasi yang Anda laporkan</legend>
      <p className="text-sm text-muted-foreground">Isi universitas asal yang sebenarnya, meskipun berbeda dari institusi akun.</p>
      {([["university", "Universitas asal"], ["faculty", "Fakultas"], ["program", "Program studi"]] as const).map(([name, label]) =>
        <div className="space-y-2" key={name}><Label htmlFor={name}>{label}</Label><Input id={name} name={name} value={affiliation[name]} onChange={(event) => setAffiliation({ ...affiliation, [name]: event.target.value })} maxLength={300} /></div>)}
    </fieldset>
    <div className="space-y-6">
      {form.questions.map((question, index) => <div key={question.id} className="space-y-3">
        {question.indicator && question.indicator !== form.questions[index - 1]?.indicator && <h2 className="text-lg font-semibold">{question.indicator}</h2>}
        <fieldset className="border-b border-border pb-6">
          <legend className="mb-3 text-sm font-medium">{index + 1}. {question.text} <span className="font-normal text-muted-foreground">({question.required ? "wajib" : "opsional"})</span></legend>
          {question.type === "rating" ? <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" aria-label={`Skala 1–${ratingMaximum(question)}`}>
            {ratingLabels(question).map((label, offset) => {
              const rating = offset + 1;
              return <label key={rating} className="flex min-h-11 cursor-pointer items-center gap-3 border border-input px-3 py-2 text-sm has-[:checked]:border-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-ring">
                <input type="radio" name={`answer_${question.id}`} value={rating} checked={answers[question.id] === rating} onChange={() => setAnswers({ ...answers, [question.id]: rating })} /><span>{rating} · {label}</span>
              </label>;
            })}
            {!question.required && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name={`answer_${question.id}`} value="" checked={answers[question.id] === undefined || answers[question.id] === ""} onChange={() => setAnswers({ ...answers, [question.id]: "" })} />Tidak menjawab</label>}
          </div> : <Textarea name={`answer_${question.id}`} aria-label={question.text} value={String(answers[question.id] ?? "")} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} rows={4} maxLength={5000} />}
        </fieldset>
      </div>)}
    </div>
    <label className="flex items-start gap-3 border-t border-border pt-4 text-sm"><input type="checkbox" name="attested" className="mt-1" checked={attested} onChange={(event) => setAttested(event.target.checked)} /><span>{IDENTIFIED_CONSENT_STATEMENT}</span></label>
    <div aria-live="polite" className="space-y-2">
      {missing.length > 0 && <div role="alert" className="border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
        <p className="font-medium">Belum bisa dikumpulkan. Lengkapi dulu:</p>
        <p>{missing.join(" · ")}</p>
      </div>}
      {state.error && <p role="alert" className="border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">{state.error}</p>}
      {state.ok && state.message && <p className="border border-success/40 bg-success/10 px-3 py-2 text-sm">{state.message}</p>}
    </div>
    <Buttons onSubmitClick={checkBeforeSubmit} />
    <p className="text-sm text-muted-foreground">“Kumpulkan jawaban” mengirim ke admin dan mengunci jawaban. “Simpan draft dulu” hanya menyimpan untuk dilanjutkan nanti dan belum terlihat oleh admin.</p>
  </form></FocusLock>;
}
