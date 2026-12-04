/** @format */
"use client";

import { useActionState } from "react";

import { deleteStudentAccountAction, type FormState } from "@/actions/administration/accounts";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function DeleteStudentAccount({ profileId, name }: { profileId: string; name: string }) {
  const [state, action, pending] = useActionState<FormState, FormData>(deleteStudentAccountAction, {});
  if (state.ok) return <p className="text-sm text-muted-foreground" role="status">{state.message}</p>;
  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-destructive">Hapus akun</summary>
      <form action={action} className="mt-2 flex flex-col gap-2">
        <input type="hidden" name="profileId" value={profileId} />
        <p className="text-muted-foreground">
          Hapus akun {name}? Tindakan ini tidak dapat dibatalkan. Ketik <span className="font-mono">HAPUS</span> untuk mengonfirmasi.
        </p>
        <div className="flex gap-2">
          <Input name="confirm" aria-label={`Konfirmasi hapus akun ${name}`} autoComplete="off" className="max-w-32" />
          <Button type="submit" variant="danger" size="sm" disabled={pending}>
            {pending ? "Menghapus…" : "Hapus"}
          </Button>
        </div>
        {state.error && <p role="alert" className="text-destructive">{state.error}</p>}
      </form>
    </details>
  );
}
