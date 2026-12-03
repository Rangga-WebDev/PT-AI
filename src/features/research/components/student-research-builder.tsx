/** @format */
"use client";

import { useState } from "react";
import { saveStudentResearchFormAction, setStudentResearchFormStatusAction } from "@/actions/research/student-forms";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm } from "@/features/administration/components/action-form";
import { questionLines } from "@/lib/research/student-forms";
import type { StudentResearchForm } from "@/server/repositories/student-research-forms";

export function StudentResearchBuilder({ form }: { form?: StudentResearchForm }) {
  const [title, setTitle] = useState(form?.title ?? "");
  const [instructions, setInstructions] = useState(form?.instructions ?? "");
  const [questions, setQuestions] = useState(form ? questionLines(form.questions) : "");
  return <ActionForm action={saveStudentResearchFormAction} submitLabel="Simpan draft">
    {() => <>
      {form && <input type="hidden" name="id" value={form.id} />}
      <input type="hidden" name="version" value={form?.version ?? 0} />
      <div className="space-y-2"><Label htmlFor="title">Judul kuesioner mahasiswa</Label><Input id="title" name="title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={200} required /></div>
      <div className="space-y-2"><Label htmlFor="instructions">Petunjuk dan arti skala 1–4</Label><Textarea id="instructions" name="instructions" value={instructions} onChange={(event) => setInstructions(event.target.value)} rows={5} maxLength={10000} required />
        <p className="text-sm text-muted-foreground">Jelaskan tujuan, cara menjawab, dan arti setiap nilai. Ini bukan lembar validasi ahli A–E.</p></div>
      <div className="space-y-2"><Label htmlFor="questions">Pertanyaan, satu per baris</Label>
        <p id="question-format" className="text-sm text-muted-foreground">Format: rating | wajib | pertanyaan; atau text | opsional | pertanyaan. Gunakan wajib atau opsional untuk tiap butir. Maksimal 100 pertanyaan.</p>
        <Textarea id="questions" name="questions" value={questions} onChange={(event) => setQuestions(event.target.value)} rows={12} maxLength={220000} aria-describedby="question-format" required className="font-mono text-sm" />
      </div>
      <p className="border-t border-border pt-4 text-sm text-muted-foreground">Formulir ini adalah kuesioner operasional yang disusun admin, bukan klaim instrumen tervalidasi ilmiah. Angket bawaan proposal dikelola terpisah dan tidak disunting di sini. Tinjau kelayakan dan persetujuan penelitian sebelum publikasi. Definisi terpublikasi tidak dapat diubah; revisi harus menjadi formulir baru.</p>
    </>}
  </ActionForm>;
}

export function StudentResearchPublication({ form }: { form: StudentResearchForm }) {
  const close = form.status === "published";
  return <ActionForm action={setStudentResearchFormStatusAction} submitLabel={close ? "Tutup penerimaan jawaban" : "Publikasikan untuk mahasiswa"} submitVariant="outline">
    {() => <>
      <input type="hidden" name="id" value={form.id} />
      <input type="hidden" name="version" value={form.version} />
      <input type="hidden" name="status" value={close ? "closed" : "published"} />
      {!close && <label className="flex items-start gap-3 text-sm"><input type="checkbox" name="reviewed" className="mt-1" required />
        <span>Saya telah memeriksa seluruh pertanyaan, arti skala, persetujuan penelitian, dan kesesuaian untuk mahasiswa. Saya memahami publikasi mengunci judul, petunjuk, dan pertanyaan.</span>
      </label>}
    </>}
  </ActionForm>;
}