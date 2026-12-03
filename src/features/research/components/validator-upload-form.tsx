/** @format */

"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { VALIDATOR_FILE_ACCEPT, VALIDATOR_MAX_BYTES, VALIDATOR_UPLOAD_NOTICE, validatorUploadSchema } from "@/lib/validation/validator-uploads";

const fields = [
  ["document_title", "Judul dokumen", "text", 3],
  ["instrument_name", "Nama / kode instrumen", "text", 2],
  ["expert_name", "Nama ahli / validator pada dokumen", "text", 2],
  ["expert_institution", "Institusi ahli / validator", "text", 2],
  ["document_date", "Tanggal pada dokumen", "date", 0],
] as const;

export function ValidatorUploadForm({ uploader }: {
  uploader: { name: string; identifier: string; id: string; organizationId: string };
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    const formElement = event.currentTarget;
    const body = new FormData(formElement);
    setError(""); setSuccess("");
    const file = body.get("file");
    if (!(file instanceof File) || !file.size || file.size > VALIDATOR_MAX_BYTES) {
      setError("Pilih berkas berisi data dengan ukuran maksimal 3 MiB.");
      return;
    }
    const parsed = validatorUploadSchema.safeParse(Object.fromEntries(
      Object.keys(validatorUploadSchema.shape).map((key) => [key, body.get(key)]),
    ));
    if (!parsed.success) { setError(parsed.error.issues[0]?.message ?? "Periksa metadata dokumen."); return; }
    setPending(true);
    try {
      // Route Handler: keep Next's global 1 MB Server Action limit unchanged.
      const response = await fetch("/api/validator-uploads", { method: "POST", body, credentials: "same-origin" });
      const result = await response.json() as { ok?: boolean; error?: string };
      if (!response.ok || !result.ok) {
        setError(result.error ?? "Unggahan gagal. Metadata tetap tersedia untuk dicoba kembali.");
        return;
      }
      formElement.reset();
      setSuccess(`Dokumen tersimpan. ${VALIDATOR_UPLOAD_NOTICE}`);
      router.replace("/app/lecturer/validator-uploads");
      router.refresh();
    } catch {
      setError("Koneksi terputus. Muat ulang daftar sebelum mencoba lagi untuk menghindari unggahan ganda.");
    } finally { setPending(false); }
  }

  return (
    <form onSubmit={submit} className="flex max-w-3xl flex-col gap-6" aria-busy={pending}>
      <div className="border-l-2 border-border pl-4 text-sm">
        <p className="font-medium">Diunggah oleh akun {uploader.name} · {uploader.identifier}</p>
        <p className="mt-1 text-muted-foreground">Identitas akun dan organisasi dicatat otomatis, terpisah dari nama ahli pada dokumen.</p>
        <details className="mt-2 text-muted-foreground">
          <summary className="cursor-pointer py-2">Identitas sistem pengunggah</summary>
          <p className="break-all">ID profil: {uploader.id}</p>
          <p className="break-all">ID organisasi akun: {uploader.organizationId}</p>
        </details>
      </div>
      <fieldset disabled={pending} className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-sm text-muted-foreground">Salin metadata sesuai dokumen yang telah diisi validator. Semua kolom wajib kecuali ditandai opsional.</legend>
        {fields.map(([name, label, type, minLength]) => (
          <div className="flex flex-col gap-2" key={name}>
            <Label htmlFor={`validator-${name}`}>{label}</Label>
            <Input id={`validator-${name}`} name={name} type={type} required maxLength={200} minLength={minLength} />
          </div>
        ))}
        <div className="flex flex-col gap-2">
          <Label htmlFor="validator-home">Asal universitas pengunggah (opsional)</Label>
          <Input id="validator-home" name="home_university" maxLength={200} aria-describedby="validator-home-help" />
          <p id="validator-home-help" className="text-xs text-muted-foreground">Pernyataan Anda sendiri; tidak mengganti organisasi akun dan bukan identitas ahli.</p>
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="validator-description">Deskripsi / konteks dokumen</Label>
          <Textarea id="validator-description" name="description" required minLength={3} maxLength={2000} rows={3} />
        </div>
        <div className="flex flex-col gap-2 sm:col-span-2">
          <Label htmlFor="validator-file">Dokumen hasil validator</Label>
          <Input id="validator-file" name="file" type="file" accept={VALIDATOR_FILE_ACCEPT} required aria-describedby="validator-file-help" />
          <p id="validator-file-help" className="text-sm text-muted-foreground">PDF, DOCX, XLSX, JPEG, atau PNG · maksimal 3 MiB (3.145.728 byte). Satu berkas per unggahan. Berkas tidak dapat ditimpa; unggah dokumen baru untuk koreksi.</p>
        </div>
      </fieldset>
      <p className="text-sm text-muted-foreground">{VALIDATOR_UPLOAD_NOTICE} Sistem tidak mengimpor nilai, menyimpulkan kelayakan, atau menyatakan bahwa dokumen membuktikan validasi. Dokumen dapat diunduh oleh Anda dan admin organisasi akun.</p>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      <p role="status" aria-live="polite" className="text-sm">{success}</p>
      <Button type="submit" disabled={pending} className="self-start">{pending ? "Menyimpan dokumen…" : "Unggah dokumen"}</Button>
    </form>
  );
}