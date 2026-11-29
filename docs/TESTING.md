<!-- @format -->

# TESTING — PINTARA Learning Management System

## 1. Toolchain (LOCK-TECH-024)

| Lapisan                                        | Alat                                                                               | Konfigurasi            |
| ---------------------------------------------- | ---------------------------------------------------------------------------------- | ---------------------- |
| Unit test                                      | Vitest 4                                                                           | `vitest.config.mts`    |
| Component test                                 | React Testing Library + jest-dom + user-event                                      | `src/test/setup.ts`    |
| End-to-end                                     | Playwright — project `setup`, `guest`, `student`, `lecturer` dengan `storageState` | `playwright.config.ts` |
| Database/RLS test                              | pgTAP via driver `pg` — `npm run test:db` (**247/247 lulus**)                      | `supabase/tests/`      |
| Business logic Server Actions / Route Handlers | Vitest — skema Zod & guard peran (PHASE 5)                                         | Vitest                 |

## 2. Perintah

| Perintah             | Fungsi                                                           |
| -------------------- | ---------------------------------------------------------------- |
| `npm run test`       | Menjalankan seluruh unit + component test sekali                 |
| `npm run test:watch` | Mode watch untuk pengembangan                                    |
| `npm run test:e2e`   | Playwright E2E; otomatis menyalakan dev server di localhost:3000 |

Prasyarat E2E sekali saja: `npx playwright install chromium`.

## 3. Konvensi

1. Unit test dikolokasi dengan source-nya: `src/lib/utils.test.ts` di samping `src/lib/utils.ts`.
2. Test halaman App Router diletakkan di `src/test/` (folder `src/app/` dijaga hanya berisi file routing) — contoh: `src/test/home-page.test.tsx`.
3. File E2E berada di `e2e/*.spec.ts`; Vitest hanya memindai `src/**/*.test.{ts,tsx}` sehingga tidak bentrok dengan Playwright.
4. Import Vitest eksplisit (`import { describe, it, expect } from "vitest"`) — tanpa globals, agar sesuai TypeScript strict.
5. Nama test dan assertion message menggunakan Bahasa Indonesia.
6. Setiap fase wajib menjalankan test nyata sebelum klaim selesai (Definition of Done butir 20).
7. Query RTL memprioritaskan role/label yang accessible (`getByRole`) — sekaligus menjaga aksesibilitas markup.

## 4. Status Saat Ini (migrasi 0027)

| Suite                                 | Jumlah   | Hasil terakhir     |
| ------------------------------------- | -------- | ------------------ |
| Unit dan component (Vitest)           | 229 test | ✅ lulus           |
| SQL/pgTAP (18 berkas)                 | 247 test | ✅ lulus           |
| E2E (guest, student, lecturer, admin) | 99 test  | ⚠️ lihat butir 4.1 |

Angka pgTAP terbaru: `unit-versioning` 21, `learning-materials` 17, `learning-sessions` 14, `announcements` 13, `soft-delete-visibility` 16, `ai-material-drafts` 16, `storage-security` 18, `structured-response` 11.

### 4.1 E2E terhambat cold-route loading, bukan regresi aplikasi

Pada mesin pengembangan dengan RAM bebas terbatas (**443 MB dari 7.896 MB** saat pengukuran), sebagian spec gagal dengan `page.goto: Timeout 30000ms`. Penyebabnya bukan aplikasi maupun basis data:

| Pengukuran                                | Hasil      |
| ----------------------------------------- | ---------- |
| Supabase `/auth/v1/health`                | 105–955 ms |
| `/login` permintaan pertama (cold)        | 19.810 ms  |
| `/login` permintaan berikutnya (warm)     | 55 ms      |
| `/app/student/dashboard` (redirect proxy) | 32 ms      |

`next start` memuat bundel rute pada akses pertama. Di bawah tekanan memori, pemuatan itu melampaui `navigationTimeout` 30 detik pada rute berat. Kegagalannya deterministik — `--workers=1` menghasilkan **id test yang sama persis** dengan eksekusi 4 worker — karena yang menentukan adalah spec mana yang pertama menyentuh tiap rute, bukan keacakan penjadwalan.

Bukti bahwa kode aplikasi tidak terlibat: `git diff HEAD -- src/` kosong sejak eksekusi 99/99 terakhir, dan `/login` ikut gagal padahal halaman itu tidak menyentuh satu pun objek basis data yang berubah.

`navigationTimeout` **sengaja tidak dinaikkan**. Menaikkannya menyembunyikan gejala tanpa memperbaiki apa pun dan menghapus sinyal performa yang berguna. Jalankan E2E pada mesin dengan memori bebas memadai.

### Aksesibilitas diuji mesin, bukan diasumsikan

`e2e/accessibility.spec.ts` menjalankan `@axe-core/playwright` pada delapan halaman kunci dan **menggagalkan pengujian** pada pelanggaran serious atau critical. Audit pertamanya menemukan kegagalan kontras nyata pada token `text-subtle` di seluruh halaman — token itu yang diperbaiki, bukan ambang pengujiannya yang diturunkan.

Pemeriksaan yang tidak dapat dilakukan mesin (urutan fokus yang masuk akal, kejelasan pesan galat, nama accessible yang bermakna) tetap menjadi tanggung jawab peninjau manusia. Nol pelanggaran axe **bukan** berarti aplikasi pasti dapat diakses.

### Header keamanan diverifikasi pada server yang berjalan

`npm run check:headers` memeriksa enam header pada halaman publik, halaman masuk, dan halaman terproteksi. Nilai CSP tidak dapat diperiksa dari konfigurasi saja karena nonce-nya dibuat per permintaan.

Berkas pengujian PHASE 14: `src/test/research-governance.test.ts`, `supabase/tests/research-governance.test.sql`, `e2e/consent.spec.ts`.

### Hak eksekusi fungsi ikut diuji, bukan hanya policy baris

PostgreSQL memberikan `EXECUTE` kepada `PUBLIC` secara bawaan. Fungsi `security definer` yang membungkus schema `research` karena itu harus dicabut haknya secara eksplisit, dan pencabutan itu diuji langsung dengan `has_function_privilege('authenticated', ..., 'execute')`. Tanpa uji ini, batas schema yang dibangun untuk memisahkan data penelitian dapat ditembus tanpa ada policy yang dilanggar.

Berkas pengujian PHASE 13: `src/test/analytics-aggregate.test.ts`, `supabase/tests/analytics-access.test.sql`, `e2e/analytics.spec.ts`.

### Analitik diuji tanpa bergantung pada urutan spec

`critical_thinking_scores` hanya terisi ketika dosen menilai rubrik berkriteria, sehingga tampilan analitik tidak boleh diuji dengan berharap spec lain sudah berjalan lebih dulu. `e2e/fixtures/analytics.ts` menyiapkan satu pengukuran bernilai tetap dan satu peristiwa langsung lewat service role, sehingga hasilnya sama pada setiap eksekusi.

Berkas pengujian PHASE 12: `src/test/revision-reflection.test.ts`, `supabase/tests/revision-reflection.test.sql`, `e2e/revision.spec.ts`.

### Append-only punya dua lapis, dan keduanya harus diuji

Dari sesi mahasiswa, percobaan `update public.revisions` **tidak melempar error** — tidak ada policy UPDATE, sehingga RLS membuat perintah itu tidak mengenai baris mana pun. Trigger `prevent_mutation()` baru terlihat bekerja dari koneksi istimewa yang melewati RLS.

Menguji satu lapis saja menyesatkan: `throws_ok` dari sesi mahasiswa akan gagal dan membuat orang mengira triggernya tidak terpasang. `revision-reflection.test.sql` karena itu menguji keduanya — RLS dengan memeriksa isi baris tidak berubah, trigger dengan `throws_ok` sebagai `service_role`.

### E2E berjalan di atas server produksi

`playwright.config.ts` menyalakan `npm run build && npm run start`, bukan `next dev`. Turbopack mengompilasi route pada akses pertama, sehingga E2E di atas dev server mengukur waktu kompilasi dan bukan perilaku aplikasi — halaman perancang materi sempat melewati 60 detik dan satu rangkaian penuh memakan 6,6 menit. Dengan server produksi, rangkaian yang sama selesai dalam 1,4 menit. Efek sampingnya menguntungkan: E2E menguji artefak yang benar-benar dirilis.

### Menguji alur dua peran

`e2e/mastery.spec.ts` harus melibatkan mahasiswa **dan** dosen dalam satu alur: mahasiswa mengirim respons awal, dosen menilai, lalu tahap berikutnya terbuka. Spec berjalan pada project `student`, dan langkah dosen memakai `browser.newContext({ storageState: "playwright/.auth/lecturer.json" })`. Id respons awal diambil dari database lewat `findBaselineAttemptId()` supaya pengujian tidak bergantung pada urutan antrean review yang ikut memuat data uji lain.

### Menguji AI tanpa memanggil penyedia

E2E berjalan dengan `AI_PROVIDER_MODE=fake` yang diatur `playwright.config.ts`, sehingga hasilnya deterministik dan kuota tier gratis tidak terpakai. Provider palsu sengaja mengembalikan satu kutipan sah dan satu kutipan di luar source pack agar penandaan `is_traceable = false` ikut teruji.

Integrasi Gemini yang sebenarnya diuji terpisah lewat `npm run ai:check`: embedding 1536 dimensi, retrieval berbasis sesi mahasiswa, batas akses tanpa sesi, dan structured output.

Catatan: `models.list` pada Gemini tetap mengembalikan 200 OK meskipun project diblokir, sehingga endpoint itu tidak sah dipakai sebagai uji kesehatan kunci.

### Menguji data yang tidak dapat dibatalkan

`attempts` dan `source_verifications` bersifat append-only; trigger `prevent_mutation()` menolak UPDATE maupun DELETE dari koneksi mana pun, termasuk `service_role`. Karena itu pengujian tidak dapat membersihkan hasilnya.

Solusinya: `e2e/fixtures/learning-content.ts` membuat **unit, kasus, aktivitas, sumber, dan klaim sekali pakai** pada setiap eksekusi, sehingga `attempt.spec.ts` dan `verification.spec.ts` selalu bermula dari keadaan kosong. Spesifikasi lain dilarang mengirim baseline atau verifikasi agar tidak merusak keadaan bersama.

`plan(n)` pada berkas pgTAP diperiksa runner: jumlah test yang benar-benar berjalan harus sama dengan angka pada plan, agar berkas yang berhenti di tengah jalan tidak lolos diam-diam.

### Catatan pengujian yang mudah menyesatkan

- Zod v4 `.uuid()` menolak UUID di luar versi 1–8; gunakan UUID v4 yang sah pada fixture.
- Playwright memperlakukan `<option>` sebagai tidak terlihat, sehingga `getByText(...).first()` dapat memilih opsi select dan gagal. Persempit asersi ke elemen daftar.
- `page.url()` tepat setelah `click()` dapat masih berisi URL lama; tunggu dengan `expect(page).toHaveURL()`.
- `testMatch` setiap project Playwright bersifat eksplisit — berkas spec baru harus didaftarkan atau tidak akan pernah dijalankan.

## 5. Rencana Berikutnya

- PHASE 10: pengujian batas peran AI (attempt-first, larangan jawaban final, keterlacakan kutipan).
- PHASE 11: pengujian pembukaan tahap berbasis kriteria kinerja.
- PHASE 12: pengujian revisi sebagai versi baru tanpa menimpa baseline.
