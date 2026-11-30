/** @format */

"use client";

import { useState } from "react";
import Link from "next/link";

import { runGradingAction } from "@/actions/assessment/run-grading";
import { Button } from "@/components/ui/button";
import type { ClassGradingCursors } from "@/server/exams/auto-grade";

export function RunGradingPanel({classId}: {classId:string}) {
  const [acknowledged, setAcknowledged] = useState(false);
  const [busy, setBusy] = useState(false);
  const [cursors, setCursors] = useState<ClassGradingCursors>({});
  const [more, setMore] = useState(false);
  const [total, setTotal] = useState(0);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  async function run() {
    setBusy(true);setError("");
    try {
      const response = await runGradingAction({classId,acknowledged,cursors});
      if ("error" in response) {setError(response.error);return;}
      const {assessment, exams} = response.result;
      const saved = assessment.graded + (exams?.graded ?? 0);
      const examined = assessment.examined + (exams?.examined ?? 0);
      setTotal(previous => previous + saved);
      setMore(assessment.hasMore || Boolean(exams?.hasMore));
      setCursors({
        ...(assessment.nextCursor ? {assessmentAfterAttemptId:assessment.nextCursor} : {}),
        ...(exams?.nextCursor ? {examAfterAttemptId:exams.nextCursor} : cursors.examAfterAttemptId ? {examAfterAttemptId:cursors.examAfterAttemptId} : {}),
      });
      setMessage(`${examined} lembar diperiksa pada kelompok ini; ${saved} estimasi nilai baru berhasil disimpan. Nilai lama tidak ditimpa.`);
      if (!response.result.ok) setError("Sebagian pemrosesan gagal. Jumlah di atas hanya nilai yang terkonfirmasi tersimpan. Coba kelompok berikutnya atau tinjau secara manual.");
    } catch { setError("Koneksi terputus. Periksa rekap sebelum mencoba lagi; permintaan ulang tidak menimpa nilai dosen."); }
    finally {setBusy(false);}
  }
  return <section aria-labelledby="penilaian" className="space-y-3 border-t border-border pt-6">
    <h2 id="penilaian" className="scroll-mt-24 font-heading text-h3 font-semibold">Proses nilai kelas</h2>
    <p className="max-w-prose text-sm text-muted-foreground">Tanpa Gemini. Satu proses memeriksa maksimal 50 respons PINTARA dan 50 lembar tugas/ujian. Hanya jawaban terkumpul pada kelas yang Anda ampu; hasil heuristik dapat keliru dan bukan AI yang telah dilatih untuk menilai.</p>
    <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={acknowledged} onChange={e=>setAcknowledged(e.target.checked)} className="mt-1" />Saya memahami ini akan menyimpan estimasi nilai dan akan meninjau hasilnya.</label>
    <div className="flex flex-wrap items-center gap-4">
      <Button type="button" onClick={run} disabled={busy||!acknowledged}>{busy?"Memproses…":more?"Proses kelompok berikutnya":"Proses jawaban belum dinilai"}</Button>
      <Link href={`/app/lecturer/classes/${classId}/grades`} className="text-sm underline underline-offset-4">Lihat rekap nilai</Link>
    </div>
    <p role="status" className="text-sm">{message}{message ? ` Total tersimpan dalam sesi ini: ${total}.` : ""}{more ? " Masih mungkin ada lembar berikutnya; lanjutkan proses." : ""}</p>
    {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
  </section>;
}