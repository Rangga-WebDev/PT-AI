/** @format */

"use client";

import Link from "next/link";
import { useId, useState } from "react";

import { buttonVariants } from "@/components/ui/button";
import { lecturerAgentLinks, type ProviderMode } from "@/lib/agents/catalog";

export type AgentClassOption = { id: string; name: string; courseName: string };

/** Always rendered, including when a lecturer has no classes or Gemini is absent. */
export function LecturerAgentLauncher({ classes, mode, selectedClassId }: {
  classes: AgentClassOption[];
  mode: ProviderMode;
  selectedClassId?: string;
}) {
  const id = useId();
  const [selected, setSelected] = useState(selectedClassId ?? classes[0]?.id ?? "");
  const current = classes.find((item) => item.id === selected) ?? null;
  const links = lecturerAgentLinks(current?.id ?? null);
  return (
    <section aria-labelledby={`${id}-heading`} className="flex min-w-0 flex-col gap-4 border-y border-border py-6">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id={`${id}-heading`} className="font-heading text-h3 font-semibold">Agen AI dosen</h2>
        <Link href="/app/lecturer/agents" className="text-sm underline underline-offset-4">Buka pusat agen</Link>
      </div>
      <p className="max-w-prose text-sm text-muted-foreground">
        Semua pintasan tersedia di sini tanpa mengubah letak tombol lama. Pilih kelas yang Anda ampu untuk mulai.
        Alat mandiri dapat mengolah teks tanpa Gemini; menyimpan atau memuat data kelas tetap memerlukan koneksi aplikasi.
      </p>
      <p role="status" className="text-sm">
        {mode === "simulation" ? "Penyedia AI dalam mode simulasi pengujian; bukan hasil Gemini sungguhan."
          : mode === "external" ? "Gemini dikonfigurasi. Koneksi dan kuotanya belum diuji; gunakan mode mandiri bila diperlukan."
            : mode === "mandiri" ? "Mandiri — tanpa API AI eksternal. Gemini tidak dipanggil pada mode ini."
              : "Gemini belum dikonfigurasi. Mandiri — tanpa API AI eksternal: ekstraksi, templat, dan checklist tetap tersedia; bukan model terlatih."}
      </p>
      {classes.length ? (
        <div className="flex max-w-xl flex-col gap-2">
          <label htmlFor={`${id}-class`} className="text-sm font-medium">Kelas untuk agen</label>
          <select id={`${id}-class`} value={current?.id ?? ""} onChange={(event) => setSelected(event.target.value)}
            className="min-h-11 w-full rounded-lg border border-input bg-card px-3 text-sm">
            {classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.courseName}</option>)}
          </select>
        </div>
      ) : <p className="text-sm">Belum ada kelas yang diampu. <Link href="/app/lecturer/classes" className="underline">Buat atau buka kelas</Link> untuk menggunakan alat berbasis materi.</p>}
      <ul className="divide-y divide-border">
        {links.map((item) => (
          <li key={item.label} className="flex flex-col gap-3 py-4 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1">
              <h3 className="font-semibold">{item.label}</h3>
              <p className="max-w-2xl text-sm text-muted-foreground">{item.description}</p>
              <p className="text-xs text-muted-foreground">{item.mode}</p>
            </div>
            <div className="flex shrink-0 flex-col items-start gap-2 sm:items-end">
              <Link href={item.href} aria-label={`Buka ${item.label}`} className={buttonVariants({ variant: "outline", size: "sm" })}>Buka</Link>
              {item.secondary && <Link href={item.secondary.href} className="text-sm underline underline-offset-4">{item.secondary.label}</Link>}
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}