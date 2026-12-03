/** @format */

import type { Page } from "@playwright/test";
import { E2E_ESSAY, E2E_MATERIAL } from "../fixtures/workflows-data";
import { checkpoint, downloadBytes, expect, test } from "../fixtures/workflows";
import { readWorkflowCsv } from "../fixtures/workflows-csv";

type Question = { id: string; kind: "pilihan_ganda" | "uraian"; prompt: string; options: string[]; points: string; correct_option: number | null; generator: string };
type Attempt = { id: string; answers: Record<string, string>; objective_score: string; essay_scores: Record<string, number>; essay_feedback: Record<string, string>; graded_by: string; submitted_at: string; auto_submitted: boolean };
const numberText = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 2 });

async function assertRecap(page: Page, title: string, earned: number, maximum: number, assessor: string) {
  const table = page.getByRole("table", { name: /Rekap nilai per tugas untuk/ });
  const row = table.getByRole("row").filter({ has: page.getByRole("link", { name: title, exact: true }) });
  await expect(row.getByRole("cell").nth(0)).toHaveText(`${numberText(earned)} / ${numberText(maximum)}`);
  await expect(row.getByRole("cell").nth(1)).toHaveText(numberText(earned / maximum * 100));
  await expect(row.getByRole("cell").nth(2)).toHaveText("Sudah dinilai");
  await expect(row.getByRole("cell").nth(3)).toHaveText(assessor);
}

test("E2E ONLY · material → mandiri assignment → real student answers → heuristic and lecturer grading recaps", async ({ workflow }, info) => {
  const classId = await workflow.createClass();
  const lecturer = await workflow.open("lecturer");
  await expect(lecturer.getByText("Mandiri — tanpa API AI eksternal. Gemini tidak dipanggil pada mode ini.", { exact: true })).toBeVisible();
  const base = `/app/lecturer/classes/${classId}`;
  const studentBase = `/app/student/classes/${classId}`;
  const title = `${workflow.tag} Tugas mandiri dari materi`;
  const materialTitle = `${workflow.tag} Materi demokrasi sintetis`;

  await test.step("Lecturer writes genuine class material through the UI", async () => {
    await lecturer.goto(`${base}/materials`);
    await lecturer.getByRole("button", { name: "+ Tambah materi", exact: true }).first().click();
    await lecturer.getByRole("button", { name: /Tulis materi Ketik langsung/ }).click();
    const panel = lecturer.getByRole("region", { name: "Tulis materi", exact: true });
    await panel.getByLabel("Judul", { exact: true }).fill(materialTitle);
    await panel.getByLabel("Isi materi", { exact: true }).fill(E2E_MATERIAL);
    await panel.getByRole("button", { name: "Simpan materi", exact: true }).click();
    await expect(panel.getByText("Materi tulisan berhasil disimpan.", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Tutup", exact: true }).click();
    const material = lecturer.getByRole("row").filter({ hasText: materialTitle });
    await material.getByRole("button", { name: "Terbitkan", exact: true }).click();
    await expect(material).toContainText("Terbit");
    await checkpoint(lecturer, info, "01-class-material-created");
  });
  const materials = await workflow.db.query<{ id: string; extracted_text: string; extraction_status: string }>("select id, extracted_text, extraction_status from public.learning_resources where class_id = $1 and title = $2", [classId, materialTitle]);
  expect(materials.rows).toHaveLength(1);
  const material = materials.rows[0]!;
  expect(material.extraction_status).toBe("succeeded");
  expect(material.extracted_text).toContain("Transparansi adalah keterbukaan informasi");

  await test.step("Create and publish an assignment with the actual mandiri engine", async () => {
    await lecturer.goto("/app/lecturer/dashboard");
    await lecturer.getByLabel("Kelas untuk agen").selectOption(classId);
    await lecturer.getByRole("link", { name: "Buka Buat tugas & soal", exact: true }).click();
    const settings = lecturer.getByRole("region", { name: "Buat sesi baru", exact: true });
    await settings.getByLabel("Judul", { exact: true }).fill(title);
    await settings.getByLabel("Jenis", { exact: true }).selectOption("tugas");
    // Context is UTC. Relative windows keep this replayable on any date.
    await settings.getByLabel("Sesi dibuka", { exact: true }).fill(new Date(Date.now() - 3_600_000).toISOString().slice(0, 16));
    await settings.getByLabel("Sesi ditutup", { exact: true }).fill(new Date(Date.now() + 86_400_000).toISOString().slice(0, 16));
    await settings.getByLabel("Waktu pengerjaan (menit)", { exact: true }).fill("60");
    await settings.getByLabel("Potongan waktu tiap keluar halaman (menit)", { exact: true }).fill("0");
    await settings.getByLabel("Petunjuk untuk mahasiswa", { exact: true }).fill("E2E SYNTHETIC ONLY. Jawab berdasarkan materi kelas; bukan ujian atau nilai penelitian nyata.");
    await settings.getByLabel("Modul sumber", { exact: true }).selectOption(material.id);
    await settings.getByLabel("Pilihan ganda", { exact: true }).fill("2");
    await settings.getByLabel("Bobot per PG", { exact: true }).fill("2");
    await settings.getByLabel("Uraian", { exact: true }).fill("1");
    await settings.getByLabel("Bobot per uraian", { exact: true }).fill("10");
    await settings.getByLabel("Penyusun soal", { exact: true }).selectOption("mandiri");
    await settings.getByRole("checkbox", { name: "Sesuaikan waktu pengerjaan otomatis dengan jumlah soal" }).uncheck();
    await settings.getByRole("button", { name: "Buat sesi", exact: true }).click();
    await expect(lecturer).toHaveURL(new RegExp(`/classes/${classId}/exams/[0-9a-f-]{36}$`));
    await expect(lecturer.getByRole("heading", { name: "Soal (3)", exact: true })).toBeVisible();
    await checkpoint(lecturer, info, "02-mandiri-generated-assignment-draft");
  });
  const examId = new URL(lecturer.url()).pathname.split("/").at(-1)!;
  const exam = await workflow.db.query("select status, kind, created_by, source_resource_id from public.exams where id = $1", [examId]);
  expect(exam.rows).toEqual([{ status: "draft", kind: "tugas", created_by: workflow.actors.lecturer.id, source_resource_id: material.id }]);
  const questions = await workflow.asActor("lecturer", (db) => db.query<Question>(`select q.id, q.kind, q.prompt, q.options, q.points, k.correct_option, k.generator
    from public.exam_questions q join public.exam_answer_keys k on k.question_id = q.id where q.exam_id = $1 order by q.position`, [examId]));
  expect(questions.rows).toHaveLength(3);
  expect(questions.rows.filter((q) => q.kind === "pilihan_ganda")).toHaveLength(2);
  expect(questions.rows.filter((q) => q.kind === "uraian")).toHaveLength(1);
  expect(new Set(questions.rows.map((q) => q.generator))).toEqual(new Set(["agen-mandiri-v1"]));
  await lecturer.getByRole("button", { name: "Terbitkan ke mahasiswa", exact: true }).click();
  await expect(lecturer.getByRole("button", { name: "Tarik ke draf", exact: true })).toBeVisible();

  const student = await workflow.open("student");
  await student.goto(`${studentBase}/exams`);
  await student.locator(`a[href="${studentBase}/exams/${examId}"]`).click();
  await student.getByRole("checkbox", { name: "Saya memahami aturan di atas.", exact: true }).check();
  await student.getByRole("button", { name: "Mulai mengerjakan", exact: true }).click();
  await expect(student.getByRole("button", { name: "Kumpulkan", exact: true })).toBeVisible();
  const keysDenied = await workflow.asActor("student", (db) => db.query("select k.question_id from public.exam_answer_keys k join public.exam_questions q on q.id = k.question_id where q.exam_id = $1", [examId]));
  expect(keysDenied.rows).toEqual([]);
  const chosen: Record<string, string> = {};
  let objective = 0;
  let firstMcq = true;
  for (const q of questions.rows) {
    // The student order is shuffled; locate by actual prompt, never nth(question).
    const item = student.locator("ol > li").filter({ hasText: q.prompt });
    await expect(item).toHaveCount(1);
    if (q.kind === "pilihan_ganda") {
      expect(q.correct_option).not.toBeNull();
      // One correct and one deliberately wrong answer detect hardcoded full scores.
      const index = firstMcq ? q.correct_option! : (q.correct_option! + 1) % q.options.length;
      if (firstMcq) objective += Number(q.points);
      firstMcq = false;
      chosen[q.id] = String(index);
      const label = q.options[index]!.replace(/\s+/g, " ").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      await item.getByRole("radio", { name: new RegExp(`^[A-Z]\\.\\s*${label}$`) }).check();
    } else {
      chosen[q.id] = E2E_ESSAY;
      // Actual keystrokes respect the exam's paste/copy restrictions.
      await item.getByRole("textbox").pressSequentially(E2E_ESSAY);
    }
  }
  await expect(student.getByText(/Terjawab 3\/3/)).toBeVisible();
  await checkpoint(student, info, "03-student-real-answers-before-submit");
  student.once("dialog", (dialog) => dialog.accept());
  await student.getByRole("button", { name: "Kumpulkan", exact: true }).click();
  await expect(student.getByText("Jawaban sudah dikumpulkan.", { exact: true })).toBeVisible();
  await expect(student.getByRole("textbox")).toHaveCount(0);
  const attempts = await workflow.db.query<Attempt>("select id, answers, objective_score, essay_scores, essay_feedback, graded_by, submitted_at, auto_submitted from public.exam_attempts where exam_id = $1 and student_id = $2", [examId, workflow.actors.student.id]);
  expect(attempts.rows).toHaveLength(1);
  const attempt = attempts.rows[0]!;
  expect(attempt.answers).toEqual(chosen);
  expect(Number(attempt.objective_score)).toBe(objective);
  expect(attempt.submitted_at).toBeTruthy();
  expect(attempt.auto_submitted).toBe(false);
  expect(attempt.graded_by).toBe("agen");
  const essay = questions.rows.find((q) => q.kind === "uraian")!;
  expect(attempt.essay_scores[essay.id]).toBeGreaterThanOrEqual(0);
  expect(attempt.essay_scores[essay.id]).toBeLessThanOrEqual(Number(essay.points));
  expect(attempt.essay_feedback[essay.id]).toMatch(/estimasi heuristik/i);
  const total = objective + attempt.essay_scores[essay.id]!;
  const maximum = questions.rows.reduce((sum, q) => sum + Number(q.points), 0);
  await expect(student.getByText(/Perkiraan agen; dosen dapat meninjau dan mengubahnya/)).toBeVisible();
  await checkpoint(student, info, "04-student-submitted-heuristic-result");

  await lecturer.reload();
  const result = lecturer.getByRole("region", { name: "Hasil pengerjaan (1)", exact: true }).getByRole("row").filter({ hasText: workflow.actors.student.identifier });
  await expect(result).toContainText(workflow.actors.student.name);
  await expect(result).toContainText("estimasi heuristik (bukan AI terlatih)");
  await expect(result.getByRole("cell").last()).toHaveText(`${total} / ${maximum} · ${(total / maximum * 100).toFixed(1)}`);
  await checkpoint(lecturer, info, "05-lecturer-heuristic-results");
  await student.getByRole("link", { name: "Lihat rekap nilai semua tugas", exact: true }).click();
  await assertRecap(student, title, total, maximum, "Agen · belum ditinjau");
  await lecturer.goto(`${base}/grades/${workflow.actors.student.id}`);
  await assertRecap(lecturer, title, total, maximum, "Agen · belum ditinjau");

  await test.step("Lecturer reviews and changes only the owned student's essay score", async () => {
    await lecturer.goto(`${base}/exams/${examId}`);
    await result.locator("summary").click();
    await expect(result).toContainText(E2E_ESSAY);
    await result.getByLabel("Skor (0–10)", { exact: true }).fill("7.5");
    await result.getByRole("button", { name: "Simpan skor uraian", exact: true }).click();
    await expect(result.getByText("Skor uraian disimpan.", { exact: true })).toBeVisible();
    await expect(result).toContainText("dinilai dosen");
  });
  const reviewed = await workflow.db.query<Attempt>("select id, answers, objective_score, essay_scores, essay_feedback, graded_by, submitted_at, auto_submitted from public.exam_attempts where id = $1", [attempt.id]);
  expect(reviewed.rows[0]!.answers).toEqual(chosen);
  expect(reviewed.rows[0]!.graded_by).toBe("dosen");
  expect(reviewed.rows[0]!.essay_scores).toEqual({ [essay.id]: 7.5 });
  expect(Number(reviewed.rows[0]!.objective_score)).toBe(objective);

  // The actual submitExam action already runs heuristic grading. Do NOT clear it
  // to manufacture a batch candidate; prove the explicit batch preserves review.
  await lecturer.goto(`${base}/agents#penilaian`);
  await lecturer.getByRole("checkbox", { name: "Saya memahami ini akan menyimpan estimasi nilai dan akan meninjau hasilnya.", exact: true }).check();
  await lecturer.getByRole("button", { name: "Proses jawaban belum dinilai", exact: true }).click();
  await expect(lecturer.getByRole("status").filter({ hasText: "0 estimasi nilai baru berhasil disimpan" })).toBeVisible();
  const preserved = await workflow.db.query("select essay_scores, graded_by from public.exam_attempts where id = $1", [attempt.id]);
  expect(preserved.rows).toEqual([{ essay_scores: { [essay.id]: 7.5 }, graded_by: "dosen" }]);
  await checkpoint(lecturer, info, "06-batch-grading-preserves-lecturer-score");

  const finalTotal = objective + 7.5;
  await lecturer.goto(`${base}/grades/${workflow.actors.student.id}`);
  await assertRecap(lecturer, title, finalTotal, maximum, "Dosen");
  await checkpoint(lecturer, info, "07-lecturer-final-recap");
  const csv = readWorkflowCsv((await downloadBytes(lecturer, "Unduh rekap mahasiswa (CSV)", info, "actual-student-grades.csv")).toString("utf8"));
  expect(csv).toHaveLength(1);
  expect(csv[0]).toMatchObject({ Nama: workflow.actors.student.name, NIM: workflow.actors.student.identifier, "Tugas/aktivitas": title, "Poin diperoleh": String(finalTotal), "Poin maksimum": String(maximum), Penilai: "dosen" });
  await student.goto(`${studentBase}/grades`);
  await assertRecap(student, title, finalTotal, maximum, "Dosen");
  await checkpoint(student, info, "08-student-final-recap");
  expect((await student.request.get(`/api/lecturer/grades?classId=${classId}`, { maxRedirects: 0 })).status()).toBe(403);
});