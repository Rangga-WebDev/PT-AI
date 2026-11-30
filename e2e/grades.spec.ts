/** @format */
import { expect, test } from "@playwright/test";
import { STUDENT_EMAIL, STUDENT_PASSWORD, STUDENT_STATE } from "./helpers/auth";

// Gunakan kelas demo lokal / kelas pengujian yang ditentukan; tidak mengubah nilai.
const CLASS_ID = process.env.E2E_GRADEBOOK_CLASS_ID ?? "22ec0b8c-bc19-4bda-a1c6-ea8f22ca476d";

// /dev/shm di Codespace hanya 64 MB; Chromium memakai direktori sementara
// agar tab tidak crash saat membaca halaman tabel.
test.use({ launchOptions: { args: ["--disable-dev-shm-usage"] } });

test.describe("rekap nilai per mahasiswa", () => {
  test("dosen membuka rincian mahasiswa dan mengunduh CSV", async ({ page }, testInfo) => {
    const response = await page.goto(`/app/lecturer/classes/${CLASS_ID}/grades`, { waitUntil: "domcontentloaded" });
    expect(response?.status()).toBe(200);
    await expect(page.getByRole("heading", { name: "Daftar nilai", exact: true })).toBeVisible();
    const student = page.locator(`a[href^="/app/lecturer/classes/${CLASS_ID}/grades/"]`).first();
    await expect(student).toBeVisible();
    await student.click();
    await expect(page.getByRole("heading", { name: /Rekap nilai ·/ })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Poin diperoleh / maksimum" })).toBeVisible();
    const downloadUrl = await page.getByRole("link", { name: "Unduh rekap mahasiswa (CSV)" }).getAttribute("href");
    const csv = await page.request.get(downloadUrl!);
    expect(csv.status()).toBe(200);
    expect(csv.headers()["content-type"]).toContain("text/csv");
    expect(csv.headers()["cache-control"]).toContain("no-store");
    expect(await csv.text()).toContain("Nilai 0–100");
    await page.screenshot({ path: testInfo.outputPath("rekap-dosen.png"), fullPage: true });
  });
});

test.describe("rekap nilai mahasiswa", () => {
  test.use({ storageState: STUDENT_STATE });
  test.skip(!STUDENT_EMAIL || !STUDENT_PASSWORD, "Kredensial mahasiswa belum ada");

  test("mahasiswa membuka rekap sendiri, bukan ekspor dosen", async ({ page }, testInfo) => {
    await page.goto("/app/student/dashboard", { waitUntil: "domcontentloaded" });
    await page.getByRole("link", { name: "Lihat semua nilai & rekap per tugas" }).click();
    await expect(page.getByRole("heading", { name: "Semua nilai saya" })).toBeVisible();
    await page.locator(`a[href="/app/student/classes/${CLASS_ID}/grades"]`).first().click();
    await expect(page.getByRole("heading", { name: "Rekap nilai saya" })).toBeVisible();
    await expect(page.getByRole("columnheader", { name: "Status", exact: true })).toBeVisible();
    expect((await page.request.get(`/api/lecturer/grades?classId=${CLASS_ID}`)).status()).toBe(403);
    await page.screenshot({ path: testInfo.outputPath("rekap-mahasiswa.png"), fullPage: true });
  });

  test("tabel nilai pada ponsel bergulir tanpa melebar ke luar halaman", async ({ page }, testInfo) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(`/app/student/classes/${CLASS_ID}/grades`, { waitUntil: "domcontentloaded" });
    await expect(page.getByRole("heading", { name: "Rekap nilai saya" })).toBeVisible();
    const table = page.getByRole("table", { name: /Rekap nilai per tugas/ });
    await expect(table).toBeVisible();
    expect(await table.evaluate((el) => getComputedStyle(el.parentElement!).overflowX)).toBe("auto");
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1)).toBe(true);
    await page.screenshot({ path: testInfo.outputPath("rekap-ponsel.png"), fullPage: true });
  });
});