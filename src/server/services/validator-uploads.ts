/** @format */

import "server-only";

import { createHash, randomUUID } from "node:crypto";
import { z } from "zod";

import { AuthorizationError, DatabaseError, NotFoundError, ValidationError } from "@/lib/errors";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { hasRole, requireUserOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/lib/supabase/types";
import { validatorStoragePath, validatorUploadSchema } from "@/lib/validation/validator-uploads";
import { validateValidatorFile } from "@/server/services/validator-file";

const BUCKET = "validator-uploads";
const TABLE = "validator_uploads";
const PAGE_SIZE = 50;
type Row = Database["public"]["Tables"]["validator_uploads"]["Row"];
export type ValidatorUploadView = Omit<Row, "storage_path" | "sha256" | "upload_state">;
type AdminClient = Parameters<Parameters<typeof withAuditedAdmin>[1]>[0];

export async function requireValidatorAccess(scope: "lecturer" | "admin" | "download") {
  const user = await requireUserOrThrow(); // Validates token + active profile.
  if (user.mustChangePassword || hasRole(user, "student") || !user.organizationId
    || !hasRole(user, ...(scope === "download" ? ["lecturer", "admin"] as const : [scope]))) {
    throw new AuthorizationError("Akses unggahan memerlukan akun dosen/admin aktif tanpa kewajiban ganti kata sandi.");
  }
  return user;
}

/** Fail closed if audit persistence fails; withAuditedAdmin additionally logs
 * both success and failure of every service-role operation. */
async function audit(client: AdminClient, actorId: string, id: string, action: string) {
  const { error } = await client.from("audit_logs").insert({
    actor_id: actorId, action, subject_table: TABLE, subject_id: id,
    after: { status: "success" },
  });
  if (error) throw new DatabaseError({ publicMessage: "Jejak audit gagal disimpan. Coba lagi nanti." });
}

export async function uploadValidatorDocument(input: {
  fields: unknown;
  file: { name: string; type: string; bytes: Uint8Array };
}): Promise<string> {
  const user = await requireValidatorAccess("lecturer");
  const fields = validatorUploadSchema.safeParse(input.fields);
  if (!fields.success) throw new ValidationError(fields.error.issues[0]?.message);
  const file = validateValidatorFile(input.file);
  const id = randomUUID();
  const path = validatorStoragePath(user.organizationId, user.id, id);
  const checksum = createHash("sha256").update(input.file.bytes).digest("hex");

  return withAuditedAdmin({ actorId: user.id, action: "validator_upload.upload", subjectTable: TABLE, subjectId: id }, async (client) => {
    // Reserve BEFORE upload. A crash or uncertain Storage response leaves a
    // trackable pending row, never an unreferenced object. DB derives snapshots.
    const { error: reserveError } = await client.from(TABLE).insert({
      ...fields.data, id, organization_id: user.organizationId, uploader_id: user.id,
      original_filename: file.filename, mime_type: file.mime,
      size_bytes: input.file.bytes.length, sha256: checksum, storage_path: path,
    });
    if (reserveError) throw new DatabaseError();

    let stored = false;
    try {
      const { error } = await client.storage.from(BUCKET).upload(path, input.file.bytes, {
        contentType: file.mime, upsert: false, cacheControl: "0",
      });
      if (error) throw new DatabaseError({ publicMessage: "Berkas gagal disimpan. Silakan coba lagi." });
      stored = true;
      await audit(client, user.id, id, "validator_upload.bytes_stored");
      const { data: ready, error: readyError } = await client.from(TABLE)
        .update({ upload_state: "ready" }).eq("id", id).eq("organization_id", user.organizationId)
        .eq("uploader_id", user.id).eq("storage_path", path).eq("upload_state", "pending")
        .select("id").maybeSingle();
      if (readyError || !ready) throw new DatabaseError();
      return id;
    } catch (error) {
      // Only remove an object after this exact call confirmed its creation.
      // A duplicate/conflict/uncertain upload NEVER authorizes a deletion.
      // Re-read reservation to avoid removing a concurrently finalized object.
      if (stored) {
        try {
          const { data: reservation, error: readError } = await client.from(TABLE).select("id")
            .eq("id", id).eq("organization_id", user.organizationId).eq("uploader_id", user.id)
            .eq("storage_path", path).eq("upload_state", "pending").maybeSingle();
          if (!readError && reservation) {
            const { error: cleanupError } = await client.storage.from(BUCKET).remove([path]);
            const { error: stateError } = await client.from(TABLE)
              .update({ upload_state: cleanupError ? "cleanup_required" : "failed" })
              .eq("id", id).eq("organization_id", user.organizationId).eq("uploader_id", user.id)
              .eq("storage_path", path).eq("upload_state", "pending");
            if (cleanupError || stateError) console.error("[validator-upload] cleanup requires review", { id });
          }
        } catch {
          // Keep the reservation for reconciliation; never erase its evidence.
          console.error("[validator-upload] pending cleanup requires review", { id });
        }
      }
      throw error;
    }
  });
}

export async function listValidatorUploads(scope: "lecturer" | "admin", page = 1) {
  const user = await requireValidatorAccess(scope);
  const currentPage = Number.isSafeInteger(page) && page > 0 && page <= 10000 ? page : 1;
  const client = await createClient();
  let query = client.from(TABLE).select("*").eq("organization_id", user.organizationId).eq("upload_state", "ready");
  if (scope === "lecturer") query = query.eq("uploader_id", user.id);
  const { data, error } = await query.order("created_at", { ascending: false }).order("id", { ascending: false })
    .range((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);
  if (error) throw new DatabaseError();
  const rows: ValidatorUploadView[] = (data ?? []).slice(0, PAGE_SIZE).map((row) => {
    // Do not serialize Storage keys/checksums/state to client-facing UI.
    const { storage_path, sha256, upload_state, ...view } = row;
    void storage_path; void sha256; void upload_state;
    return view;
  });
  return { rows, page: currentPage, hasNext: (data?.length ?? 0) > PAGE_SIZE };
}

export async function downloadValidatorDocument(id: string) {
  const user = await requireValidatorAccess("download");
  if (!z.uuid().safeParse(id).success) throw new NotFoundError();
  const session = await createClient();
  const { data: row, error } = await session.from(TABLE).select("*")
    .eq("id", id).eq("organization_id", user.organizationId).eq("upload_state", "ready").maybeSingle();
  if (error) throw new DatabaseError();
  // Explicit defense in addition to tenant/active/password-aware database RLS.
  if (!row || row.organization_id !== user.organizationId || row.upload_state !== "ready"
    || (!hasRole(user, "admin") && row.uploader_id !== user.id)
    || row.storage_path !== validatorStoragePath(row.organization_id, row.uploader_id, row.id)) {
    throw new NotFoundError();
  }
  return withAuditedAdmin({ actorId: user.id, action: "validator_upload.download", subjectTable: TABLE, subjectId: id }, async (client) => {
    const { data, error: storageError } = await client.storage.from(BUCKET).download(row.storage_path);
    if (storageError || !data) throw new NotFoundError("Berkas belum tersedia. Hubungi administrator.");
    if (data.size !== row.size_bytes) throw new DatabaseError();
    const bytes = new Uint8Array(await data.arrayBuffer());
    if (createHash("sha256").update(bytes).digest("hex") !== row.sha256) throw new DatabaseError();
    await audit(client, user.id, id, "validator_upload.download_authorized");
    return { blob: new Blob([bytes], { type: row.mime_type }), filename: row.original_filename, mime: row.mime_type };
  });
}