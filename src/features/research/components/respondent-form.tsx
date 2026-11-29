/** @format */

"use client";

import { useState } from "react";

import { loadSheetAnswers, setOpenTestSetAction } from "@/actions/research/respondents";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/features/administration/components/action-form";

export function OpenTestSetForm({ openSet }: { openSet: "A" | "B" | "AB" | null }) {
  return (
    <ActionForm action={setOpenTestSetAction} submitLabel="Simpan status tes">
      {() => (
        <div className="flex max-w-md flex-col gap-2">
          <Label htmlFor="openSet">Perangkat yang dikerjakan mahasiswa</Label>
          <select
            id="openSet"
            name="openSet"
            defaultValue={openSet ?? ""}
            className="h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm"
          >
            <option value="">Ditutup</option>
            <option value="A">Perangkat A — Pratest</option>
            <option value="B">Perangkat B — Pascates</option>
            <option value="AB">Uji coba terbatas — Perangkat A dan B (urutan dipertukarkan separuh peserta)</option>
          </select>
        </div>
      )}
    </ActionForm>
  );
}

/**
 * Penilai memuat jawaban lewat kode lembar; hasilnya diteruskan ke formulir
 * skor (perangkat, kelompok, kode, jawaban per butir) tanpa identitas.
 */
export function SheetCodeLoader({
  codes,
  onLoaded,
}: {
  codes: { sheetCode: string; testSet: string }[];
  onLoaded: (v: { code: string; testSet: "A" | "B"; group: string | null; answers: Record<string, string> }) => void;
}) {
  const [code, setCode] = useState("");
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    const r = await loadSheetAnswers(code);
    setBusy(false);
    if (!r.ok) return setMsg(r.error);
    setMsg(`Jawaban lembar ${code} dimuat; saran agen validator sudah mengisi centang.`);
    onLoaded({ code, testSet: r.testSet, group: r.group, answers: r.answers });
  }

  return (
    <div className="flex flex-col gap-2 border-y border-border py-4">
      <Label htmlFor="loadCode">Muat jawaban mahasiswa dari aplikasi (kode lembar)</Label>
      <div className="flex flex-wrap gap-2">
        <Input id="loadCode" list="ct-codes" value={code} onChange={(e) => setCode(e.target.value)} placeholder="mis. A-3F9C21" className="max-w-xs" />
        <datalist id="ct-codes">
          {codes.map((c) => (
            <option key={c.sheetCode} value={c.sheetCode} />
          ))}
        </datalist>
        <Button type="button" variant="outline" onClick={load} disabled={busy || !code.trim()}>
          {busy ? "Memuat…" : "Muat"}
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {msg || `${codes.length} lembar terkumpul. Penilai hanya melihat kode, bukan nama mahasiswa.`}
      </p>
    </div>
  );
}
