/** @format */

import "server-only";

import { AppError } from "@/lib/errors";
import { VALIDATOR_MAX_REQUEST_BYTES } from "@/lib/validation/validator-uploads";

export const VALIDATOR_PRIVATE_HEADERS = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Content-Type-Options": "nosniff",
};

export class ValidatorRequestError extends Error {
  constructor(readonly status: number, message: string) { super(message); }
}

export function validatorErrorResponse(error: unknown): Response {
  const status = error instanceof ValidatorRequestError ? error.status
    : error instanceof AppError ? ({ AUTHENTICATION: 401, AUTHORIZATION: 403, NOT_FOUND: 404, VALIDATION: 400 }[error.code as string] ?? 500)
    : 500;
  const message = error instanceof ValidatorRequestError ? error.message
    : error instanceof AppError ? error.publicMessage : "Permintaan gagal diproses. Silakan coba lagi.";
  return Response.json({ ok: false, error: message }, { status, headers: VALIDATOR_PRIVATE_HEADERS });
}

export function requireValidatorSameOrigin(request: Request): void {
  const origin = request.headers.get("origin");
  const expected = new URL(request.url);
  // Next's Node server can construct Request.url using its internal listening
  // hostname. Compare the browser's immutable Host header instead; do not trust
  // arbitrary forwarded-host headers or allowlisted origins from request input.
  const host = (request.headers.get("host") ?? expected.host).toLowerCase();
  let matches = false;
  try {
    const source = new URL(origin ?? "");
    matches = source.origin === origin && source.host === host
      && source.protocol === expected.protocol && /https?:/.test(source.protocol);
  } catch { /* Missing/opaque/malformed origins are rejected. */ }
  if (!matches || request.headers.get("sec-fetch-site") === "cross-site") {
    throw new ValidatorRequestError(403, "Permintaan harus berasal dari aplikasi yang sama.");
  }
}

/** The actual streamed body is bounded even when Content-Length lies/is absent.
 * Multipart parsing happens only after the cap has been enforced. */
export async function readValidatorMultipart(request: Request): Promise<FormData> {
  const contentType = request.headers.get("content-type") ?? "";
  if (!/^multipart\/form-data;\s*boundary=/i.test(contentType)) throw new ValidatorRequestError(415, "Gunakan formulir unggah berkas.");
  const declared = request.headers.get("content-length");
  if (declared !== null && (!/^\d+$/.test(declared) || Number(declared) > VALIDATOR_MAX_REQUEST_BYTES)) {
    throw new ValidatorRequestError(413, "Permintaan terlalu besar. Batas berkas 3 MiB.");
  }
  if (!request.body) throw new ValidatorRequestError(400, "Berkas belum dipilih.");
  const reader = request.body.getReader();
  const chunks: Uint8Array<ArrayBuffer>[] = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > VALIDATOR_MAX_REQUEST_BYTES) {
        await reader.cancel();
        throw new ValidatorRequestError(413, "Permintaan terlalu besar. Batas berkas 3 MiB.");
      }
      chunks.push(new Uint8Array(value));
    }
    return await new Response(new Blob(chunks), { headers: { "Content-Type": contentType } }).formData();
  } catch (error) {
    if (error instanceof ValidatorRequestError) throw error;
    throw new ValidatorRequestError(400, "Formulir unggahan tidak dapat dibaca.");
  } finally {
    reader.releaseLock();
  }
}

export function validatorAttachmentDisposition(filename: string): string {
  const ascii = filename.replace(/[^a-zA-Z0-9._ -]/g, "_");
  const encoded = encodeURIComponent(filename).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`);
  return `attachment; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}