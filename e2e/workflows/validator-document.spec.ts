/** @format */

import { createHash } from "node:crypto";
import { tinyValidatorPdf } from "../fixtures/workflows-data";
import { checkpoint, downloadBytes, expect, test } from "../fixtures/workflows";

test("E2E ONLY · lecturer PDF upload → admin identity/metadata → identical download, invalid/student denied", async ({ workflow }, info) => {
  const lecturer = await workflow.open("lecturer");
  await lecturer.goto("/app/lecturer/validator-uploads");
  const form = lecturer.getByRole("region", { name: "Unggah dokumen", exact: true });
  const title = `${workflow.tag} Dokumen validator SINTETIS`;
  const university = `${workflow.tag} Universitas pernyataan dosen`;
  const expert = `${workflow.tag} Ahli pada dokumen (bukan pengunggah)`;
  await form.getByLabel("Judul dokumen", { exact: true }).fill(title);
  await form.getByLabel("Nama / kode instrumen", { exact: true }).fill("E2E-INSTRUMEN-SINTETIS");
  await form.getByLabel("Nama ahli / validator pada dokumen", { exact: true }).fill(expert);
  await form.getByLabel("Institusi ahli / validator", { exact: true }).fill("E2E Institusi ahli sintetis");
  await form.getByLabel("Tanggal pada dokumen", { exact: true }).fill("2026-12-01");
  await form.getByLabel("Asal universitas pengunggah (opsional)", { exact: true }).fill(university);
  await form.getByLabel("Deskripsi / konteks dokumen", { exact: true }).fill("E2E ONLY. Dokumen asli buatan tes, bukan hasil validasi atau bukti penelitian nyata.");

  await test.step("An invalid PDF fails on the actual upload endpoint without a metadata row", async () => {
    await form.getByLabel("Dokumen hasil validator", { exact: true }).setInputFiles({ name: "e2e-invalid.pdf", mimeType: "application/pdf", buffer: Buffer.from("This is not a PDF") });
    const response = lecturer.waitForResponse((result) => result.url().endsWith("/api/validator-uploads") && result.request().method() === "POST");
    await form.getByRole("button", { name: "Unggah dokumen", exact: true }).click();
    expect((await response).status()).toBe(400);
    await expect(form.getByRole("alert")).toHaveText("Isi berkas tidak cocok dengan format dokumen yang dipilih.");
    await expect(form.getByLabel("Judul dokumen", { exact: true })).toHaveValue(title);
    const rejected = await workflow.db.query("select id from public.validator_uploads where organization_id = $1", [workflow.organizationId]);
    expect(rejected.rows).toEqual([]);
    const objects = await workflow.db.query("select id from storage.objects where bucket_id = 'validator-uploads' and name like $1", [`${workflow.organizationId}/%`]);
    expect(objects.rows).toEqual([]);
  });

  const pdf = tinyValidatorPdf();
  await form.getByLabel("Dokumen hasil validator", { exact: true }).setInputFiles({ name: "e2e-synthetic-validator.pdf", mimeType: "application/pdf", buffer: pdf });
  await form.getByRole("button", { name: "Unggah dokumen", exact: true }).click();
  const ownDocument = lecturer.getByRole("listitem").filter({ has: lecturer.getByRole("heading", { name: title, exact: true }) });
  await expect(ownDocument).toBeVisible();
  await expect(ownDocument).toContainText("Unggahan dokumen, isi belum diverifikasi");
  await checkpoint(lecturer, info, "01-lecturer-valid-document-uploaded");

  const persisted = await workflow.db.query<{
    id: string; organization_id: string; uploader_id: string; uploader_name: string; uploader_identifier: string;
    account_organization_name: string; home_university: string; expert_name: string; size_bytes: number;
    sha256: string; mime_type: string; upload_state: string; storage_path: string;
  }>(`select id, organization_id, uploader_id, uploader_name, uploader_identifier, account_organization_name,
      home_university, expert_name, size_bytes, sha256, mime_type, upload_state, storage_path
      from public.validator_uploads where organization_id = $1`, [workflow.organizationId]);
  expect(persisted.rows).toHaveLength(1);
  const upload = persisted.rows[0]!;
  expect(upload).toMatchObject({
    organization_id: workflow.organizationId, uploader_id: workflow.actors.lecturer.id,
    uploader_name: workflow.actors.lecturer.name, uploader_identifier: workflow.actors.lecturer.identifier,
    account_organization_name: workflow.organizationName, home_university: university, expert_name: expert,
    size_bytes: pdf.length, sha256: createHash("sha256").update(pdf).digest("hex"), mime_type: "application/pdf", upload_state: "ready",
  });
  expect(upload.storage_path).toBe(`${workflow.organizationId}/${workflow.actors.lecturer.id}/${upload.id}`);

  const admin = await workflow.open("admin");
  await admin.goto("/app/admin/validator-uploads");
  const document = admin.getByRole("listitem").filter({ has: admin.getByRole("heading", { name: title, exact: true }) });
  await expect(document).toContainText(workflow.actors.lecturer.name);
  await expect(document).toContainText(workflow.actors.lecturer.identifier);
  await document.locator("summary", { hasText: "Metadata lengkap" }).click();
  await expect(document).toContainText(university);
  await expect(document).toContainText(workflow.organizationName);
  await expect(document).toContainText(expert);
  await expect(document).toContainText("E2E Institusi ahli sintetis");
  await expect(document).toContainText("e2e-synthetic-validator.pdf");
  await expect(document).toContainText(upload.id);
  await checkpoint(admin, info, "02-admin-document-identity-and-university");

  const bytes = await downloadBytes(admin, `Unduh dokumen ${title}`, info, "downloaded-validator.pdf");
  expect(bytes.equals(pdf)).toBe(true);
  const endpoint = `/api/validator-uploads/${upload.id}/download`;
  const downloaded = await admin.request.get(endpoint);
  expect(downloaded.status()).toBe(200);
  expect(downloaded.headers()["content-type"]).toContain("application/pdf");
  expect(downloaded.headers()["cache-control"]).toContain("no-store");
  expect(downloaded.headers()["content-disposition"]).toContain("attachment;");
  expect(downloaded.headers()["x-content-type-options"]).toBe("nosniff");
  expect((await downloaded.body()).equals(pdf)).toBe(true);

  const student = await workflow.open("student");
  const denied = await student.request.get(endpoint, { maxRedirects: 0 });
  expect(denied.status()).toBe(403);
  expect(denied.headers()["content-type"]).toContain("application/json");
  expect(denied.headers()["content-disposition"]).toBeUndefined();
  const hidden = await workflow.asActor("student", (db) => db.query("select id from public.validator_uploads where id = $1", [upload.id]));
  expect(hidden.rows).toEqual([]);
  const hiddenObject = await workflow.asActor("student", (db) => db.query("select id from storage.objects where bucket_id = 'validator-uploads' and name = $1", [upload.storage_path]));
  expect(hiddenObject.rows).toEqual([]);
  await student.goto("/app/admin/validator-uploads");
  await expect(student).toHaveURL(/\/app\/forbidden$/);
});