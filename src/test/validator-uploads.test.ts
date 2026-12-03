/** @format */
// @vitest-environment node

import { createHash } from "node:crypto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { AuthenticationError } from "@/lib/errors";
import type { CurrentUser } from "@/lib/permissions/roles";

const mock = vi.hoisted(() => ({
  user: vi.fn(), sessionFrom: vi.fn(), adminFrom: vi.fn(), auditWrapper: vi.fn(),
  reserve: vi.fn(), update: vi.fn(), audit: vi.fn(), upload: vi.fn(), remove: vi.fn(), download: vi.fn(), quota: vi.fn(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/auth", async () => ({
  ...(await import("@/lib/permissions/roles")), requireUserOrThrow: () => mock.user(),
}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => ({ from: mock.sessionFrom }) }));
vi.mock("@/lib/supabase/admin", () => ({ withAuditedAdmin: (...args: unknown[]) => mock.auditWrapper(...args) }));
vi.mock("@/server/services/rate-limit", () => ({ consumeRateLimit: () => mock.quota(), RATE_LIMIT_MESSAGE: { material_upload: "Batas unggahan." } }));

import { downloadValidatorDocument, listValidatorUploads, uploadValidatorDocument } from "@/server/services/validator-uploads";
import { POST } from "@/app/api/validator-uploads/route";
import { GET } from "@/app/api/validator-uploads/[uploadId]/download/route";

const ORG = "10000000-0000-4000-8000-000000000001";
const OWNER = "20000000-0000-4000-8000-000000000001";
const ID = "30000000-0000-4000-8000-000000000001";
const OTHER = "40000000-0000-4000-8000-000000000001";
const PDF = Buffer.from("%PDF-1.7\n%%EOF");
const fields = {
  document_title: "Dokumen dari ahli", instrument_name: "Instrumen 3A", expert_name: "Ahli Eksternal",
  expert_institution: "Universitas Eksternal", document_date: "2026-12-02", description: "Hasil yang telah diisi.", home_university: "Universitas Pernyataan",
};
const user: CurrentUser = { id: OWNER, fullName: "Dosen Pengunggah", identifier: "NIDN-1", organizationId: ORG, roles: ["lecturer"], email: "lecturer@example.test", mustChangePassword: false };
const row = {
  ...fields, id: ID, organization_id: ORG, uploader_id: OWNER, uploader_name: user.fullName,
  uploader_identifier: user.identifier, account_organization_name: "Organisasi Akun", original_filename: "hasil.pdf",
  mime_type: "application/pdf", size_bytes: PDF.length, sha256: createHash("sha256").update(PDF).digest("hex"),
  storage_path: `${ORG}/${OWNER}/${ID}`, upload_state: "ready", created_at: "2026-12-02T10:00:00Z",
};

function chain(result: { data?: unknown; error: unknown }) {
  const query = {
    eq: vi.fn(), order: vi.fn(), select: vi.fn(),
    maybeSingle: vi.fn(async () => result), range: vi.fn(async () => result),
    then: (resolve: (value: typeof result) => unknown) => Promise.resolve(result).then(resolve),
  };
  query.eq.mockReturnValue(query); query.order.mockReturnValue(query); query.select.mockReturnValue(query);
  return query;
}
let session: ReturnType<typeof chain>;
let cleanup: ReturnType<typeof chain>;
const upload = () => uploadValidatorDocument({ fields, file: { name: "hasil.pdf", type: "application/pdf", bytes: PDF } });

beforeEach(() => {
  vi.resetAllMocks();
  mock.user.mockResolvedValue(user); mock.quota.mockResolvedValue(true);
  mock.reserve.mockResolvedValue({ error: null }); mock.audit.mockResolvedValue({ error: null });
  mock.upload.mockResolvedValue({ error: null }); mock.remove.mockResolvedValue({ error: null });
  mock.download.mockResolvedValue({ data: new Blob([PDF]), error: null });
  session = chain({ data: row, error: null }); cleanup = chain({ data: { id: ID }, error: null });
  mock.sessionFrom.mockReturnValue(session);
  mock.update.mockImplementation(() => chain({ data: { id: ID }, error: null }));
  mock.adminFrom.mockImplementation((table: string) => table === "audit_logs"
    ? { insert: mock.audit }
    : { insert: mock.reserve, update: mock.update, select: () => cleanup });
  mock.auditWrapper.mockImplementation(async (_context, operation) => operation({
    from: mock.adminFrom, storage: { from: () => ({ upload: mock.upload, remove: mock.remove, download: mock.download }) },
  }));
});

describe("authorization and account provenance", () => {
  it("rejects unauthenticated/inactive accounts before privileged access", async () => {
    mock.user.mockRejectedValue(new AuthenticationError());
    await expect(upload()).rejects.toThrow(); expect(mock.auditWrapper).not.toHaveBeenCalled();
  });
  it.each([
    { ...user, roles: ["student"] },
    { ...user, roles: ["student", "lecturer"] },
    { ...user, roles: ["admin"] },
    { ...user, mustChangePassword: true },
  ])("rejects inappropriate upload role or password-reset state", async (account) => {
    mock.user.mockResolvedValue(account);
    await expect(upload()).rejects.toThrow(); expect(mock.auditWrapper).not.toHaveBeenCalled();
  });
  it("uses real account identity, independent expert metadata, and a random immutable key", async () => {
    const id = await upload();
    expect(id).toMatch(/^[a-f0-9-]{36}$/); expect(id).not.toBe(ID);
    expect(mock.reserve).toHaveBeenCalledWith(expect.objectContaining({
      ...fields, uploader_id: OWNER, organization_id: ORG, storage_path: `${ORG}/${OWNER}/${id}`,
    }));
    expect(mock.reserve.mock.calls[0]?.[0]).not.toHaveProperty("uploader_name"); // DB snapshot, not form input.
    expect(mock.upload).toHaveBeenCalledWith(`${ORG}/${OWNER}/${id}`, PDF, { contentType: "application/pdf", upsert: false, cacheControl: "0" });
    expect(mock.reserve.mock.invocationCallOrder[0]).toBeLessThan(mock.upload.mock.invocationCallOrder[0]!);
    expect(mock.audit).toHaveBeenCalledWith(expect.objectContaining({ actor_id: OWNER, action: "validator_upload.bytes_stored", subject_id: id }));
  });
  it("rejects invalid format before creating a privileged client", async () => {
    await expect(uploadValidatorDocument({ fields, file: { name: "a.pdf", type: "application/pdf", bytes: Buffer.from("<html>") } })).rejects.toThrow();
    expect(mock.auditWrapper).not.toHaveBeenCalled();
  });
});

describe("reservation and safe cleanup", () => {
  it("does not write or delete Storage on failed reservation", async () => {
    mock.reserve.mockResolvedValue({ error: { code: "23505" } });
    await expect(upload()).rejects.toThrow(); expect(mock.upload).not.toHaveBeenCalled(); expect(mock.remove).not.toHaveBeenCalled();
  });
  it("never deletes an existing/uncertain object on upload conflict", async () => {
    mock.upload.mockResolvedValue({ error: { statusCode: 409 } });
    await expect(upload()).rejects.toThrow(); expect(mock.remove).not.toHaveBeenCalled(); expect(mock.update).not.toHaveBeenCalled();
  });
  it("cleans only its own reservation after confirmed upload + failed finalization", async () => {
    mock.update.mockImplementationOnce(() => chain({ data: null, error: { code: "failure" } }));
    await expect(upload()).rejects.toThrow();
    const path = mock.upload.mock.calls[0]?.[0];
    expect(mock.remove).toHaveBeenCalledWith([path]);
    expect(cleanup.eq).toHaveBeenCalledWith("uploader_id", OWNER);
    expect(cleanup.eq).toHaveBeenCalledWith("organization_id", ORG);
    expect(cleanup.eq).toHaveBeenCalledWith("storage_path", path);
    expect(cleanup.eq).toHaveBeenCalledWith("upload_state", "pending");
    expect(mock.update).toHaveBeenLastCalledWith({ upload_state: "failed" });
  });
  it("keeps metadata if cleanup fails, for operator reconciliation", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    mock.update.mockImplementationOnce(() => chain({ data: null, error: {} }));
    mock.remove.mockResolvedValue({ error: {} });
    await expect(upload()).rejects.toThrow(); expect(mock.update).toHaveBeenLastCalledWith({ upload_state: "cleanup_required" });
    log.mockRestore();
  });
  it("does not delete bytes when the pending reservation no longer matches", async () => {
    mock.update.mockImplementationOnce(() => chain({ data: null, error: {} }));
    cleanup.maybeSingle.mockResolvedValue({ data: null, error: null });
    await expect(upload()).rejects.toThrow(); expect(mock.remove).not.toHaveBeenCalled();
  });
  it("fails closed and cleans up if audit persistence fails", async () => {
    mock.audit.mockResolvedValue({ error: {} });
    await expect(upload()).rejects.toThrow(/audit/); expect(mock.remove).toHaveBeenCalled();
    expect(mock.update).not.toHaveBeenCalledWith({ upload_state: "ready" });
  });
});

describe("tenant/owner list and downloads", () => {
  it("limits lecturer listing to their own tenant and profile; strips storage keys", async () => {
    session.range.mockResolvedValue({ data: [row], error: null });
    const result = await listValidatorUploads("lecturer");
    expect(session.eq).toHaveBeenCalledWith("organization_id", ORG); expect(session.eq).toHaveBeenCalledWith("uploader_id", OWNER);
    expect(result.rows[0]).not.toHaveProperty("storage_path"); expect(result.rows[0]).not.toHaveProperty("sha256");
  });
  it("lets admin list the tenant, not just own uploads; paginates", async () => {
    mock.user.mockResolvedValue({ ...user, roles: ["admin"] });
    session.range.mockResolvedValue({ data: Array.from({ length: 51 }, () => row), error: null });
    const result = await listValidatorUploads("admin", 2);
    expect(session.eq).toHaveBeenCalledWith("organization_id", ORG); expect(session.eq).not.toHaveBeenCalledWith("uploader_id", OWNER);
    expect(session.range).toHaveBeenCalledWith(50, 100); expect(result.rows).toHaveLength(50); expect(result.hasNext).toBe(true);
  });
  it.each([
    null, { ...row, uploader_id: OTHER }, { ...row, organization_id: OTHER },
    { ...row, storage_path: "../other/file" }, { ...row, upload_state: "pending" },
  ])("blocks invisible/cross-owner/cross-tenant/tampered/pending rows", async (data) => {
    session.maybeSingle.mockResolvedValue({ data, error: null });
    await expect(downloadValidatorDocument(ID)).rejects.toThrow(); expect(mock.auditWrapper).not.toHaveBeenCalled();
  });
  it("allows same-tenant admin downloads but blocks cross-tenant admin", async () => {
    mock.user.mockResolvedValue({ ...user, id: OTHER, roles: ["admin"] });
    expect((await downloadValidatorDocument(ID)).blob.size).toBe(PDF.length);
    mock.auditWrapper.mockClear();
    mock.user.mockResolvedValue({ ...user, organizationId: OTHER, roles: ["admin"] });
    await expect(downloadValidatorDocument(ID)).rejects.toThrow(); expect(mock.auditWrapper).not.toHaveBeenCalled();
  });
  it.each([{ ...user, roles: ["student"] }, { ...user, mustChangePassword: true }])("denies student and password-reset downloads", async (account) => {
    mock.user.mockResolvedValue(account);
    await expect(downloadValidatorDocument(ID)).rejects.toThrow(); expect(mock.download).not.toHaveBeenCalled();
  });
  it("checks hash and audit before returning private attachment", async () => {
    const response = await GET(new Request("https://example.test"), { params: Promise.resolve({ uploadId: ID }) });
    expect(response.status).toBe(200); expect(response.headers.get("content-disposition")).toMatch(/^attachment;/);
    expect(response.headers.get("cache-control")).toContain("no-store"); expect(response.headers.get("x-content-type-options")).toBe("nosniff");
    expect(Buffer.from(await response.arrayBuffer())).toEqual(PDF);
    expect(mock.audit).toHaveBeenCalledWith(expect.objectContaining({ action: "validator_upload.download_authorized" }));
    mock.download.mockResolvedValue({ data: new Blob([Buffer.alloc(PDF.length)]), error: null });
    await expect(downloadValidatorDocument(ID)).rejects.toThrow();
  });
  it("does not serve attachment when audit fails", async () => {
    mock.audit.mockResolvedValue({ error: {} });
    const response = await GET(new Request("https://example.test"), { params: Promise.resolve({ uploadId: ID }) });
    expect(response.status).toBe(500); expect(response.headers.get("cache-control")).toContain("no-store");
  });
});

describe("HTTP upload gate", () => {
  function request(extra?: [string, string]) {
    const body = new FormData(); Object.entries(fields).forEach(([key, value]) => body.set(key, value));
    body.set("file", new File([PDF], "hasil.pdf", { type: "application/pdf" }));
    if (extra) body.append(...extra);
    return new Request("https://example.test/api/validator-uploads", { method: "POST", body, headers: { origin: "https://example.test" } });
  }
  it("accepts real multipart and returns only new record id", async () => {
    const response = await POST(request()); expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ ok: true, id: expect.any(String) });
  });
  it.each([["uploader_id", OTHER], ["document_title", "duplicate"]] as const)("rejects forbidden/repeated field %s", async (key, value) => {
    const response = await POST(request([key, value])); expect(response.status).toBe(400); expect(mock.upload).not.toHaveBeenCalled();
  });
  it("authenticates before consuming the body", async () => {
    const req = request(); const read = vi.spyOn(req, "body", "get");
    mock.user.mockRejectedValue(new AuthenticationError());
    const response = await POST(req); expect(response.status).toBe(401); expect(read).not.toHaveBeenCalled(); expect(mock.quota).not.toHaveBeenCalled();
  });
  it("rejects quota before writing storage", async () => {
    mock.quota.mockResolvedValue(false);
    expect((await POST(request())).status).toBe(429); expect(mock.auditWrapper).not.toHaveBeenCalled();
  });
});