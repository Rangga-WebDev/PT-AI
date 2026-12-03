/** @format */
"use client";

import { useState } from "react";
import { saveStudentResearchResponseAction } from "@/actions/research/student-forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/features/administration/components/action-form";
import { IDENTIFIED_CONSENT_STATEMENT } from "@/lib/research/student-forms";
import type { StudentResearchForm, StudentResearchResponse } from "@/server/repositories/student-research-forms";

export function StudentResearchResponseForm({ form, response }: { form: StudentResearchForm; response: StudentResearchResponse | null }) {
  const [intent, setIntent] = useState("draft");
  const [affiliation, setAffiliation] = useState(response?.affiliation ?? { university: "", faculty: "", program: "", provenance: "respondent_reported" as const });
  const [answers, setAnswers] = useState<Record<string, string | number>>(response?.answers ?? {});
  const [attested, setAttested] = useState(false);
  return <ActionForm action={saveStudentResearchResponseAction} submitLabel={intent === "submit" ? "Kirim final dan kunci jawaban" : "Simpan draft"}>
    {() => <>
      <input type="hidden" name="formId" value={form.id} />
      <input type="hidden" name="revision" value={response?.revision ?? 0} />
      <fieldset className="space-y-4 border-b border-border pb-6">
        <legend className="mb-2 font-semibold">Afiliasi yang Anda laporkan</legend>
        <p className="text-sm text-muted-foreground">Isi universitas asal yang sebenarnya, meskipun berbeda dari institusi akun. Data ini dilaporkan oleh Anda, bukan verifikasi sistem. Program kelas tidak digunakan sebagai afiliasi pribadi.</p>
        {([['university', 'Universitas asal'], ['faculty', 'Fakultas'], ['program', 'Program studi']] as const).map(([name, label]) =>
          <div className="space-y-2" key={name}><Label htmlFor={name}>{label}</Label><Input id={name} name={name} value={affiliation[name]} onChange={(event) => setAffiliation({ ...affiliation, [name]: event.target.value })} maxLength={300} required={intent === "submit"} /></div>)}
      </fieldset>
      <div className="space-y-6">
        {form.questions.map((question, index) => <fieldset key={question.id} className="border-b border-border pb-6">
          <legend className="mb-3 text-sm font-medium">{index + 1}. {question.text} <span className="font-normal text-muted-foreground">({question.required ? "wajib" : "opsional"})</span></legend>
          {question.type === "rating" ? <div className="flex flex-wrap gap-4">
            {[1, 2, 3, 4].map((rating) => <label key={rating} className="flex min-h-11 items-center gap-2 border border-input px-4 text-sm">
              <input type="radio" name={`answer_${question.id}`} value={rating} checked={answers[question.id] === rating} onChange={() => setAnswers({ ...answers, [question.id]: rating })} />{rating}
            </label>)}
            {!question.required && <label className="flex min-h-11 items-center gap-2 text-sm"><input type="radio" name={`answer_${question.id}`} value="" checked={answers[question.id] === undefined || answers[question.id] === ""} onChange={() => setAnswers({ ...answers, [question.id]: "" })} />Tidak menjawab</label>}
          </div> : <Textarea name={`answer_${question.id}`} aria-label={question.text} value={String(answers[question.id] ?? "")} onChange={(event) => setAnswers({ ...answers, [question.id]: event.target.value })} rows={4} maxLength={5000} />}
        </fieldset>)}
      </div>
      <fieldset className="space-y-3 pt-2"><legend className="mb-2 font-semibold">Penyimpanan jawaban</legend>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="intent" value="draft" checked={intent === "draft"} onChange={() => setIntent("draft")} />Simpan draft — masih dapat dilanjutkan, tidak terlihat oleh admin</label>
        <label className="flex items-center gap-2 text-sm"><input type="radio" name="intent" value="submit" checked={intent === "submit"} onChange={() => setIntent("submit")} />Kirim final — jawaban dan identitas disimpan permanen</label>
      </fieldset>
      <label className="flex items-start gap-3 border-t border-border pt-4 text-sm"><input type="checkbox" name="attested" className="mt-1" checked={attested} onChange={(event) => setAttested(event.target.checked)} required={intent === "submit"} /><span>{IDENTIFIED_CONSENT_STATEMENT}</span></label>
      <p className="text-sm text-muted-foreground">Persetujuan tidak diperlukan untuk menyimpan draft. Semua butir wajib dan afiliasi harus lengkap sebelum kirim final. Pengiriman ulang tidak mengubah kiriman final.</p>
    </>}
  </ActionForm>;
}