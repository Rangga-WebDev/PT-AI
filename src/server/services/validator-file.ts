/** @format */

import "server-only";

import { inflateRawSync } from "node:zlib";

import { ValidationError } from "@/lib/errors";
import { safeDisplayFilename } from "@/lib/validation/materials";
import { VALIDATOR_FILE_TYPES, VALIDATOR_MAX_BYTES } from "@/lib/validation/validator-uploads";

/** Inspect ZIP directory + bounded content-types XML, without extracting files.
 * Reject encrypted, ZIP64, macro-enabled and ambiguous archives. This checks
 * format, not document truthfulness or malware freedom. */
function isOfficeDocument(bytes: Uint8Array, extension: "docx" | "xlsx"): boolean {
  try {
    const data = Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    if (data.readUInt32LE(0) !== 0x04034b50) return false;
    let end = data.length - 22;
    for (; end >= Math.max(0, data.length - 65557); end--) {
      if (data.readUInt32LE(end) === 0x06054b50 && end + 22 + data.readUInt16LE(end + 20) === data.length) break;
    }
    if (end < 0 || data.readUInt32LE(end) !== 0x06054b50) return false;
    const count = data.readUInt16LE(end + 10);
    if (!count || count > 2048 || data.readUInt16LE(end + 4) || data.readUInt16LE(end + 6) || data.readUInt16LE(end + 8) !== count) return false;
    let offset = data.readUInt32LE(end + 16);
    const directoryEnd = offset + data.readUInt32LE(end + 12);
    if (directoryEnd !== end) return false;
    const names = new Set<string>();
    let contentTypes = "";
    for (let index = 0; index < count; index++) {
      if (offset + 46 > directoryEnd || data.readUInt32LE(offset) !== 0x02014b50) return false;
      const flags = data.readUInt16LE(offset + 8);
      const method = data.readUInt16LE(offset + 10);
      const compressed = data.readUInt32LE(offset + 20);
      const expanded = data.readUInt32LE(offset + 24);
      const nameLength = data.readUInt16LE(offset + 28);
      const name = data.subarray(offset + 46, offset + 46 + nameLength).toString("utf8");
      const local = data.readUInt32LE(offset + 42);
      if ((flags & 1) || ![0, 8].includes(method) || expanded > 32 * 1024 * 1024 || names.has(name) || /(^\/|\\|(^|\/)\.\.?(\/|$)|vbaProject|\.(exe|dll|html?|js)$)/i.test(name)) return false;
      if (local + 30 > data.length || data.readUInt32LE(local) !== 0x04034b50) return false;
      const localNameLength = data.readUInt16LE(local + 26);
      if (data.subarray(local + 30, local + 30 + localNameLength).toString("utf8") !== name) return false;
      const start = local + 30 + localNameLength + data.readUInt16LE(local + 28);
      if (start + compressed > data.readUInt32LE(end + 16)) return false;
      names.add(name);
      if (name === "[Content_Types].xml") {
        if (expanded > 65536) return false;
        const packed = data.subarray(start, start + compressed);
        const xml = method === 0 ? packed : inflateRawSync(packed, { maxOutputLength: 65536 });
        if (xml.length !== expanded) return false;
        contentTypes = xml.toString("utf8");
      }
      offset += 46 + nameLength + data.readUInt16LE(offset + 30) + data.readUInt16LE(offset + 32);
    }
    const main = extension === "docx" ? "word/document.xml" : "xl/workbook.xml";
    const type = extension === "docx" ? "wordprocessingml.document" : "spreadsheetml.sheet";
    return offset === directoryEnd && names.has(main) && names.has("_rels/.rels")
      && contentTypes.includes(`application/vnd.openxmlformats-officedocument.${type}.main+xml`)
      && !/macroEnabled|vbaProject|<!DOCTYPE|<!ENTITY/i.test(contentTypes);
  } catch {
    return false;
  }
}

export function validateValidatorFile(file: { name: string; type: string; bytes: Uint8Array }) {
  if (!file.bytes.length || file.bytes.length > VALIDATOR_MAX_BYTES) {
    throw new ValidationError("Berkas harus berisi data dan maksimal 3 MiB (3.145.728 byte).");
  }
  const filename = safeDisplayFilename(file.name);
  const extension = filename.split(".").pop()?.toLowerCase();
  if (!extension || !Object.hasOwn(VALIDATOR_FILE_TYPES, extension)) {
    throw new ValidationError("Gunakan berkas PDF, DOCX, XLSX, JPEG, atau PNG.");
  }
  const mime = VALIDATOR_FILE_TYPES[extension as keyof typeof VALIDATOR_FILE_TYPES];
  if (file.type !== mime) throw new ValidationError("Ekstensi dan tipe berkas tidak cocok.");
  const head = Buffer.from(file.bytes.subarray(0, 8));
  const matches = extension === "pdf" ? /^%PDF-[12]\.\d/.test(head.toString("ascii"))
    : extension === "png" ? head.equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
    : extension === "jpg" || extension === "jpeg" ? head.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
    : isOfficeDocument(file.bytes, extension as "docx" | "xlsx");
  if (!matches) throw new ValidationError("Isi berkas tidak cocok dengan format dokumen yang dipilih.");
  return { filename, mime };
}