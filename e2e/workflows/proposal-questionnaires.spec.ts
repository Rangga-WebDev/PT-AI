/** @format */

import type { Page } from "@playwright/test";
import { PROPOSAL_QUESTIONNAIRES, type ProposalQuestionnaire } from "../../src/lib/research/proposal-questionnaires";
import { LIKERT_FIVE_LABELS } from "../../src/lib/research/questionnaire-source";
import { IDENTIFIED_CONSENT_STATEMENT } from "../../src/lib/research/student-forms";
import type { StudentResearchForm, StudentResearchResponse } from "../../src/server/repositories/student-research-forms";
import { checkpoint, createWorkflowFixture, downloadBytes, expect, test, type WorkflowData } from "../fixtures/workflows";
import { readWorkflowCsv } from "../fixtures/workflows-csv";

const needs = PROPOSAL_QUESTIONNAIRES.find((form) => form.systemKey === "proposal-student-needs-v1")!;
const studentResponse = PROPOSAL_QUESTIONNAIRES.find((form) => form.systemKey === "proposal-student-response-v1")!;
const lecturerResponse = PROPOSAL_QUESTIONNAIRES.find((form) => form.systemKey === "proposal-lecturer-response-v1")!;
const finalIntent = "Kirim final — jawaban dikunci; persetujuan tetap dapat ditarik";
const finalButton = "Kirim final dan kunci jawaban";
const locked = "Jawaban final terkunci. Admin maupun responden tidak dapat mengubahnya.";
const withdrawalConsent = "Saya mengonfirmasi penarikan persetujuan untuk kiriman ini. Jawaban tetap terkunci dan tidak disertakan pada ekspor berikutnya.";
const rated = (definition: ProposalQuestionnaire) => definition.questions.filter((question) => question.type === "rating");
const cyclicAnswers = (definition: ProposalQuestionnaire) => Object.fromEntries(rated(definition).map((question, index) => [question.id, index % 5 + 1]));
type Affiliation = StudentResearchResponse["affiliation"];

async function sourceVisible(page: Page, definition: ProposalQuestionnaire) {
  const source = page.getByRole("region", { name: "Sumber instrumen", exact: true });
  await expect(source).toContainText(`Lampiran ${definition.sourceMetadata.appendix} · ${definition.sourceMetadata.ratedItems} butir berskala 1–5`);
  await source.getByText("Lihat sumber dan keterlacakan butir", { exact: true }).click();
  for (const text of [definition.sourceMetadata.document, definition.sourceMetadata.sha256,
    `Lampiran ${definition.sourceMetadata.appendix} · ${definition.sourceMetadata.table} · ${definition.sourceMetadata.paragraphRange}`]) {
    await expect(source.getByText(text, { exact: true })).toBeVisible();
  }
}

async function blankCanonicalForm(page: Page, definition: ProposalQuestionnaire) {
  await expect(page.getByRole("heading", { name: definition.title, exact: true })).toBeVisible();
  await sourceVisible(page, definition);
  await expect(page.getByRole("checkbox", { name: IDENTIFIED_CONSENT_STATEMENT, exact: true })).not.toBeChecked();
  await expect(page.getByLabel("Universitas asal", { exact: true })).toHaveValue("");
  await expect(page.locator('input[type="radio"][name^="answer_"]')).toHaveCount(rated(definition).length * 5);
  for (const [index, question] of definition.questions.entries()) {
    const group = page.getByRole("group", { name: `${index + 1}. ${question.text} (${question.required ? "wajib" : "opsional"})`, exact: true });
    await expect(group).toBeVisible();
    await expect(group).toContainText(`Sumber: ${question.sourceParagraph}${question.sourceItem ? ` · butir ${question.sourceItem}` : " · tidak diberi skor"}`);
    if (question.type === "rating") {
      expect(question).toMatchObject({ required: true, ratingMax: 5 });
      await expect(group.getByRole("radio")).toHaveCount(5);
      for (const [offset, label] of LIKERT_FIVE_LABELS.entries()) {
        const control = group.getByRole("radio", { name: `${offset + 1} · ${label}`, exact: true });
        await expect(control).toHaveAttribute("name", `answer_${question.id}`);
        await expect(control).toHaveValue(String(offset + 1));
        await expect(control).toBeEnabled();
        await expect(control).not.toBeChecked();
      }
    } else await expect(group.getByRole("textbox", { name: question.text, exact: true })).toHaveValue("");
    // The dimension heading must start the correct group, not merely occur somewhere on the page.
    const headings = group.locator("..").getByRole("heading");
    if (question.indicator && question.indicator !== definition.questions[index - 1]?.indicator) {
      await expect(headings).toHaveText([question.indicator]);
    } else await expect(headings).toHaveCount(0);
  }
}

async function fillAffiliation(page: Page, affiliation: Affiliation) {
  await page.getByLabel("Universitas asal", { exact: true }).fill(affiliation.university);
  await page.getByLabel("Fakultas", { exact: true }).fill(affiliation.faculty);
  await page.getByLabel("Program studi", { exact: true }).fill(affiliation.program);
}

async function fillRatings(page: Page, definition: ProposalQuestionnaire, count = rated(definition).length) {
  for (const [index, question] of rated(definition).slice(0, count).entries()) {
    const value = index % 5 + 1;
    await page.getByRole("group", { name: `${index + 1}. ${question.text} (wajib)`, exact: true })
      .getByRole("radio", { name: `${value} · ${LIKERT_FIVE_LABELS[value - 1]}`, exact: true }).check();
  }
}

async function readResponse(workflow: WorkflowData, formId: string, role: "student" | "lecturer") {
  const result = await workflow.db.query<{ response: StudentResearchResponse }>(
    "select to_jsonb(r) as response from public.student_research_responses r where organization_id = $1 and form_id = $2 and student_id = $3",
    [workflow.organizationId, formId, workflow.actors[role].id]);
  expect(result.rows).toHaveLength(1);
  return result.rows[0]!.response;
}

async function readOnly(page: Page) {
  await expect(page.getByText(locked, { exact: true })).toBeVisible();
  await expect(page.getByRole("main").getByRole("textbox")).toHaveCount(0);
  await expect(page.getByRole("main").getByRole("radio")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Simpan draft|Kirim final/ })).toHaveCount(0);
}

function expectedScore(definition: ProposalQuestionnaire) {
  const isNeeds = definition === needs;
  const items = definition === lecturerResponse ? 11 : 10;
  const total = definition === lecturerResponse ? 31 : 30;
  const maximum = items * 5;
  return {
    label: isNeeds ? "Deskripsi kebutuhan" : "Respons kepraktisan", answered: items, items, total, maximum,
    percentage: total / maximum * 100, purpose: definition.sourceMetadata.purpose, complete: true,
    category: isNeeds ? null : "Cukup praktis", meetsResponseThreshold: isNeeds ? null : false,
    dimensions: definition === studentResponse ? [
      { label: "Kognitif", answered: 4, items: 4, total: 10, maximum: 20, percentage: 50 },
      { label: "Afektif", answered: 3, items: 3, total: 8, maximum: 15, percentage: 8 / 15 * 100 },
      { label: "Konatif", answered: 3, items: 3, total: 12, maximum: 15, percentage: 80 },
    ] : [],
    interpretation: isNeeds
      ? "Ringkasan deskriptif kebutuhan, bukan kategori kepraktisan atau nilai kemampuan berpikir kritis."
      : "Kategori ini hanya menggambarkan kiriman respons pengguna. Simpulan kepraktisan model masih memerlukan respons dosen dan data observasi keterlaksanaan; angket bukan bukti efektivitas.",
  };
}

async function academicState(workflow: WorkflowData) {
  const actorIds = Object.values(workflow.actors).map((actor) => actor.id);
  // Read only fixture-owned academic scope. Deliberately never call createClass().
  const result = await workflow.db.query<{ state: Record<string, unknown[]> }>(`select jsonb_build_object(
    'classes', (select coalesce(jsonb_agg(to_jsonb(c) order by c.id), '[]') from public.classes c join public.courses o on o.id = c.course_id where o.organization_id = $1),
    'enrollments', (select coalesce(jsonb_agg(to_jsonb(e) order by e.id), '[]') from public.enrollments e where e.student_id = any($2::uuid[])),
    'teaching', (select coalesce(jsonb_agg(to_jsonb(t) order by t.id), '[]') from public.class_lecturers t where t.lecturer_id = any($2::uuid[])),
    'grades', (select coalesce(jsonb_agg(to_jsonb(s) order by s.id), '[]') from public.assessment_scores s where s.student_id = any($2::uuid[])),
    'critical_thinking', (select coalesce(jsonb_agg(to_jsonb(s) order by s.id), '[]') from public.critical_thinking_scores s where s.student_id = any($2::uuid[])),
    'exams', (select coalesce(jsonb_agg(to_jsonb(a) order by a.id), '[]') from public.exam_attempts a where a.student_id = any($2::uuid[])),
    'test_scores', (select coalesce(jsonb_agg(to_jsonb(s) order by s.id), '[]') from public.ct_test_scores s where s.organization_id = $1)
  ) as state`, [workflow.organizationId, actorIds]);
  return result.rows[0]!.state;
}

test("E2E ONLY · automatic proposal instruments → voluntary mixed responses → private exports → own withdrawal", async ({ workflow }, info) => {
  test.setTimeout(480_000);
  const forms = await workflow.db.query<{ form: StudentResearchForm }>(
    "select to_jsonb(f) as form from public.student_research_forms f where organization_id = $1 order by system_key", [workflow.organizationId]);
  const provisioned = forms.rows.map(({ form }) => form);
  const byKey = new Map(provisioned.map((form) => [form.system_key, form]));
  const academicBefore = await academicState(workflow);
  const studentAffiliation: Affiliation = { university: `${workflow.tag} Universitas asal sebenarnya`, faculty: "E2E Fakultas sosial", program: "E2E Pendidikan kewarganegaraan", provenance: "respondent_reported" };
  const lecturerAffiliation: Affiliation = { university: `${workflow.tag} Universitas dosen sebenarnya`, faculty: "E2E Fakultas pendidikan", program: "E2E Pendidikan dosen", provenance: "respondent_reported" };
  const suggestion = 'E2E sintetis: pertahankan pilihan "tidak setuju", jangan paksa jawaban positif.';
  const submissions = new Map<string, StudentResearchResponse>();

  await test.step("A new active organization already has exactly three published canonical forms and no academic membership", async () => {
    const organization = await workflow.db.query<{ is_active: boolean }>("select is_active from public.organizations where id = $1", [workflow.organizationId]);
    expect(organization.rows).toEqual([{ is_active: true }]);
    expect(academicBefore).toEqual({ classes: [], enrollments: [], teaching: [], grades: [], critical_thinking: [], exams: [], test_scores: [] });
    expect(provisioned, "Apply LOCAL migrations 0054 + 0055 + 0056 (activation) before running this workflow.").toHaveLength(3);
    expect(PROPOSAL_QUESTIONNAIRES.map((definition) => [definition.title, definition.audience, definition.sourceMetadata.appendix, rated(definition).length])).toEqual([
      ["Angket Analisis Kebutuhan Mahasiswa", "student", "11", 10], ["Angket Respons Mahasiswa", "student", "9", 10], ["Angket Respons Dosen", "lecturer", "8", 11],
    ]);
    expect(rated(studentResponse).map((question) => question.indicator)).toEqual([
      "Kognitif", "Kognitif", "Kognitif", "Kognitif", "Afektif", "Afektif", "Afektif", "Konatif", "Konatif", "Konatif",
    ]);
    expect(provisioned.flatMap((form) => form.questions.filter((question) => question.type === "rating"))).toHaveLength(31);
    for (const definition of PROPOSAL_QUESTIONNAIRES) {
      const form = byKey.get(definition.systemKey)!;
      expect(form).toMatchObject({ organization_id: workflow.organizationId, status: "published", created_by: null, version: 1,
        title: definition.title, instructions: definition.instructions, audience: definition.audience, system_key: definition.systemKey });
      expect(form.questions).toEqual(definition.questions);
      expect(form.source_metadata).toEqual(definition.sourceMetadata);
      expect(form.published_at).toBeTruthy();
    }
    const empty = await workflow.db.query("select id from public.student_research_responses where organization_id = $1", [workflow.organizationId]);
    expect(empty.rows).toEqual([]);
  });

  // Login returns only after the authenticated dashboard. No goto fallback, publication, or approval.
  const student = await workflow.open("student");
  await test.step("Both named student instruments are directly on the zero-enrollment dashboard", async () => {
    const main = student.getByRole("main");
    await expect(main.locator('a[href^="/app/student/research-forms/"]')).toHaveCount(2);
    for (const definition of [needs, studentResponse]) {
      await expect(main.getByRole("heading", { name: definition.title, exact: true })).toBeVisible();
      await expect(main.getByRole("link", { name: `Isi angket: ${definition.title}`, exact: true })).toHaveAttribute("href", `/app/student/research-forms/${byKey.get(definition.systemKey)!.id}`);
    }
    await expect(main.getByRole("heading", { name: lecturerResponse.title, exact: true })).toHaveCount(0);
    await checkpoint(student, info, "01-student-dashboard-no-classes");
  });

  for (const definition of [studentResponse, needs]) {
    await test.step(`Student completes ${definition.title} entirely through the UI with cyclic 1–5 choices`, async () => {
      if (definition === needs) await student.goto("/app/student/dashboard");
      await student.getByRole("link", { name: `Isi angket: ${definition.title}`, exact: true }).click();
      const form = byKey.get(definition.systemKey)!;
      await expect(student).toHaveURL(new RegExp(`/app/student/research-forms/${form.id}$`));
      await blankCanonicalForm(student, definition);
      const identity = student.getByRole("region", { name: "Identitas akun", exact: true });
      await expect(identity).toContainText(workflow.actors.student.identifier);
      await expect(identity).toContainText(workflow.organizationName);
      await fillAffiliation(student, studentAffiliation);
      await fillRatings(student, definition, 9);
      if (definition === studentResponse) await student.getByRole("textbox", { name: "Saran perbaikan", exact: true }).fill(suggestion);
      await student.getByRole("button", { name: "Simpan draft", exact: true }).click();
      await expect(student.getByRole("status").filter({ hasText: "Draft tersimpan · revisi" })).toBeVisible();
      await student.reload();
      await expect(student.getByLabel("Universitas asal", { exact: true })).toHaveValue(studentAffiliation.university);
      await expect(student.getByLabel("Fakultas", { exact: true })).toHaveValue(studentAffiliation.faculty);
      await expect(student.getByLabel("Program studi", { exact: true })).toHaveValue(studentAffiliation.program);
      if (definition === studentResponse) await expect(student.getByRole("textbox", { name: "Saran perbaikan", exact: true })).toHaveValue(suggestion);
      for (const [questionId, value] of Object.entries(cyclicAnswers(definition)).slice(0, 9)) {
        await expect(student.locator(`input[name="answer_${questionId}"][value="${value}"]`)).toBeChecked();
      }
      await expect(student.locator('input[name="answer_q10"]:checked')).toHaveCount(0);
      await expect(student.getByRole("checkbox", { name: IDENTIFIED_CONSENT_STATEMENT, exact: true })).not.toBeChecked();
      const draft = await readResponse(workflow, form.id, "student");
      expect(draft).toMatchObject({ status: "draft", identity_snapshot: null, consent_version: null, consent_statement: null, attested_at: null, submitted_at: null });
      expect(draft.answers).toEqual({ ...Object.fromEntries(Object.entries(cyclicAnswers(definition)).slice(0, 9)), ...(definition === studentResponse ? { q11: suggestion } : {}) });
      expect(draft.affiliation).toEqual(studentAffiliation);
      const hidden = await workflow.asActor("admin", (db) => db.query("select id from public.student_research_responses where id = $1", [draft.id]));
      expect(hidden.rows).toEqual([]);
      await checkpoint(student, info, `02-student-lampiran-${definition.sourceMetadata.appendix}-restored-draft`);

      await student.getByRole("radio", { name: finalIntent, exact: true }).check();
      await student.getByRole("button", { name: finalButton, exact: true }).click();
      await expect(student.getByText("Persetujuan ekspor beridentitas wajib diberikan saat kirim final.", { exact: true })).toBeVisible();
      await student.getByRole("checkbox", { name: IDENTIFIED_CONSENT_STATEMENT, exact: true }).check();
      await student.getByRole("button", { name: finalButton, exact: true }).click();
      await expect(student.getByText(`Jawab pertanyaan wajib: ${rated(definition)[9]!.text}`, { exact: true })).toBeVisible();
      // Values 1 and 2 are deliberately retained; no high/favorable seed or direct response RPC.
      await student.locator('input[name="answer_q10"][value="5"]').check();
      await student.getByRole("button", { name: finalButton, exact: true }).click();
      await readOnly(student);
      await student.reload();
      await readOnly(student);
      const score = student.getByRole("region", { name: "Ringkasan angket sesuai proposal", exact: true });
      if (definition === studentResponse) {
        await expect(score.getByText("10/10 butir terjawab · skor 30/50 · 60% · Cukup praktis", { exact: true })).toBeVisible();
        await expect(score.locator("dt")).toHaveText(["Kognitif", "Afektif", "Konatif"]);
        await expect(score.locator("dd")).toHaveText(["10/20 · 50%", "8/15 · 53,33%", "12/15 · 80%"]);
        await expect(score).toContainText("Simpulan kepraktisan model masih memerlukan respons dosen dan data observasi");
      } else {
        await expect(score.getByRole("heading", { name: "Deskripsi kebutuhan · bukan nilai akademik", exact: true })).toBeVisible();
        await expect(score.getByText("10/10 butir terjawab · skor 30/50 · 60%", { exact: true })).toBeVisible();
        await expect(score).not.toContainText(/Cukup praktis|Sangat praktis|Batas respons praktis/);
      }
      await score.scrollIntoViewIfNeeded();
      await checkpoint(student, info, `03-student-lampiran-${definition.sourceMetadata.appendix}-final`);
      submissions.set(definition.systemKey, await readResponse(workflow, form.id, "student"));
    });
  }

  const lecturer = await workflow.open("lecturer");
  await test.step("Lecturer sees only the lecturer instrument and submits all eleven own ratings via UI", async () => {
    const main = lecturer.getByRole("main");
    await expect(main.locator('a[href^="/app/lecturer/research-forms/"]')).toHaveCount(1);
    for (const definition of [needs, studentResponse]) await expect(main.getByRole("heading", { name: definition.title, exact: true })).toHaveCount(0);
    await expect(main.getByRole("heading", { name: lecturerResponse.title, exact: true })).toBeVisible();
    await checkpoint(lecturer, info, "04-lecturer-dashboard-own-instrument");
    await main.getByRole("link", { name: `Isi angket: ${lecturerResponse.title}`, exact: true }).click();
    await blankCanonicalForm(lecturer, lecturerResponse);
    await fillAffiliation(lecturer, lecturerAffiliation);
    await fillRatings(lecturer, lecturerResponse);
    // The optional suggestion stays blank, and must still be present as an empty CSV row.
    await lecturer.getByRole("radio", { name: finalIntent, exact: true }).check();
    await lecturer.getByRole("checkbox", { name: IDENTIFIED_CONSENT_STATEMENT, exact: true }).check();
    await lecturer.getByRole("button", { name: finalButton, exact: true }).click();
    await readOnly(lecturer);
    await lecturer.reload();
    await readOnly(lecturer);
    await expect(lecturer.getByRole("region", { name: "Ringkasan angket sesuai proposal" })).toContainText("11/11 butir terjawab · skor 31/55 · 56,36% · Cukup praktis");
    submissions.set(lecturerResponse.systemKey, await readResponse(workflow, byKey.get(lecturerResponse.systemKey)!.id, "lecturer"));
    await checkpoint(lecturer, info, "05-lecturer-own-final");
  });

  await test.step("All final records retain exact identity, audience, source, wording, low choices, and separate reported university", async () => {
    for (const definition of PROPOSAL_QUESTIONNAIRES) {
      const row = submissions.get(definition.systemKey)!;
      const form = byKey.get(definition.systemKey)!;
      const actor = workflow.actors[definition.audience];
      expect(row).toMatchObject({ status: "submitted", student_id: actor.id, organization_id: workflow.organizationId, withdrawn_at: null,
        consent_version: "identified-export-v2-proposal", consent_statement: IDENTIFIED_CONSENT_STATEMENT });
      expect(row.answers).toEqual({ ...cyclicAnswers(definition), ...(definition === studentResponse ? { q11: suggestion } : {}) });
      expect(row.form_snapshot).toEqual({ form_id: form.id, version: 1, title: definition.title, instructions: definition.instructions,
        questions: definition.questions, audience: definition.audience, system_key: definition.systemKey, source_metadata: definition.sourceMetadata });
      expect(row.identity_snapshot).toEqual({ profile_id: actor.id, full_name: actor.name, identifier: actor.identifier,
        account_institution_id: workflow.organizationId, account_institution_name: workflow.organizationName, provenance: "authenticated_profile" });
      expect(row.affiliation).toEqual(definition.audience === "student" ? studentAffiliation : lecturerAffiliation);
      expect(row.affiliation.university).not.toBe(row.identity_snapshot!.account_institution_name);
      expect(Date.parse(row.submitted_at!)).not.toBeNaN();
      expect(Date.parse(row.attested_at!)).not.toBeNaN();
      const retry = await workflow.asActor(definition.audience, (db) => db.query<{ response: StudentResearchResponse }>(
        "select to_jsonb(public.student_research_save_response($1, 0, $2::jsonb, $3::jsonb, true, true)) as response",
        [form.id, JSON.stringify({ q1: 5 }), JSON.stringify({ university: "E2E unwanted replacement", faculty: "E2E", program: "E2E" })]));
      expect(retry.rows[0]!.response).toEqual(row);
      await expect(workflow.asActor(definition.audience, (db) => db.query("update public.student_research_responses set answers = '{}' where id = $1", [row.id]))).rejects.toMatchObject({ code: "42501" });
    }
    expect(await academicState(workflow)).toEqual(academicBefore);
  });

  const admin = await workflow.open("admin");
  await test.step("Admin sees both audiences, actual university and source, without any publication or approval controls", async () => {
    for (const definition of PROPOSAL_QUESTIONNAIRES) {
      await admin.goto(`/app/admin/research-forms/${byKey.get(definition.systemKey)!.id}`);
      await expect(admin.getByRole("region", { name: "Definisi terpublikasi" })).toBeVisible();
      await expect(admin.getByRole("button", { name: /Publikasikan|Tutup penerimaan|Simpan draft|Setujui/ })).toHaveCount(0);
      await expect(admin.getByRole("checkbox")).toHaveCount(0);
      await sourceVisible(admin, definition);
    }
    await admin.goto("/app/admin/research-forms/submissions");
    await expect(admin.getByRole("heading", { name: "Kiriman mahasiswa & dosen", exact: true })).toBeVisible();
    await expect(admin.getByRole("link", { name: "Lihat seluruh jawaban", exact: true })).toHaveCount(3);
    await checkpoint(admin, info, "06-admin-both-audiences");
    for (const definition of PROPOSAL_QUESTIONNAIRES) {
      const row = submissions.get(definition.systemKey)!;
      const listing = admin.getByRole("listitem").filter({ has: admin.locator(`a[href="/app/admin/research-forms/submissions/${row.id}"]`) });
      for (const text of [row.identity_snapshot!.full_name, row.identity_snapshot!.identifier, row.affiliation.university, workflow.organizationName,
        `Kiriman ${definition.audience === "student" ? "mahasiswa" : "dosen"} · Lampiran ${definition.sourceMetadata.appendix} · Skala 1–5`]) await expect(listing).toContainText(text);
      await listing.getByRole("link", { name: "Lihat seluruh jawaban", exact: true }).click();
      await readOnly(admin);
      await sourceVisible(admin, definition);
      await expect(admin.getByRole("region", { name: "Afiliasi responden", exact: true })).toContainText(row.affiliation.university);
      const answers = admin.getByRole("region", { name: "Seluruh jawaban", exact: true });
      for (const [index, question] of definition.questions.entries()) {
        const heading = answers.getByRole("heading", { name: `${index + 1}. ${question.text}`, exact: true });
        await expect(heading).toBeVisible();
        await expect(heading.locator("..").getByText(String(row.answers[question.id] ?? "Tidak dijawab"), { exact: true })).toBeVisible();
      }
      await expect(admin.getByRole("button", { name: /Tarik persetujuan/ })).toHaveCount(0);
      await checkpoint(admin, info, `07-admin-lampiran-${definition.sourceMetadata.appendix}-detail`);
      await admin.goto("/app/admin/research-forms/submissions");
    }
  });

  await test.step("Identified CSV is complete; analysis JSON removes identity but preserves every answer, scale, source and independent score", async () => {
    const csv = readWorkflowCsv((await downloadBytes(admin, "Unduh seluruh jawaban beridentitas · CSV", info, "proposal-identified.csv")).toString("utf8"));
    expect(csv).toHaveLength(33); // 31 ratings plus both optional suggestions (including the blank one).
    const cells = new Map(csv.map((row) => [`${row.response_id}:${row.question_id}`, row]));
    expect(cells.size).toBe(33);
    for (const definition of PROPOSAL_QUESTIONNAIRES) {
      const row = submissions.get(definition.systemKey)!;
      const identity = row.identity_snapshot!;
      const source = definition.sourceMetadata;
      const score = expectedScore(definition);
      for (const question of definition.questions) {
        const cell = cells.get(`${row.id}:${question.id}`)!;
        expect(cell).toBeDefined();
        expect(Date.parse(cell.submitted_at!)).toBe(Date.parse(row.submitted_at!));
        expect(Date.parse(cell.attested_at!)).toBe(Date.parse(row.attested_at!));
        expect(cell).toEqual({
          response_id: row.id, form_id: row.form_id, form_version: "1", form_title: definition.title, form_instructions: definition.instructions,
          submitted_at: cell.submitted_at, profile_id: identity.profile_id, full_name: identity.full_name, identifier: identity.identifier,
          account_institution_id: workflow.organizationId, account_institution_name: workflow.organizationName, identity_provenance: "authenticated_profile",
          reported_university: row.affiliation.university, reported_faculty: row.affiliation.faculty, reported_program: row.affiliation.program,
          affiliation_provenance: "respondent_reported", consent_version: "identified-export-v2-proposal", consent_statement: IDENTIFIED_CONSENT_STATEMENT,
          attested_at: cell.attested_at, question_id: question.id, question_type: question.type, question_required: String(question.required),
          question_text: question.text, answer: String(row.answers[question.id] ?? ""), audience: definition.audience, system_key: definition.systemKey,
          source_document: source.document, source_sha256: source.sha256, source_appendix: source.appendix, source_purpose: source.purpose, source_phase: source.phase,
          question_indicator: question.indicator ?? "", question_source_paragraph: question.sourceParagraph, question_source_item: String(question.sourceItem ?? ""),
          rating_maximum: question.type === "rating" ? "5" : "", questionnaire_score: String(score.total), questionnaire_maximum: String(score.maximum),
          questionnaire_percentage: String(score.percentage), response_category: score.category ?? "", interpretation: score.interpretation,
        });
      }
    }
    const analysisText = (await downloadBytes(admin, "Analisis tersamar · JSON", info, "proposal-analysis.json")).toString("utf8");
    const analysis = JSON.parse(analysisText) as { privacy: string; count: number; captured_at: string; submissions: { submission_code: string; submitted_at: string }[] };
    expect(analysis.privacy).toBe("analysis");
    expect(analysis.count).toBe(3);
    expect(analysis.submissions).toHaveLength(3);
    expect(Date.parse(analysis.captured_at)).not.toBeNaN();
    for (const actor of Object.values(workflow.actors)) for (const identity of [actor.id, actor.name, actor.identifier]) expect(analysisText).not.toContain(identity);
    for (const field of ["full_name", "identifier", "profile_id", "student_id", "identity_snapshot", "account_institution_id", "account_institution_name"]) expect(analysisText).not.toContain(`"${field}":`);
    for (const definition of PROPOSAL_QUESTIONNAIRES) {
      const row = submissions.get(definition.systemKey)!;
      const record = analysis.submissions.find((item) => item.submission_code === `R-${row.id}`)!;
      expect(record).toBeDefined();
      expect(Date.parse(record.submitted_at)).toBe(Date.parse(row.submitted_at!));
      expect(record).toEqual({ submission_code: `R-${row.id}`, submitted_at: record.submitted_at, form: row.form_snapshot,
        affiliation: row.affiliation, answers: row.answers, score: expectedScore(definition),
        disclosure: "Kode kiriman, bukan identitas pribadi. Teks bebas dan kombinasi afiliasi perlu diperiksa kembali sebelum publikasi; ini bukan jaminan anonimitas." });
    }
    await checkpoint(admin, info, "08-admin-identified-and-analysis-exports");
  });

  await test.step("Wrong audiences cannot read or submit each other's forms, download data, or withdraw someone else's response", async () => {
    for (const [role, page, disallowed] of [["student", student, lecturerResponse], ["lecturer", lecturer, studentResponse]] as const) {
      const target = submissions.get(disallowed.systemKey)!;
      const visible = await workflow.asActor(role, (db) => db.query("select id from public.student_research_forms where organization_id = $1 and status = 'published' order by id", [workflow.organizationId]));
      expect(visible.rows.map((row: { id: string }) => row.id)).toEqual(provisioned.filter((form) => form.audience === role).map((form) => form.id).sort());
      expect((await workflow.asActor(role, (db) => db.query("select id from public.student_research_responses where id = $1", [target.id]))).rows).toEqual([]);
      await expect(workflow.asActor(role, (db) => db.query("select public.student_research_withdraw_response($1)", [target.id]))).rejects.toMatchObject({ code: "42501" });
      await expect(workflow.asActor(role, (db) => db.query("select public.student_research_save_response($1, 0, '{}'::jsonb, '{}'::jsonb, false, false)", [target.form_id]))).rejects.toMatchObject({ code: "42501" });
      await page.goto(`/app/${role}/research-forms/${target.form_id}`);
      await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan", exact: true })).toBeVisible();
      await page.goto(`/app/admin/research-forms/submissions/${target.id}`);
      await expect(page).toHaveURL(/\/app\/forbidden$/);
      for (const format of ["csv", "json"]) for (const privacy of ["identified", "analysis"]) {
        const denied = await page.request.get(`/api/research/student-forms/export?format=${format}&privacy=${privacy}`, { maxRedirects: 0 });
        expect(denied.status()).toBe(403);
        expect(denied.headers()["cache-control"]).toContain("no-store");
        expect(denied.headers()["content-disposition"]).toBeUndefined();
      }
    }
    // Another explicitly LOCAL synthetic student; never borrow a seeded/real account.
    // Each fixture retains its original ownership whitelist and separate finally cleanup.
    const other = await createWorkflowFixture();
    try {
      for (const row of submissions.values()) {
        await expect(other.asActor("student", (db) => db.query("select public.student_research_withdraw_response($1)", [row.id]))).rejects.toMatchObject({ code: "42501" });
      }
    } finally { await other.dispose(); }
    for (const definition of PROPOSAL_QUESTIONNAIRES) expect(await readResponse(workflow, byKey.get(definition.systemKey)!.id, definition.audience)).toEqual(submissions.get(definition.systemKey));
  });

  await test.step("Own withdrawal requires explicit confirmation, keeps immutable records, and changes neither enrollments nor grades", async () => {
    for (const [definition, page] of [[studentResponse, student], [lecturerResponse, lecturer]] as const) {
      const before = submissions.get(definition.systemKey)!;
      await page.goto(`/app/${definition.audience}/research-forms/${before.form_id}`);
      await page.getByRole("button", { name: "Tarik persetujuan penelitian", exact: true }).click();
      await expect(page.getByRole("checkbox", { name: withdrawalConsent, exact: true })).not.toBeChecked();
      await page.getByRole("button", { name: "Konfirmasi penarikan persetujuan", exact: true }).click();
      await expect(page.getByText("Konfirmasikan penarikan persetujuan terlebih dahulu.", { exact: true })).toBeVisible();
      expect(await readResponse(workflow, before.form_id, definition.audience)).toEqual(before);
      await page.getByRole("button", { name: "Batal, pertahankan persetujuan", exact: true }).click();
      await expect(page.getByRole("checkbox", { name: withdrawalConsent, exact: true })).toHaveCount(0);
      expect(await readResponse(workflow, before.form_id, definition.audience)).toEqual(before);
      await page.getByRole("button", { name: "Tarik persetujuan penelitian", exact: true }).click();
      await page.getByRole("checkbox", { name: withdrawalConsent, exact: true }).check();
      await page.getByRole("button", { name: "Konfirmasi penarikan persetujuan", exact: true }).click();
      await expect(page.getByRole("heading", { name: "Persetujuan ditarik", exact: true })).toBeVisible();
      await page.reload();
      await readOnly(page);
      const answers = page.getByRole("region", { name: "Seluruh jawaban", exact: true });
      for (const [index, question] of definition.questions.entries()) {
        const item = answers.getByRole("heading", { name: `${index + 1}. ${question.text}`, exact: true }).locator("..");
        await expect(item.getByText(String(before.answers[question.id] ?? "Tidak dijawab"), { exact: true })).toBeVisible();
      }
      await expect(page.getByRole("button", { name: /Tarik persetujuan|Konfirmasi penarikan/ })).toHaveCount(0);
      await expect(page.getByRole("region", { name: "Ringkasan angket sesuai proposal" })).toHaveCount(0);
      const after = await readResponse(workflow, before.form_id, definition.audience);
      expect(Date.parse(after.withdrawn_at!)).not.toBeNaN();
      expect(after).toEqual({ ...before, withdrawn_at: after.withdrawn_at }); // Including timestamps, revision, answers and both snapshots.
      const again = await workflow.asActor(definition.audience, (db) => db.query<{ response: StudentResearchResponse }>("select to_jsonb(public.student_research_withdraw_response($1)) as response", [before.id]));
      expect(again.rows[0]!.response).toEqual(after);
      await page.getByRole("heading", { name: "Persetujuan ditarik", exact: true }).scrollIntoViewIfNeeded();
      await checkpoint(page, info, `09-${definition.audience}-own-withdrawal`);
    }
    expect(await academicState(workflow)).toEqual(academicBefore);
    expect(await readResponse(workflow, byKey.get(needs.systemKey)!.id, "student")).toEqual(submissions.get(needs.systemKey));
  });

  await test.step("Withdrawn student and lecturer records disappear from admin list/detail and every future export", async () => {
    const remaining = submissions.get(needs.systemKey)!;
    await admin.goto("/app/admin/research-forms/submissions");
    await expect(admin.getByRole("link", { name: "Lihat seluruh jawaban", exact: true })).toHaveCount(1);
    await expect(admin.locator(`a[href="/app/admin/research-forms/submissions/${remaining.id}"]`)).toBeVisible();
    for (const definition of [studentResponse, lecturerResponse]) {
      const withdrawn = submissions.get(definition.systemKey)!;
      await expect(admin.locator(`a[href="/app/admin/research-forms/submissions/${withdrawn.id}"]`)).toHaveCount(0);
      expect((await workflow.asActor("admin", (db) => db.query("select id from public.student_research_responses where id = $1", [withdrawn.id]))).rows).toEqual([]);
      await admin.goto(`/app/admin/research-forms/submissions/${withdrawn.id}`);
      await expect(admin.getByRole("heading", { name: "Halaman tidak ditemukan", exact: true })).toBeVisible();
      await expect(admin.getByRole("region", { name: "Seluruh jawaban" })).toHaveCount(0);
      await admin.goto("/app/admin/research-forms/submissions");
    }
    for (const [privacy, csvLabel, jsonLabel] of [
      ["identified", "Unduh seluruh jawaban beridentitas · CSV", "Unduh seluruh snapshot beridentitas · JSON"],
      ["analysis", "Analisis tersamar · CSV", "Analisis tersamar · JSON"],
    ] as const) {
      const csvText = (await downloadBytes(admin, csvLabel, info, `after-withdrawal-${privacy}.csv`)).toString("utf8");
      const csv = readWorkflowCsv(csvText);
      expect(csv).toHaveLength(10);
      expect([...new Set(csv.map((row) => privacy === "identified" ? row.response_id : row.submission_code))]).toEqual([privacy === "identified" ? remaining.id : `R-${remaining.id}`]);
      const jsonText = (await downloadBytes(admin, jsonLabel, info, `after-withdrawal-${privacy}.json`)).toString("utf8");
      const json = JSON.parse(jsonText) as { count: number; privacy: string; submissions: Record<string, unknown>[] };
      expect(json.count).toBe(1);
      expect(json.privacy).toBe(privacy);
      expect(json.submissions).toHaveLength(1);
      expect(json.submissions[0]).toMatchObject(privacy === "identified"
        ? { id: remaining.id, answers: remaining.answers, form_snapshot: remaining.form_snapshot, questionnaire_score: expectedScore(needs) }
        : { submission_code: `R-${remaining.id}`, answers: remaining.answers, form: remaining.form_snapshot, score: expectedScore(needs) });
      for (const definition of [studentResponse, lecturerResponse]) {
        expect(csvText).not.toContain(submissions.get(definition.systemKey)!.id);
        expect(jsonText).not.toContain(submissions.get(definition.systemKey)!.id);
      }
    }
    await checkpoint(admin, info, "10-admin-withdrawn-excluded-future-exports");
  });
});