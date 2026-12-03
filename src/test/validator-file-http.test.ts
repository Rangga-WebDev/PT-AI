/** @format */
// @vitest-environment node

import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { validateValidatorFile } from "@/server/services/validator-file";
import { readValidatorMultipart, requireValidatorSameOrigin, validatorAttachmentDisposition } from "@/server/services/validator-upload-http";
import { VALIDATOR_MAX_BYTES, VALIDATOR_MAX_REQUEST_BYTES, validatorStoragePath, validatorUploadSchema } from "@/lib/validation/validator-uploads";

const PDF = Buffer.from("%PDF-1.7\n%%EOF");
const metadata = {
  document_title: "Hasil validasi instrumen", instrument_name: "Lembar A",
  expert_name: "Dr. Validator", expert_institution: "Universitas Ahli",
  document_date: "2026-12-02", description: "Dokumen hasil yang diterima.", home_university: "",
};

// Construct small OOXML containers entirely in memory. No archive extraction.
function office(extension: "docx" | "xlsx", contentTypes?: string, extra?: string) {
  const type = extension === "docx" ? "wordprocessingml.document" : "spreadsheetml.sheet";
  const entries = [
    ["[Content_Types].xml", contentTypes ?? `<Types><Override ContentType="application/vnd.openxmlformats-officedocument.${type}.main+xml" /></Types>`],
    ["_rels/.rels", "<Relationships/>"],
    [extension === "docx" ? "word/document.xml" : "xl/workbook.xml", "<document/>"],
    ...(extra ? [[extra, "payload"]] : []),
  ];
  const locals: Buffer[] = []; const directories: Buffer[] = []; let position = 0;
  for (const [name = "", text = ""] of entries) {
    const filename = Buffer.from(name); const content = Buffer.from(text);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50); local.writeUInt16LE(20, 4);
    local.writeUInt32LE(content.length, 18); local.writeUInt32LE(content.length, 22); local.writeUInt16LE(filename.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50); central.writeUInt16LE(20, 6);
    central.writeUInt32LE(content.length, 20); central.writeUInt32LE(content.length, 24);
    central.writeUInt16LE(filename.length, 28); central.writeUInt32LE(position, 42);
    locals.push(local, filename, content); directories.push(central, filename);
    position += local.length + filename.length + content.length;
  }
  const directory = Buffer.concat(directories); const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12); end.writeUInt32LE(position, 16);
  return Buffer.concat([...locals, directory, end]);
}

describe("validator metadata and immutable path", () => {
  it("keeps self-reported university separate and rejects forged account fields", () => {
    expect(validatorUploadSchema.parse(metadata).home_university).toBeNull();
    expect(validatorUploadSchema.safeParse({ ...metadata, uploader_id: "spoof" }).success).toBe(false);
    expect(validatorUploadSchema.safeParse({ ...metadata, document_date: "2026-02-30" }).success).toBe(false);
    expect(validatorUploadSchema.safeParse({ ...metadata, description: "" }).success).toBe(false);
  });
  it("accepts UUIDs only, never filenames or traversal", () => {
    const id = "10000000-0000-4000-8000-000000000001";
    expect(validatorStoragePath(id, id, id)).toBe(`${id}/${id}/${id}`);
    expect(() => validatorStoragePath(id, id, "../elsewhere")).toThrow();
  });
});

describe("file format and byte limits", () => {
  it.each([
    { name: "hasil.PDF", type: "application/pdf", bytes: PDF },
    { name: "hasil.png", type: "image/png", bytes: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]) },
    { name: "hasil.jpeg", type: "image/jpeg", bytes: Buffer.from([255, 216, 255, 224]) },
    { name: "hasil.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: office("docx") },
    { name: "hasil.xlsx", type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", bytes: office("xlsx") },
  ])("accepts matching $name", (file) => expect(validateValidatorFile(file).mime).toBe(file.type));

  it.each([
    { name: "bad.exe", type: "application/pdf", bytes: PDF },
    { name: "bad.html", type: "text/html", bytes: Buffer.from("<html>") },
    { name: "bad.pdf", type: "application/pdf", bytes: Buffer.from("<html>bad</html>") },
    { name: "bad.pdf", type: "image/png", bytes: PDF },
    { name: "bad.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: office("xlsx") },
    { name: "bad.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: Buffer.from([80, 75, 3, 4]) },
    { name: "bad.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: office("docx", undefined, "word/vbaProject.bin") },
    { name: "bad.docx", type: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", bytes: office("docx", "macroEnabled") },
    { name: "empty.pdf", type: "application/pdf", bytes: Buffer.alloc(0) },
  ])("rejects mismatch/unsafe container $name", (file) => expect(() => validateValidatorFile(file)).toThrow());

  it("accepts exactly 3 MiB and rejects one byte over", () => {
    const bytes = Buffer.alloc(VALIDATOR_MAX_BYTES + 1); PDF.copy(bytes);
    expect(() => validateValidatorFile({ name: "a.pdf", type: "application/pdf", bytes: bytes.subarray(0, VALIDATOR_MAX_BYTES) })).not.toThrow();
    expect(() => validateValidatorFile({ name: "a.pdf", type: "application/pdf", bytes })).toThrow(/3 MiB/);
  });
});

describe("bounded multipart and attachment headers", () => {
  it("parses a real multipart upload with absent content-length", async () => {
    const form = new FormData(); form.set("file", new File([PDF], "hasil.pdf", { type: "application/pdf" }));
    const parsed = await readValidatorMultipart(new Request("https://example.test/api/validator-uploads", { method: "POST", body: form }));
    expect((parsed.get("file") as File).name).toBe("hasil.pdf");
  });
  it.each([undefined, "1"])("enforces actual bytes with content-length %s", async (declared) => {
    let reads = 0; const cancel = vi.fn();
    const stream = new ReadableStream({ pull(controller) { reads++; controller.enqueue(new Uint8Array(1024 * 1024)); }, cancel });
    const request = new Request("https://example.test", {
      method: "POST", body: stream, duplex: "half",
      headers: { "content-type": "multipart/form-data; boundary=x", ...(declared ? { "content-length": declared } : {}) },
    } as RequestInit);
    await expect(readValidatorMultipart(request)).rejects.toMatchObject({ status: 413 });
    expect(cancel).toHaveBeenCalled(); expect(reads).toBeLessThan(7);
  });
  it("rejects declared overflow without reading body", async () => {
    const request = new Request("https://example.test", { method: "POST", headers: { "content-type": "multipart/form-data; boundary=x", "content-length": String(VALIDATOR_MAX_REQUEST_BYTES + 1) } });
    await expect(readValidatorMultipart(request)).rejects.toMatchObject({ status: 413 });
  });
  it.each([null, "https://evil.test", "null"])("rejects absent/cross-site origin %s", (origin) => {
    expect(() => requireValidatorSameOrigin(new Request("https://example.test", { headers: origin ? { origin } : {} }))).toThrow();
  });
  it("accepts same-origin browser requests", () => {
    expect(() => requireValidatorSameOrigin(new Request("https://example.test", { headers: { origin: "https://example.test" } }))).not.toThrow();
  });
  it("uses the incoming Host when Next constructs an internal URL", () => {
    expect(() => requireValidatorSameOrigin(new Request("https://localhost:3000", {
      headers: { host: "app.example.test", origin: "https://app.example.test" },
    }))).not.toThrow();
    expect(() => requireValidatorSameOrigin(new Request("https://localhost:3000", {
      headers: { host: "app.example.test", origin: "https://evil.test", "x-forwarded-host": "evil.test" },
    }))).toThrow();
  });
  it("encodes filenames without header injection and forces attachment", () => {
    const value = validatorAttachmentDisposition('hasil"\r\n-é.pdf');
    expect(value).toMatch(/^attachment;/); expect(value).not.toContain("\r"); expect(value).not.toContain("\n");
    expect(value).toContain("%C3%A9.pdf");
  });
});