/** @format */

import { IDENTIFIED_CONSENT_STATEMENT } from "../../src/lib/research/student-forms";
import type { StudentResearchResponse } from "../../src/server/repositories/student-research-forms";
import { checkpoint, downloadBytes, expect, test } from "../fixtures/workflows";
import { readWorkflowCsv } from "../fixtures/workflows-csv";

test("E2E ONLY · questionnaire draft → publish → student submission → complete identified export", async ({ workflow }, info) => {
  test.setTimeout(360_000);
  const admin = await workflow.open("admin");
  const title = `${workflow.tag} Kuesioner (BUKAN data penelitian)`;
  const instructions = "E2E sintetis saja. Skala: 1 tidak setuju; 2 kurang setuju; 3 setuju; 4 sangat setuju.";
  const questions = [
    "rating | wajib | E2E kejelasan petunjuk",
    "text | wajib | E2E alasan penilaian",
    "rating | wajib | E2E kemudahan pengisian",
    "text | opsional | E2E butir sengaja kosong",
    "text | opsional | E2E keamanan spreadsheet",
  ].join("\n");
  const answer = `E2E jawaban dengan koma, dan "kutipan".\n${"Penjelasan sintetis yang harus diekspor lengkap. ".repeat(35)}AKHIR-JAWABAN-E2E`;
  const university = `${workflow.tag} Universitas asal responden`;
  const faculty = `${workflow.tag} Fakultas responden`;
  const program = `${workflow.tag} Program responden`;

  await test.step("Admin creates an unpublished draft through the builder", async () => {
    await admin.goto("/app/admin/research-forms");
    await admin.getByRole("link", { name: "Buat draft baru", exact: true }).click();
    await admin.getByLabel("Judul kuesioner mahasiswa").fill(title);
    await admin.getByLabel("Petunjuk dan arti skala 1–4").fill(instructions);
    await admin.getByLabel("Pertanyaan, satu per baris").fill(questions);
    await admin.getByRole("button", { name: "Simpan draft", exact: true }).click();
    await expect(admin).toHaveURL(/\/app\/admin\/research-forms\/[0-9a-f-]{36}$/);
  });
  const formId = new URL(admin.url()).pathname.split("/").at(-1)!;
  const formBefore = await workflow.db.query<{ status: string; created_by: string }>("select status, created_by from public.student_research_forms where id = $1", [formId]);
  expect(formBefore.rows).toEqual([{ status: "draft", created_by: workflow.actors.admin.id }]);
  const student = await workflow.open("student");
  // Deliberately no goto fallback: shared dashboard integration must really exist.
  await student.getByRole("main").locator('a[href="/app/student/research-forms"]').first().click();
  await expect(student.locator(`a[href="/app/student/research-forms/${formId}"]`)).toHaveCount(0);

  await admin.getByRole("checkbox", { name: /Saya telah memeriksa seluruh pertanyaan/ }).check();
  await admin.getByRole("button", { name: "Publikasikan untuk mahasiswa", exact: true }).click();
  await expect(admin.getByRole("region", { name: "Definisi terpublikasi" })).toBeVisible();
  await checkpoint(admin, info, "01-admin-published-questionnaire");
  await student.goto("/app/student/dashboard");
  await student.getByRole("main").locator('a[href="/app/student/research-forms"]').first().click();
  await student.locator(`a[href="/app/student/research-forms/${formId}"]`).click();
  await expect(student.getByRole("heading", { name: title, exact: true })).toBeVisible();
  await expect(student.getByRole("region", { name: "Identitas akun", exact: true })).toContainText(workflow.actors.student.identifier);

  await test.step("Student saves and reloads a draft; admin cannot see it", async () => {
    await student.getByLabel("Universitas asal", { exact: true }).fill(university);
    await student.getByLabel("Fakultas", { exact: true }).fill(faculty);
    await student.getByLabel("Program studi", { exact: true }).fill(program);
    const rating = student.getByRole("group", { name: /1\. E2E kejelasan petunjuk/ });
    await expect(rating.getByRole("radio")).toHaveCount(4);
    await rating.getByRole("radio", { name: "4 · Sangat setuju", exact: true }).check();
    await student.getByRole("textbox", { name: "E2E alasan penilaian", exact: true }).fill(answer);
    await student.getByRole("button", { name: "Simpan draft", exact: true }).click();
    await expect(student.getByRole("status").filter({ hasText: "Draft tersimpan · revisi" })).toBeVisible();
    await student.waitForLoadState("networkidle");
    await student.reload();
    await expect(student.getByRole("textbox", { name: "E2E alasan penilaian", exact: true })).toHaveValue(answer);
    await expect(student.getByLabel("Universitas asal", { exact: true })).toHaveValue(university);
    await checkpoint(student, info, "02-student-restored-draft");
    await admin.goto("/app/admin/research-forms/submissions");
    await expect(admin.getByRole("heading", { name: "Kiriman mahasiswa & dosen", exact: true })).toBeVisible();
    await expect(admin.getByText("Belum ada kiriman final pada halaman ini.", { exact: true })).toBeVisible();
    const hidden = await workflow.asActor("admin", (db) => db.query("select id from public.student_research_responses where form_id = $1", [formId]));
    expect(hidden.rows).toEqual([]);
  });

  await student.getByRole("radio", { name: "Kirim final — jawaban dikunci; persetujuan tetap dapat ditarik", exact: true }).check();
  await student.getByRole("checkbox", { name: IDENTIFIED_CONSENT_STATEMENT, exact: true }).check();
  await student.getByRole("button", { name: "Kirim final dan kunci jawaban", exact: true }).click();
  await expect(student.getByText("Jawab pertanyaan wajib: E2E kemudahan pengisian", { exact: true })).toBeVisible();
  await expect(student.getByRole("textbox", { name: "E2E alasan penilaian", exact: true })).toHaveValue(answer);
  await student.getByRole("group", { name: /3\. E2E kemudahan pengisian/ }).getByRole("radio", { name: "3 · Setuju", exact: true }).check();
  await student.getByRole("textbox", { name: "E2E keamanan spreadsheet", exact: true }).fill("=1+1");
  await student.getByRole("button", { name: "Kirim final dan kunci jawaban", exact: true }).click();
  await expect(student.getByText("Jawaban final terkunci. Admin maupun responden tidak dapat mengubahnya.", { exact: true })).toBeVisible();
  await student.reload();
  await expect(student.getByRole("textbox")).toHaveCount(0);
  await expect(student.getByRole("button", { name: /Simpan draft|Kirim final/ })).toHaveCount(0);
  await checkpoint(student, info, "03-student-final-locked");

  const persisted = await workflow.db.query<{ response: StudentResearchResponse }>("select to_jsonb(r) as response from public.student_research_responses r where form_id = $1 and student_id = $2", [formId, workflow.actors.student.id]);
  expect(persisted.rows).toHaveLength(1);
  const submitted = persisted.rows[0]!.response;
  // HTML multipart form submission canonicalizes textarea line endings to CRLF.
  // Compare exact stored content, not a shortened or whitespace-stripped answer.
  const submittedAnswer = answer.replace(/\r?\n/g, "\r\n");
  expect(submitted).toMatchObject({
    status: "submitted", answers: { q1: 4, q2: submittedAnswer, q3: 3, q5: "=1+1" },
    identity_snapshot: {
      profile_id: workflow.actors.student.id, full_name: workflow.actors.student.name,
      identifier: workflow.actors.student.identifier, account_institution_id: workflow.organizationId,
      account_institution_name: workflow.organizationName, provenance: "authenticated_profile",
    },
    affiliation: { university, faculty, program, provenance: "respondent_reported" },
    consent_version: "identified-export-v2-proposal", consent_statement: IDENTIFIED_CONSENT_STATEMENT,
    form_snapshot: { audience: "student", system_key: null, source_metadata: null }, withdrawn_at: null,
  });
  expect(submitted.submitted_at).toBeTruthy();
  expect(submitted.attested_at).toBeTruthy();
  expect(submitted.affiliation.university).not.toBe(workflow.organizationName);

  await test.step("Final retry cannot replace answers, identity, or respondent university", async () => {
    const retry = await workflow.asActor("student", (db) => db.query<{ response: StudentResearchResponse }>(
      "select to_jsonb(public.student_research_save_response($1, 0, $2::jsonb, $3::jsonb, true, true)) as response",
      [formId, JSON.stringify({ q1: 1, q2: "E2E unwanted replacement", q3: 1 }), JSON.stringify({ university: "E2E unwanted university", faculty, program })]));
    expect(retry.rows[0]!.response).toEqual(submitted);
    await expect(workflow.asActor("student", (db) => db.query("update public.student_research_responses set answers = '{}' where id = $1", [submitted.id]))).rejects.toMatchObject({ code: "42501" });
  });

  await admin.reload();
  const listing = admin.getByRole("listitem").filter({ has: admin.locator(`a[href="/app/admin/research-forms/submissions/${submitted.id}"]`) });
  await expect(listing).toContainText(workflow.actors.student.name);
  await expect(listing).toContainText(workflow.actors.student.identifier);
  await expect(listing).toContainText(university);
  await expect(listing).toContainText(workflow.organizationName);
  await listing.getByRole("link", { name: "Lihat seluruh jawaban", exact: true }).click();
  await expect(admin.getByRole("region", { name: "Identitas saat pengiriman" })).toContainText(workflow.actors.student.name);
  await expect(admin.getByRole("region", { name: "Afiliasi responden" })).toContainText(university);
  await expect(admin.getByRole("region", { name: "Seluruh jawaban" })).toContainText("AKHIR-JAWABAN-E2E");
  await expect(admin.getByText("Tidak dijawab", { exact: true })).toBeVisible();
  await checkpoint(admin, info, "04-admin-identified-response-detail");

  await test.step("Complete CSV/JSON exceeds pagination and PostgREST caps", async () => {
    const extra = await workflow.seedExportBoundary();
    const stored = await workflow.db.query<{ response: StudentResearchResponse }>("select to_jsonb(r) as response from public.student_research_responses r where organization_id = $1 and status = 'submitted' order by id", [workflow.organizationId]);
    expect(extra).toBe(1001);
    expect(stored.rows).toHaveLength(1002);
    expect(stored.rows).toHaveLength(extra + 1);
    expect(stored.rows.length).toBeGreaterThan(1000);
    const privateDraft = await workflow.db.query<{ id: string }>("select id from public.student_research_responses where organization_id = $1 and status = 'draft'", [workflow.organizationId]);
    expect(privateDraft.rows).toHaveLength(1);
    await admin.goto("/app/admin/research-forms/submissions");
    await expect(admin.getByRole("link", { name: "Lihat seluruh jawaban", exact: true })).toHaveCount(50);
    await admin.getByRole("link", { name: "50 kiriman berikutnya", exact: true }).click();
    await expect(admin).toHaveURL(/\/submissions\?after=/);
    const jsonBytes = await downloadBytes(admin, "Unduh seluruh snapshot beridentitas · JSON", info, "complete-research.json");
    const exported = JSON.parse(jsonBytes.toString("utf8")) as { count: number; captured_at: string; privacy: string; submissions: (StudentResearchResponse & { questionnaire_score: null })[] };
    expect(exported.privacy).toBe("identified");
    expect(exported.count).toBe(stored.rows.length);
    expect(Date.parse(exported.captured_at)).not.toBeNaN();
    expect(exported.submissions.map((row) => row.id).sort()).toEqual(stored.rows.map(({ response }) => response.id));
    expect(exported.submissions.some((row) => row.id === privateDraft.rows[0]!.id)).toBe(false);
    // Entire immutable snapshots, not merely a count or an arbitrary first row.
    const byId = new Map(exported.submissions.map((row) => [row.id, row]));
    for (const { response } of stored.rows) {
      const actual = byId.get(response.id)!;
      expect(actual).toMatchObject({
        id: response.id, form_id: response.form_id, student_id: response.student_id, status: "submitted",
        answers: response.answers, identity_snapshot: response.identity_snapshot, affiliation: response.affiliation,
        form_snapshot: response.form_snapshot, consent_version: response.consent_version, consent_statement: response.consent_statement,
        questionnaire_score: null, withdrawn_at: null,
      });
      expect(actual.consent_version).toBe("identified-export-v2-proposal");
      expect(actual.consent_statement).toBe(IDENTIFIED_CONSENT_STATEMENT);
      expect(actual.form_snapshot).toMatchObject({ audience: "student", system_key: null, source_metadata: null });
      expect(Date.parse(actual.submitted_at!)).toBe(Date.parse(response.submitted_at!));
      expect(Date.parse(actual.attested_at!)).toBe(Date.parse(response.attested_at!));
    }
    const csvBytes = await downloadBytes(admin, "Unduh seluruh jawaban beridentitas · CSV", info, "complete-research.csv");
    const csv = readWorkflowCsv(csvBytes.toString("utf8"));
    expect(csv).toHaveLength(stored.rows.reduce((sum, { response }) => sum + response.form_snapshot.questions.length, 0));
    expect(new Set(csv.map((row) => `${row.response_id}:${row.question_id}`)).size).toBe(csv.length);
    const cells = new Map(csv.map((row) => [`${row.response_id}:${row.question_id}`, row]));
    for (const { response } of stored.rows) for (const question of response.form_snapshot.questions) {
      const identity = response.identity_snapshot!;
      const value = String(response.answers[question.id] ?? "");
      expect(cells.get(`${response.id}:${question.id}`)).toEqual({
        response_id: response.id, form_id: response.form_id, form_version: String(response.form_snapshot.version),
        form_title: response.form_snapshot.title, form_instructions: response.form_snapshot.instructions,
        submitted_at: byId.get(response.id)!.submitted_at!, profile_id: identity.profile_id,
        full_name: identity.full_name, identifier: identity.identifier, account_institution_id: identity.account_institution_id,
        account_institution_name: identity.account_institution_name, identity_provenance: "authenticated_profile",
        reported_university: response.affiliation.university, reported_faculty: response.affiliation.faculty,
        reported_program: response.affiliation.program, affiliation_provenance: "respondent_reported",
        consent_version: response.consent_version!, consent_statement: response.consent_statement!,
        attested_at: byId.get(response.id)!.attested_at!, question_id: question.id, question_type: question.type,
        question_required: String(question.required), question_text: question.text, answer: value === "=1+1" ? "'=1+1" : value,
        audience: "student", system_key: "", source_document: "", source_sha256: "", source_appendix: "", source_purpose: "", source_phase: "",
        question_indicator: "", question_source_paragraph: "", question_source_item: "", rating_maximum: question.type === "rating" ? "4" : "",
        questionnaire_score: "", questionnaire_maximum: "", questionnaire_percentage: "", response_category: "", interpretation: "",
      });
    }
    await checkpoint(admin, info, "05-admin-complete-exports-from-second-page");
    expect((await admin.request.get("/api/research/student-forms/export?format=json&limit=1")).status()).toBe(400);
    const audit = await workflow.db.query<{ total: number }>(`select count(*)::int as total from public.audit_logs
      where actor_id = $1 and action = 'research.student_forms_export.completed' and ("after"->>'submissions')::int = $2`, [workflow.actors.admin.id, stored.rows.length]);
    expect(audit.rows[0]!.total).toBeGreaterThanOrEqual(2);
  });

  const lecturer = await workflow.open("lecturer");
  for (const page of [student, lecturer]) for (const format of ["csv", "json"]) {
    const denied = await page.request.get(`/api/research/student-forms/export?format=${format}`, { maxRedirects: 0 });
    expect(denied.status()).toBe(403);
    expect(denied.headers()["cache-control"]).toContain("no-store");
    expect(denied.headers()["content-disposition"]).toBeUndefined();
  }
  const invisible = await workflow.asActor("lecturer", (db) => db.query("select id from public.student_research_responses where id = $1", [submitted.id]));
  expect(invisible.rows).toEqual([]);
  await lecturer.goto(`/app/admin/research-forms/submissions/${submitted.id}`);
  await expect(lecturer).toHaveURL(/\/app\/forbidden$/);
});