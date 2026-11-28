/** @format */

"use client";

import { useState } from "react";

import { createExamAction, updateExamSettingsAction } from "@/actions/learning/exams";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ActionForm, FieldError } from "@/features/administration/components/action-form";

const SELECT_CLASS =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

function toLocalInput(iso: string | undefined): string {
  if (!iso) return "";
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Jam diisi dalam zona waktu perangkat dosen lalu dikirim sebagai ISO (UTC). */
function DateTimeField({
  id,
  name,
  label,
  defaultIso,
}: {
  id: string;
  name: string;
  label: string;
  defaultIso?: string | undefined;
}) {
  const [local, setLocal] = useState(() => toLocalInput(defaultIso));
  const iso = local ? new Date(local).toISOString() : "";
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{label}</Label>
      <Input id={id} type="datetime-local" value={local} onChange={(e) => setLocal(e.target.value)} required />
      <input type="hidden" name={name} value={iso} />
    </div>
  );
}

export interface ExamSettingsValues {
  examId: string;
  title: string;
  kind: string;
  instructions: string;
  opensAt: string;
  closesAt: string;
  durationMinutes: number;
  penaltyMinutes: number;
}

export function ExamSettingsForm({ classId, values }: { classId: string; values?: ExamSettingsValues }) {
  return (
    <ActionForm
      action={values ? updateExamSettingsAction : createExamAction}
      submitLabel={values ? "Simpan pengaturan" : "Buat sesi"}
    >
      {(state) => (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          <input type="hidden" name="classId" value={classId} />
          {values ? <input type="hidden" name="examId" value={values.examId} /> : null}
          <div className="flex flex-col gap-2">
            <Label htmlFor="title">Judul</Label>
            <Input id="title" name="title" defaultValue={values?.title} placeholder="mis. Ujian Tengah Semester" required />
            <FieldError messages={state.fieldErrors?.["title"]} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="kind">Jenis</Label>
            <select id="kind" name="kind" defaultValue={values?.kind ?? "tugas"} className={SELECT_CLASS}>
              <option value="tugas">Tugas</option>
              <option value="ujian">Ujian</option>
            </select>
          </div>
          <DateTimeField id="opensAtLocal" name="opensAt" label="Sesi dibuka" defaultIso={values?.opensAt} />
          <div className="flex flex-col gap-2">
            <DateTimeField id="closesAtLocal" name="closesAt" label="Sesi ditutup" defaultIso={values?.closesAt} />
            <FieldError messages={state.fieldErrors?.["closesAt"]} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="durationMinutes">Waktu pengerjaan (menit)</Label>
            <Input
              id="durationMinutes"
              name="durationMinutes"
              type="number"
              min={1}
              max={600}
              defaultValue={values?.durationMinutes ?? 30}
              required
            />
            <p className="text-xs text-muted-foreground">
              Dihitung sejak mahasiswa menekan Mulai, tetapi tidak melewati jam tutup sesi. Usulan otomatis: 1,5 menit
              per soal pilihan ganda dan 6 menit per soal uraian.
            </p>
            <FieldError messages={state.fieldErrors?.["durationMinutes"]} />
          </div>
          <div className="flex flex-col gap-2">
            <Label htmlFor="penaltyMinutes">Potongan waktu tiap keluar halaman (menit)</Label>
            <Input
              id="penaltyMinutes"
              name="penaltyMinutes"
              type="number"
              min={0}
              max={60}
              defaultValue={values?.penaltyMinutes ?? 2}
              required
            />
            <p className="text-xs text-muted-foreground">Bila waktu habis, jawaban dikumpulkan otomatis.</p>
          </div>
          <div className="flex flex-col gap-2 md:col-span-2">
            <Label htmlFor="instructions">Petunjuk untuk mahasiswa</Label>
            <Textarea id="instructions" name="instructions" rows={3} defaultValue={values?.instructions} />
          </div>
        </div>
      )}
    </ActionForm>
  );
}

export function LocalDateTime({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} suppressHydrationWarning>
      {new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" })}
    </time>
  );
}
