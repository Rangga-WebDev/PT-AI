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

export interface SourceMaterial {
  id: string;
  title: string;
  readable: boolean;
  reason?: string | undefined;
}

export function ExamSettingsForm({
  classId,
  values,
  materials,
}: {
  classId: string;
  values?: ExamSettingsValues | undefined;
  materials?: SourceMaterial[] | undefined;
}) {
  const [resourceId, setResourceId] = useState("");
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

          {!values && materials ? (
            <fieldset className="flex flex-col gap-4 border-t border-border pt-6 md:col-span-2">
              <legend className="mb-1 font-medium">Buat soal otomatis dari modul (AI)</legend>
              <p className="text-sm text-muted-foreground">
                Pilih modul yang sudah Anda unggah di Materi. Agen AI membaca isinya lalu menyusun soal pilihan ganda
                dan uraian, dicampur dalam urutan acak. Urutan soal dan pilihan jawaban juga diacak berbeda untuk setiap
                mahasiswa. Kosongkan bila ingin menulis soal sendiri.
              </p>
              <div className="flex flex-col gap-2">
                <Label htmlFor="resourceId">Modul sumber</Label>
                <select
                  id="resourceId"
                  name="resourceId"
                  value={resourceId}
                  onChange={(e) => setResourceId(e.target.value)}
                  className={SELECT_CLASS}
                >
                  <option value="">— Tanpa soal otomatis —</option>
                  {materials.map((m) => (
                    <option key={m.id} value={m.id} disabled={!m.readable}>
                      {m.title}
                      {m.reason ? ` (${m.reason})` : ""}
                    </option>
                  ))}
                </select>
                {materials.length === 0 ? (
                  <p className="text-xs text-muted-foreground">
                    Belum ada materi di kelas ini. Unggah modul (PDF berteks atau Word) di bagian Materi.
                  </p>
                ) : null}
                <FieldError messages={state.fieldErrors?.["resourceId"]} />
              </div>
              {resourceId ? (
                <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="multipleChoice">Pilihan ganda</Label>
                    <Input id="multipleChoice" name="multipleChoice" type="number" min={0} max={30} defaultValue={10} />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="points">Bobot per PG</Label>
                    <Input id="points" name="points" type="number" min={0.5} step={0.5} max={100} defaultValue={1} />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="essay">Uraian</Label>
                    <Input id="essay" name="essay" type="number" min={0} max={10} defaultValue={2} />
                  </div>
                  <div className="flex flex-col gap-2">
                    <Label htmlFor="essayPoints">Bobot per uraian</Label>
                    <Input id="essayPoints" name="essayPoints" type="number" min={0.5} step={0.5} max={100} defaultValue={10} />
                  </div>
                  <div className="col-span-2 flex flex-col gap-2 md:col-span-4">
                    <Label htmlFor="engine">Penyusun soal</Label>
                    <select id="engine" name="engine" className={SELECT_CLASS} defaultValue="mandiri">
                      <option value="mandiri">Agen mandiri saja (tanpa layanan AI luar)</option>
                      <option value="auto">Gemini, beralih ke agen mandiri bila gagal</option>
                    </select>
                  </div>
                  <div className="col-span-2 flex flex-col gap-2 md:col-span-4">
                    <Label htmlFor="instruction">Arahan tambahan (opsional)</Label>
                    <Textarea
                      id="instruction"
                      name="instruction"
                      rows={2}
                      placeholder="mis. fokus bab 2, tingkat kesulitan sedang, kaitkan dengan isu lokal"
                    />
                  </div>
                  <label className="col-span-2 flex items-center gap-2 text-sm md:col-span-4">
                    <input type="checkbox" name="adjustDuration" defaultChecked className="size-4" />
                    Sesuaikan waktu pengerjaan otomatis dengan jumlah soal
                  </label>
                </div>
              ) : null}
            </fieldset>
          ) : null}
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
