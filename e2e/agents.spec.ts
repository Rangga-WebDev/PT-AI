/** @format */
import { expect, test } from "@playwright/test";
import { STUDENT_EMAIL, STUDENT_PASSWORD, STUDENT_STATE } from "./helpers/auth";

const CLASS_ID = process.env.E2E_GRADEBOOK_CLASS_ID ?? "22ec0b8c-bc19-4bda-a1c6-ea8f22ca476d";
const TEXT = [
  "Pancasila adalah dasar negara Indonesia yang menjadi pedoman kehidupan bersama masyarakat.",
  "Demokrasi merupakan pemerintahan dengan kedaulatan rakyat yang dijalankan menurut konstitusi.",
  "Konstitusi adalah hukum dasar yang mengatur kekuasaan negara dan hak warga negara.",
  "Musyawarah adalah proses pertukaran alasan dan pendapat untuk mencapai keputusan bersama.",
  "Hak asasi manusia merupakan hak dasar manusia yang perlu dilindungi tanpa diskriminasi.",
  "Demokrasi perlu melindungi hak asasi manusia agar warga dapat menyampaikan pendapat dengan aman.",
  "Musyawarah dalam demokrasi memberi ruang untuk memeriksa bukti dan kepentingan masyarakat.",
].join("\n");

test.use({launchOptions:{args:["--disable-dev-shm-usage"]}});

test("dashboard menyediakan pintasan dan alat mandiri tetap bekerja tanpa jaringan",async({page,context},testInfo)=>{
  await page.goto('/app/lecturer/dashboard',{waitUntil:'domcontentloaded'});
  await expect(page.getByRole('heading',{name:'Agen AI dosen'})).toBeVisible();
  await page.getByLabel('Kelas untuk agen').selectOption(CLASS_ID);
  await page.getByRole('link',{name:'Buka Draf modul mandiri'}).click();
  await expect(page.getByRole('heading',{name:'Alat dosen mandiri'})).toBeVisible();
  await page.setViewportSize({width:390,height:844});
  await page.getByRole('textbox',{name:'Teks sumber',exact:true}).fill(TEXT);
  await context.setOffline(true);
  await page.getByRole('button',{name:'Siapkan draf modul'}).click();
  await expect(page.getByRole('region',{name:'Hasil draf modul'})).toContainText('Pancasila');
  await page.getByRole('button',{name:'Buat draf soal campuran'}).click();
  await expect(page.getByRole('region',{name:'Hasil draf soal'})).toContainText('pilihan ganda');
  await page.getByRole('button',{name:'Pratinjau coach dosen'}).click();
  await expect(page.getByRole('region',{name:'Hasil panduan coach'})).toContainText('Interpretasi');
  await page.getByRole('button',{name:'Pratinjau video',exact:true}).click();
  const video = page.getByRole('region',{name:'Hasil pratinjau video'});
  await expect(video).toBeVisible();
  await expect(video.getByText('Transkrip slide',{exact:true})).toBeVisible();
  await video.getByRole('button',{name:'Berikutnya →',exact:true}).click();
  await expect(video.getByText(/2\//).first()).toBeVisible();
  await video.getByRole('button',{name:'← Sebelumnya',exact:true}).click();
  await expect(video.getByText(/1\//).first()).toBeVisible();
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('agen-mandiri-ponsel.png'),fullPage:true});
  await context.setOffline(false);
});

test.describe('akses mahasiswa tetap terpisah',()=>{
 test.use({storageState:STUDENT_STATE});
 test.skip(!STUDENT_EMAIL||!STUDENT_PASSWORD,'Akun uji mahasiswa belum tersedia');
 test('mahasiswa tidak memperoleh pusat agen dosen',async({page})=>{
  await page.goto('/app/lecturer/agents',{waitUntil:'domcontentloaded'});
  await expect(page).toHaveURL(/\/app\/forbidden/);
 });
});