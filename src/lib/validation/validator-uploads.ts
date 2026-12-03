/** @format */

import { z } from "zod";

export const VALIDATOR_MAX_BYTES = 3 * 1024 * 1024;
// Below Vercel's 4.5 MB request ceiling, including multipart headers + metadata.
export const VALIDATOR_MAX_REQUEST_BYTES = VALIDATOR_MAX_BYTES + 64 * 1024;
export const VALIDATOR_UPLOAD_NOTICE = "Unggahan dokumen, isi belum diverifikasi.";
export const VALIDATOR_FILE_TYPES = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
} as const;
export const VALIDATOR_FILE_ACCEPT = Object.keys(VALIDATOR_FILE_TYPES)
  .map((extension) => `.${extension}`)
  .join(",");

const text = (label: string, min = 2, max = 200) =>
  z.string().trim().min(min, `${label} minimal ${min} karakter.`)
    .max(max, `${label} maksimal ${max} karakter.`)
    .refine((value) => !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value), "Karakter kendali tidak diizinkan.");

export const validatorUploadSchema = z.object({
  document_title: text("Judul dokumen", 3),
  instrument_name: text("Nama instrumen"),
  expert_name: text("Nama ahli/validator"),
  expert_institution: text("Institusi ahli/validator"),
  document_date: z.iso.date("Tanggal dokumen tidak valid."),
  description: text("Deskripsi", 3, 2000),
  home_university: z.union([z.literal(""), text("Asal universitas", 1)])
    .transform((value) => value || null),
}).strict();

export function validatorStoragePath(organizationId: string, uploaderId: string, id: string): string {
  // Only identifiers generated/read on the server may be used here.
  for (const value of [organizationId, uploaderId, id]) z.uuid().parse(value);
  return `${organizationId}/${uploaderId}/${id}`;
}