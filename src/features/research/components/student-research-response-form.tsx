/** @format */
"use client";

import { useState } from "react";
import { saveStudentResearchResponseAction } from "@/actions/research/student-forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/features/administration/components/action-form";
import { IDENTIFIED_CONSENT_STATEMENT } from "@/lib/research/student-forms";
import { ratingLabels, ratingMaximum } from "@/lib/research/questionnaire-source";
import type { StudentResearchForm, StudentResearchResponse } from "@/server/repositories/student-research-forms";

export function StudentResearchResponseForm({ form, response }: { form: StudentResearchForm; response: StudentResearchResponse | null }) {
  const [intent, setIntent] = useState("draft");
  const [affiliation, setAffiliation] = useState(response?.affiliation ?? { university: "", faculty: "", program: "", provenance: "respondent_reported" as const });
  const [answers, setAnswers] = useState<Record<string, string | number>>(response?.answers ?? {});
  const [attested, setAttested] = useState(false);
  return <ActionForm action={saveStudentResearchResponseAction} submitLabel={intent === "submit" ? "Kirim final dan kunci jawaban" : "Simpan draft"}>
    {() => <>
      <input type="hidden" name="formId" value={form.id} />
      <input type="hidden" name="audience" value={form.audience} />
      <input type="hidden" name="revision" value={response?.revision ?? 0} />
      <fieldset className="space-y-4 border-b border-border pb-6">
        <legend className="mb-2 font-semibold">Afiliasi yang Anda laporkan</legend>
        <p className="text-sm text-muted-foreground">Isi universitas asal yang sebenarnya, meskipun berbeda dari institusi akun. Data ini dilaporkan oleh Anda, bukan verifikasi sistem. Program kelas tidak digunakan sebagai afiliasi pribadi.</p>
        {([['university', 'Universitas asal'], ['faculty', 'Fakultas'], ['program', 'Program studi']] as const).map(([name, label]) =>
          <div className="space-y-2" key={name}><Label htmlFor={name}>{label}</Label><Input id={name} name={name} value={affiliation[name]} onChange={(event) => setAffiliation({ ...affiliation, [name]: event.target.value })} maxLength={300} required={intent === "submit"} /></div>)}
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
                <input type="radio" name={`answer_${question.id}`} value={rating} checked={answers[question.id] === rating} required={intent === "submit" && question.required} onChange={() => setAnswers({ ...answers, [question.id]: rating })} /><span>{rating} · {label}</span>
              </label>;
            })}
            {!question.required && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name={`answer_${question.id}`} value="" checked={answers[question.id] === undefined || answers[question.id] === ""} onChange={() => setAnswers({ ...answers, [question.id]: "" })} />Tidak menjawab</label>}
          </div> : <Textarea name={`answer_${question.id}`} aria-label={question.text} required={intent === "submit" && question.required} value={String(answers[question.id] ?? "")} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} rows={4} maxLength={5000} />}
          {question.sourceParagraph && <p className="mt-3 text-xs text-muted-foreground">Sumber: {question.sourceParagraph}{question.sourceItem ? ` · butir ${question.sourceItem}` : ""}{question.type === "text" ? " · tidak diberi skor" : ""}</p>}
        </fieldset></div>)}
      </div>
      <fieldset className="space-y-3 pt-2"><legend className="mb-2 font-semibold">Penyimpanan jawaban</legend>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="intent" value="draft" checked={intent === "draft"} onChange={() => setIntent("draft")} />Simpan draft — masih dapat dilanjutkan, tidak terlihat oleh admin</label>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="intent" value="submit" checked={intent === "submit"} onChange={() => setIntent("submit")} />Kirim final — jawaban dikunci; persetujuan tetap dapat ditarik</label>
      </fieldset>
      <label className="flex items-start gap-3 border-t border-border pt-4 text-sm"><input type="checkbox" name="attested" className="mt-1" checked={attested} onChange={(event) => setAttested(event.target.checked)} required={intent === "submit"} /><span>{IDENTIFIED_CONSENT_STATEMENT}</span></label>
      <p className="text-sm text-muted-foreground">Persetujuan tidak diperlukan untuk menyimpan draft. Semua butir wajib dan afiliasi harus lengkap sebelum kirim final. Pengiriman ulang tidak mengubah kiriman final.</p>
    </>}
  </ActionForm>;
}