/** @format */

import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { VALIDATOR_UPLOAD_NOTICE } from "@/lib/validation/validator-uploads";
import type { ValidatorUploadView } from "@/server/services/validator-uploads";

export function ValidatorUploadList({ rows, page, hasNext, scope }: {
  rows: ValidatorUploadView[]; page: number; hasNext: boolean; scope: "admin" | "lecturer";
}) {
  const path = `/app/${scope}/validator-uploads`;
  return (
    <div>
      {!rows.length && <p className="py-6 text-muted-foreground">Belum ada dokumen pada halaman ini.</p>}
      <ol className="divide-y divide-border border-y border-border">
        {rows.map((row) => (
          <li key={row.id} className="py-6">
            <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
              <div className="min-w-0 space-y-1">
                <h3 className="break-words font-heading text-h4 font-semibold">{row.document_title}</h3>
                <p className="break-words text-sm">{row.instrument_name} · {row.document_date}</p>
                <p className="break-words text-sm text-muted-foreground">Ahli pada dokumen: {row.expert_name} · {row.expert_institution}</p>
                {scope === "admin" && <p className="break-words text-sm">Pengunggah: {row.uploader_name} · {row.uploader_identifier}</p>}
                <p className="text-xs text-muted-foreground">{VALIDATOR_UPLOAD_NOTICE}</p>
              </div>
              {/* Plain anchor: no Next prefetch of private, audited attachments. */}
              <a href={`/api/validator-uploads/${row.id}/download`} className={buttonVariants({ variant: "outline", className: "w-full shrink-0 md:w-auto" })} aria-label={`Unduh dokumen ${row.document_title}`}>
                Unduh dokumen
              </a>
            </div>
            <details className="mt-3">
              <summary className="cursor-pointer py-3 text-sm font-medium">Metadata lengkap</summary>
              <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                {[
                  ["Deskripsi pengunggah", row.description],
                  ["Nama berkas", row.original_filename],
                  ["Ukuran / tipe", `${row.size_bytes.toLocaleString("id-ID")} byte · ${row.mime_type}`],
                  ["Nama akun saat unggah", row.uploader_name],
                  ["Identitas akun saat unggah", row.uploader_identifier],
                  ["ID profil pengunggah", row.uploader_id],
                  ["Organisasi akun saat unggah", row.account_organization_name],
                  ["ID organisasi akun", row.organization_id],
                  ["Asal universitas (pernyataan pengunggah)", row.home_university ?? "Tidak dinyatakan"],
                  ["Waktu unggah (WIB)", new Date(row.created_at).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" })],
                  ["ID unggahan", row.id],
                ].map(([label, value]) => (
                  <div key={label} className="min-w-0">
                    <dt className="text-muted-foreground">{label}</dt>
                    <dd className="mt-1 whitespace-pre-wrap break-words [overflow-wrap:anywhere]">{value}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </li>
        ))}
      </ol>
      <nav aria-label="Halaman unggahan validator" className="mt-5 flex flex-wrap items-center gap-4 text-sm">
        {page > 1 && <Link className={buttonVariants({ variant: "outline" })} href={`${path}?page=${page - 1}`}>Sebelumnya</Link>}
        <span>Halaman {page} · maksimal 50 dokumen per halaman</span>
        {hasNext && <Link className={buttonVariants({ variant: "outline" })} href={`${path}?page=${page + 1}`}>Berikutnya</Link>}
      </nav>
    </div>
  );
}