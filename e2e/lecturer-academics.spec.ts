/** @format */

import { expect, test } from "@playwright/test";
import { createAcademicFixture } from "./fixtures/lecturer-academics";

// Dedicated opt-in config, never the existing authenticated/live projects.
test("dosen membuat seluruh struktur, kelas sendiri, lalu menerbitkan dan melihat kode gabung", async ({ page }, info) => {
  test.setTimeout(180_000);
  const fixture = await createAcademicFixture();
  try {
    await page.goto("/login");
    await page.getByLabel("Surel institusi").fill(fixture.email);
    await page.getByLabel("Kata sandi", { exact: true }).fill(fixture.password);
    await page.getByRole("button", { name: "Masuk", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/lecturer\/dashboard$/);
    await page.goto("/app/lecturer/classes");
    await page.getByRole("link", { name: "Kelola akademik / buat kelas" }).click();
    await expect(page.getByRole("heading", { name: "Akademik saya", exact: true })).toBeVisible();
    await expect(page.getByText("Institusi Uji Akademik", { exact: true })).toBeVisible();
    await expect(page.getByText(/tidak menentukan atau membuktikan asal universitas mahasiswa/)).toBeVisible();
    const faculty = page.getByRole("region", { name: "Fakultas", exact: true });
    await faculty.getByLabel("Nama fakultas").fill("Fakultas Mandiri");
    await faculty.getByLabel("Kode", { exact: true }).fill("MANDIRI");
    await faculty.getByRole("button", { name: "Tambah fakultas" }).click();
    await expect(faculty.getByText("Fakultas berhasil ditambahkan di institusi Anda.")).toBeVisible();

    const program = page.getByRole("region", { name: "Program studi / jurusan", exact: true });
    await expect(program.getByLabel("Fakultas").locator("option")).toHaveCount(1);
    await program.getByLabel("Fakultas").selectOption({ label: "MANDIRI · Fakultas Mandiri" });
    await program.getByLabel("Nama program studi").fill("Jurusan Mandiri");
    await program.getByLabel("Kode", { exact: true }).fill("MANDIRI");
    await program.getByRole("button", { name: "Tambah program studi" }).click();
    await expect(program.getByText("Program studi / jurusan berhasil ditambahkan.")).toBeVisible();

    const course = page.getByRole("region", { name: "Mata kuliah", exact: true });
    await expect(course.getByLabel("Program studi").locator("option")).toHaveCount(1);
    await course.getByLabel("Nama mata kuliah").fill("Kuliah Mandiri");
    await course.getByLabel("Kode", { exact: true }).fill("MANDIRI");
    await course.getByLabel("SKS").fill("3");
    await course.getByRole("button", { name: "Tambah mata kuliah" }).click();
    await expect(course.getByText("Mata kuliah berhasil ditambahkan.")).toBeVisible();

    const period = page.getByRole("region", { name: "Periode akademik", exact: true });
    await period.getByLabel("Nama periode").fill("Periode Mandiri");
    await period.getByLabel("Kode", { exact: true }).fill("MANDIRI");
    await period.getByLabel("Tanggal mulai").fill("2027-01-01");
    await period.getByLabel("Tanggal selesai").fill("2027-06-01");
    await period.getByRole("button", { name: "Tambah periode" }).click();
    await expect(period.getByText("Periode akademik berhasil ditambahkan.")).toBeVisible();
    await page.screenshot({ path: info.outputPath("01-lecturer-own-academic-structure.png"), fullPage: false });

    const classroom = page.getByRole("region", { name: "Buat kelas", exact: true });
    await expect(classroom.getByLabel("Mata kuliah").locator("option")).toHaveCount(1);
    await expect(classroom.getByLabel("Periode akademik").locator("option")).toHaveCount(1);
    await expect(page.locator("option").filter({ hasText: "FOREIGN" })).toHaveCount(0);
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(1);
    await classroom.getByLabel("Kelas", { exact: true }).fill("A");
    await classroom.getByRole("button", { name: "Buat kelas", exact: true }).click();
    await expect(page).toHaveURL(/\/app\/lecturer\/classes\/[0-9a-f-]+$/);
    const classId = new URL(page.url()).pathname.split("/").at(-1)!;
    await expect(page.getByRole("heading", { name: "Kuliah Mandiri A", exact: true })).toBeVisible();
    const { rows } = await fixture.db.query("select c.status, c.created_by, cl.lecturer_id, cl.assigned_by, cl.role_in_class from public.classes c join public.class_lecturers cl on cl.class_id = c.id where c.id = $1", [classId]);
    expect(rows).toEqual([{ status: "draft", created_by: fixture.userId, lecturer_id: fixture.userId, assigned_by: fixture.userId, role_in_class: "coordinator" }]);
    await page.getByRole("button", { name: "Terbitkan kelas", exact: true }).click();
    await page.getByRole("button", { name: "Ya, terbitkan", exact: true }).click();
    await expect(page.getByText("Terbit", { exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Buka Mahasiswa untuk kode bergabung dan persetujuan peserta." }).click();
    await expect(page.getByLabel("Kode gabung", { exact: true })).toHaveValue(/^[A-F0-9]{12}$/);
    await page.screenshot({ path: info.outputPath("02-published-class-join-code.png"), fullPage: false });
    await page.goto("/app/lecturer/academics");
    await expect(page.getByRole("link", { name: "Kuliah Mandiri A", exact: true })).toHaveAttribute("href", `/app/lecturer/classes/${classId}`);
  } finally { await fixture.dispose(); }
});