/** @format */

import { validatorUploadSchema } from "@/lib/validation/validator-uploads";
import { consumeRateLimit, RATE_LIMIT_MESSAGE } from "@/server/services/rate-limit";
import { requireValidatorAccess, uploadValidatorDocument } from "@/server/services/validator-uploads";
import {
  readValidatorMultipart, requireValidatorSameOrigin, validatorErrorResponse,
  ValidatorRequestError, VALIDATOR_PRIVATE_HEADERS,
} from "@/server/services/validator-upload-http";

export const runtime = "nodejs";

export async function POST(request: Request) {
  try {
    await requireValidatorAccess("lecturer");
    requireValidatorSameOrigin(request);
    // Share existing upload quota without widening the global Server Action cap.
    if (!(await consumeRateLimit("material_upload"))) throw new ValidatorRequestError(429, RATE_LIMIT_MESSAGE.material_upload);
    const form = await readValidatorMultipart(request);
    const allowed = new Set(["file", ...Object.keys(validatorUploadSchema.shape)]);
    for (const key of form.keys()) {
      if (!allowed.has(key) || form.getAll(key).length !== 1) throw new ValidatorRequestError(400, "Field unggahan tidak valid atau berulang.");
    }
    const file = form.get("file");
    if (!(file instanceof File)) throw new ValidatorRequestError(400, "Berkas belum dipilih.");
    const fields = Object.fromEntries(Object.keys(validatorUploadSchema.shape).map((key) => [key, form.get(key) ?? ""]));
    const id = await uploadValidatorDocument({ fields, file: { name: file.name, type: file.type, bytes: new Uint8Array(await file.arrayBuffer()) } });
    return Response.json({ ok: true, id }, { status: 201, headers: VALIDATOR_PRIVATE_HEADERS });
  } catch (error) {
    return validatorErrorResponse(error);
  }
}