/** @format */

import { downloadValidatorDocument } from "@/server/services/validator-uploads";
import { validatorAttachmentDisposition, validatorErrorResponse, VALIDATOR_PRIVATE_HEADERS } from "@/server/services/validator-upload-http";

export const runtime = "nodejs";

export async function GET(_request: Request, context: { params: Promise<{ uploadId: string }> }) {
  try {
    const { uploadId } = await context.params;
    const document = await downloadValidatorDocument(uploadId);
    return new Response(document.blob, { headers: {
      ...VALIDATOR_PRIVATE_HEADERS,
      "Content-Type": document.mime,
      "Content-Length": String(document.blob.size),
      "Content-Disposition": validatorAttachmentDisposition(document.filename),
      "Content-Security-Policy": "sandbox; default-src 'none'",
    } });
  } catch (error) {
    return validatorErrorResponse(error);
  }
}