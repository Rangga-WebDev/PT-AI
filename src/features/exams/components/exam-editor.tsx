/** @format */

"use client";

import { useState } from "react";

import {
  addQuestionAction,
  closeExpiredAction,
  deleteQuestionAction,
  generateQuestionsAction,
  gradeEssayAction,
  setExamStatusAction,
} from "@/actions/learning/exams";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, FieldError, InlineAction } from "@/features/administration/components/action-form";

const SELECT_CLASS =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export function GenerateQuestionsForm({
  examId,
  materials,
}: {
  examId: string;
  materials: { id: string; title: string; readable: boolean; reason?: string | undefined }[];
}) {
  if (materials.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Belum ada materi di kelas ini. Unggah modul (PDF berteks atau Word) di bagian Materi terlebih dahulu.
      </p>
    );
  }
  return (
    <ActionForm action={generateQuestionsAction} submitLabel="Buat soal dengan AI" submitVariant="ai">
      {(state) => (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
          <input type="hidden" name="examId" value={examId} />
          <div className="flex flex-col gap-2 md:col-span-4">
            <Label htmlFor="resourceId">Modul / materi sumber</Label>
            <select id="resourceId" name="resourceId" className={SELECT_CLASS} required defaultValue="">
              <option value="" disabled>
                — Pilih materi —
              </option>
              {materials.map((m) => (
                <option key={m.id} value={m.id} disabled={!m.readable}>
                  {m.title}
                  {m.reason ? ` (${m.reason})` : ""}
                </option>
              ))}
            </select>
            <FieldError messages={state.fieldErrors?.["resourceId"]} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="multipleChoice">Jumlah pilihan ganda</Label>
            <Input id="multipleChoice" name="multipleChoice" type="number" min={0} max={30} defaultValue={10} />
            <FieldError messages={state.fieldErrors?.["multipleChoice"]} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="points">Bobot per pilihan ganda</Label>
            <Input id="points" name="points" type="number" min={0.5} step={0.5} max={100} defaultValue={1} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="essay">Jumlah uraian</Label>
            <Input id="essay" name="essay" type="number" min={0} max={10} defaultValue={2} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="essayPoints">Bobot per uraian</Label>
            <Input id="essayPoints" name="essayPoints" type="number" min={0.5} step={0.5} max={100} defaultValue={10} />
          </div>
          <div className="flex flex-col gap-2 md:col-span-4">
            <Label htmlFor="engine">Penyusun soal</Label>
            <select id="engine" name="engine" className={SELECT_CLASS} defaultValue="mandiri">
              <option value="mandiri">Agen mandiri saja (tanpa layanan AI luar)</option>
              <option value="auto">Gemini, beralih ke agen mandiri bila gagal</option>
            </select>
            <p className="text-xs text-muted-foreground">
              Mandiri langsung memakai pola teks materi dan sinyal soal yang Anda pertahankan atau hapus, tanpa token AI. Gemini hanya dicoba bila Anda memilihnya.
            </p>
          </div>
          <div className="flex flex-col gap-2 md:col-span-4">
            <Label htmlFor="instruction">Arahan tambahan (opsional)</Label>
            <Textarea
              id="instruction"
              name="instruction"
              rows={2}
              placeholder="mis. fokus pada bab 2, tingkat kesulitan sedang, kaitkan dengan isu lokal"
            />
          </div>
          <label className="flex items-center gap-2 text-sm md:col-span-4">
            <input type="checkbox" name="adjustDuration" defaultChecked className="size-4" />
            Sesuaikan waktu pengerjaan otomatis dengan jumlah soal
          </label>
        </div>
      )}
    </ActionForm>
  );
}

export function AddQuestionForm({ examId }: { examId: string }) {
  const [kind, setKind] = useState("pilihan_ganda");
  return (
    <ActionForm action={addQuestionAction} submitLabel="Tambah soal" submitVariant="outline">
      {(state) => (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <input type="hidden" name="examId" value={examId} />
          <div className="flex flex-col gap-2">
            <Label htmlFor="qkind">Jenis soal</Label>
            <select id="qkind" name="kind" value={kind} onChange={(e) => setKind(e.target.value)} className={SELECT_CLASS}>
              <option value="pilihan_ganda">Pilihan ganda</option>
              <option value="uraian">Uraian</option>
            </select>
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="qpoints">Bobot</Label>
            <Input id="qpoints" name="points" type="number" min={0.5} step={0.5} max={100} defaultValue={kind === "uraian" ? 10 : 1} />
          </div>
          {kind === "pilihan_ganda" ? (
            <div className="flex flex-col gap-2">
              <Label htmlFor="correctOption">Nomor jawaban benar</Label>
              <Input id="correctOption" name="correctOption" type="number" min={1} max={6} defaultValue={1} />
              <FieldError messages={state.fieldErrors?.["correctOption"]} />
            </div>
          ) : null}
          <div className="flex flex-col gap-2 md:col-span-3">
            <Label htmlFor="qprompt">Pertanyaan</Label>
            <Textarea id="qprompt" name="prompt" rows={3} required />
            <FieldError messages={state.fieldErrors?.["prompt"]} />
          </div>
          {kind === "pilihan_ganda" ? (
            <div className="flex flex-col gap-2 md:col-span-3">
              <Label htmlFor="qoptions">Pilihan jawaban (satu per baris)</Label>
              <Textarea id="qoptions" name="options" rows={4} />
              <FieldError messages={state.fieldErrors?.["options"]} />
            </div>
          ) : null}
          <div className="flex flex-col gap-2 md:col-span-3">
            <Label htmlFor="qguidance">{kind === "uraian" ? "Pedoman penskoran" : "Penjelasan jawaban (opsional)"}</Label>
            <Textarea id="qguidance" name="guidance" rows={2} />
          </div>
        </div>
      )}
    </ActionForm>
  );
}

export function DeleteQuestionButton({ examId, questionId }: { examId: string; questionId: string }) {
  return <InlineAction action={deleteQuestionAction} label="Hapus" variant="ghost" fields={{ examId, questionId }} />;
}

export function ExamStatusButton({ examId, status, label }: { examId: string; status: string; label: string }) {
  return (
    <InlineAction
      action={setExamStatusAction}
      label={label}
      variant={status === "archived" ? "ghost" : "outline"}
      fields={{ examId, status }}
    />
  );
}

export function CloseExpiredButton({ examId }: { examId: string }) {
  return (
    <InlineAction action={closeExpiredAction} label="Kumpulkan lembar yang lewat waktu" variant="outline" fields={{ examId }} />
  );
}

export function EssayGradeForm({
  examId,
  attemptId,
  essays,
}: {
  examId: string;
  attemptId: string;
  essays: { id: string; position: number; prompt: string; guidance: string; points: number; answer: string; score: number | null; feedback?: string }[];
}) {
  return (
    <ActionForm action={gradeEssayAction} submitLabel="Simpan skor uraian" submitVariant="outline">
      {() => (
        <div className="flex flex-col gap-4">
          <input type="hidden" name="examId" value={examId} />
          <input type="hidden" name="attemptId" value={attemptId} />
          {essays.map((e) => (
            <div key={e.id} className="flex flex-col gap-2 border-b border-border pb-4 last:border-b-0">
              <p className="text-sm font-medium">
                Soal {e.position}. {e.prompt}
              </p>
              <p className="whitespace-pre-wrap rounded-lg bg-surface-active/50 p-3 text-sm">
                {e.answer || <span className="text-muted-foreground">Tidak dijawab.</span>}
              </p>
              {e.guidance ? <p className="text-xs text-muted-foreground">Pedoman: {e.guidance}</p> : null}
              {e.feedback ? <p className="text-xs">Catatan agen pemeriksa: {e.feedback}</p> : null}
              <div className="flex items-center gap-2">
                <Label htmlFor={`score_${attemptId}_${e.id}`}>Skor (0–{e.points})</Label>
                <Input
                  id={`score_${attemptId}_${e.id}`}
                  name={`score_${e.id}`}
                  type="number"
                  min={0}
                  max={e.points}
                  step={0.5}
                  defaultValue={e.score ?? ""}
                  className="w-24"
                />
              </div>
            </div>
          ))}
        </div>
      )}
    </ActionForm>
  );
}
