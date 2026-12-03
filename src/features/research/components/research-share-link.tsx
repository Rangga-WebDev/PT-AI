/** @format */
"use client";

import { useId, useRef, useState, useSyncExternalStore } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type ResearchShareDestination =
  | { kind: "critical-thinking-test" }
  | { kind: "student-research-forms" }
  | { kind: "research-form"; audience: "student" | "lecturer"; formId: string };

// Keep the server and initial hydration markup relative. Never reuse the
// current page URL, which may contain admin routes, query parameters or hashes.
const subscribe = () => () => {};
const getOrigin = () => window.location.origin;
const getServerOrigin = () => "";

export function ResearchShareLink({ label, destination }: {
  label: string;
  destination: ResearchShareDestination;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const origin = useSyncExternalStore(subscribe, getOrigin, getServerOrigin);
  const [status, setStatus] = useState<"idle" | "copying" | "copied" | "error">("idle");
  const path = destination.kind === "critical-thinking-test"
    ? "/app/student/critical-thinking-test"
    : destination.kind === "student-research-forms"
      ? "/app/student/research-forms"
      : `/app/${destination.audience}/research-forms/${encodeURIComponent(destination.formId)}`;

  async function copyLink() {
    // Derive the origin inside the gesture too: copying must never depend on
    // the post-hydration render having completed.
    const url = `${window.location.origin}${path}`;
    setStatus("copying");
    try {
      await navigator.clipboard.writeText(url);
      setStatus("copied");
    } catch {
      setStatus("error");
      input.current?.focus();
      input.current?.select();
    }
  }

  return <div className="min-w-0 space-y-2">
    <Label htmlFor={id}>{label}</Label>
    <div className="flex flex-col gap-2 sm:flex-row">
      <Input
        ref={input}
        id={id}
        type="text"
        readOnly
        value={`${origin}${path}`}
        onFocus={(event) => event.currentTarget.select()}
        aria-describedby={`${id}-status`}
        className="h-11 font-mono text-sm"
      />
      <Button type="button" variant="outline" onClick={copyLink} disabled={status === "copying"} aria-label={`Salin tautan: ${label}`}>
        {status === "copying" ? "Menyalin…" : "Salin tautan"}
      </Button>
    </div>
    <p id={`${id}-status`} role="status" className="text-xs text-muted-foreground">
      {status === "error"
        ? "Penyalinan otomatis gagal. Pilih tautan di atas dan salin secara manual."
        : status === "copied" ? "Tautan disalin." : "Tautan dapat dipilih untuk disalin secara manual."}
    </p>
  </div>;
}

export function ResearchShareNotice() {
  return <p className="max-w-3xl text-sm text-muted-foreground">
    Penerima harus masuk dengan akun sendiri sesuai perannya; akses tetap mengikuti institusi akun.
    Tautan tidak membagikan akun, kredensial, atau jawaban, dan tidak mendaftarkan penerima ke kelas.
  </p>;
}