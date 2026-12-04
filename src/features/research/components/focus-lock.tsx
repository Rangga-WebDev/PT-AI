/** @format */

"use client";

import { useEffect, useState, type ReactNode } from "react";

import { Button } from "@/components/ui/button";

/**
 * Mode fokus saat mengerjakan: layar penuh, salin/tempel/klik kanan diblokir,
 * peringatan saat menutup tab, dan isian ditutup setiap kali mahasiswa
 * berpindah tab/jendela sampai ia kembali ke layar penuh.
 * Browser tidak mengizinkan situs mencegah Alt+Tab atau membuka tab baru;
 * yang dapat dilakukan adalah mendeteksi lalu mengunci isian.
 */
export function FocusLock({ active = true, children }: { active?: boolean; children: ReactNode }) {
  const [started, setStarted] = useState(false);
  const [away, setAway] = useState(false);
  const [leaves, setLeaves] = useState(0);

  useEffect(() => {
    if (!active || !started) return;
    const leave = () => {
      setAway((was) => {
        if (!was) setLeaves((n) => n + 1);
        return true;
      });
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") leave();
    };
    const onFullscreen = () => {
      if (document.fullscreenEnabled && !document.fullscreenElement) leave();
    };
    const block = (e: Event) => e.preventDefault();
    const onKey = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && ["c", "v", "x", "p", "s", "u", "n", "t"].includes(key)) e.preventDefault();
      if (key === "f12") e.preventDefault();
    };
    const onBeforeUnload = (e: BeforeUnloadEvent) => e.preventDefault();
    document.addEventListener("visibilitychange", onVisibility);
    document.addEventListener("fullscreenchange", onFullscreen);
    window.addEventListener("blur", leave);
    document.addEventListener("copy", block);
    document.addEventListener("cut", block);
    document.addEventListener("paste", block);
    document.addEventListener("contextmenu", block);
    document.addEventListener("keydown", onKey);
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      document.removeEventListener("fullscreenchange", onFullscreen);
      window.removeEventListener("blur", leave);
      document.removeEventListener("copy", block);
      document.removeEventListener("cut", block);
      document.removeEventListener("paste", block);
      document.removeEventListener("contextmenu", block);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("beforeunload", onBeforeUnload);
    };
  }, [active, started]);

  useEffect(() => {
    if (!active && document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
  }, [active]);

  useEffect(
    () => () => {
      if (document.fullscreenElement) void document.exitFullscreen().catch(() => undefined);
    },
    [],
  );

  async function enter() {
    if (document.fullscreenEnabled && !document.fullscreenElement) {
      try {
        await document.documentElement.requestFullscreen();
      } catch {
        // Beberapa browser seluler menolak; isian tetap diawasi lewat perpindahan tab.
      }
    }
    setStarted(true);
    setAway(false);
  }

  if (!active) return <>{children}</>;

  if (!started) {
    return (
      <div className="flex flex-col items-start gap-4 border-y border-border py-8">
        <h2 className="font-heading text-h4 font-semibold">Mode fokus</h2>
        <ul className="list-disc pl-5 text-sm text-muted-foreground">
          <li>Halaman dibuka dalam layar penuh.</li>
          <li>Jangan pindah tab, membuka jendela lain, atau keluar dari layar penuh. Jika itu terjadi, isian langsung dikunci sampai Anda kembali.</li>
          <li>Salin, tempel, dan klik kanan dinonaktifkan.</li>
          <li>Jawaban yang sudah diketik tidak hilang.</li>
        </ul>
        <Button type="button" onClick={enter}>Mulai mengerjakan</Button>
      </div>
    );
  }

  return (
    <div className="relative select-none">
      {leaves > 0 ? (
        <p role="status" className="mb-4 text-sm text-destructive">
          Anda tercatat keluar dari halaman {leaves} kali.
        </p>
      ) : null}
      <div aria-hidden={away} inert={away} className={away ? "invisible" : undefined}>
        {children}
      </div>
      {away ? (
        <div role="alertdialog" aria-modal="true" aria-labelledby="focus-lock-title" className="fixed inset-0 z-50 flex items-center justify-center bg-background p-6">
          <div className="flex max-w-md flex-col items-start gap-4">
            <h2 id="focus-lock-title" className="font-heading text-h4 font-semibold">Isian dikunci</h2>
            <p className="text-sm text-muted-foreground">
              Anda meninggalkan halaman atau keluar dari layar penuh. Kembali untuk melanjutkan; jawaban Anda tetap tersimpan di halaman ini.
            </p>
            <Button type="button" onClick={enter}>Kembali mengerjakan</Button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
