# Layanan mandiri akademik dosen

Rute `/app/lecturer/academics` menggunakan institusi profil yang sedang masuk.
Fakultas, program studi/jurusan, mata kuliah, dan periode adalah data bersama
institusi, bukan daftar tetap. Kelas hanya ditampilkan kepada pengampunya.
Institusi akun bukan bukti asal universitas mahasiswa. Koreksi penempatan akun
tetap dilakukan administrator; tidak ada pemindahan institusi melalui halaman ini.

## Batas wewenang

- RPC `create_lecturer_faculty`, `create_lecturer_study_program`,
  `create_lecturer_academic_period`, dan `create_lecturer_course` memeriksa profil
  aktif, institusi aktif, dan penugasan peran dosen aktif di institusi yang sama.
- RPC `create_lecturer_class` diperkuat oleh migrasi
  [20261202100052_lecturer_academic_creation.sql](../../supabase/migrations/20261202100052_lecturer_academic_creation.sql).
  Pembuatan kelas draf, penugasan diri sebagai koordinator, dan audit berlangsung
  dalam satu transaksi. Tidak ada parameter pelaku, institusi, status, atau kelas
  lama untuk ditumpangi. Tidak ada hak insert kelas/penugasan langsung bagi dosen.
- `created_by` mata kuliah/kelas berasal dari `auth.uid()`. Tabel induk yang tidak
  memiliki kolom tersebut mencatat pelakunya melalui `audit_logs`.
- Rantai fakultas/prodi/mata kuliah dan periode harus berada di institusi dosen.
  Baris induk dikunci selama transaksi. Kebijakan update dosen juga memeriksa FK
  baru agar kelas tidak dapat dipindah lintas institusi; alur admin tetap utuh.
- Kode gabung baru berasal dari default acak unik pada migrasi 0036. Setelah
  membuat kelas, dosen diarahkan ke kelas sendiri; terbitkan kelas lalu buka
  Mahasiswa untuk kode gabung dan persetujuan permintaan.

## Pengujian lokal

- Unit: jalankan Vitest untuk `lecturer-academics-actions`, `class-lifecycle-actions`,
  `create-class-panel`, dan `academics-validation`.
- pgTAP: [lecturer-academic-creation.test.sql](../../supabase/tests/lecturer-academic-creation.test.sql)
  memakai fixture sekali pakai dan rollback. Termasuk kegagalan paksa penyisipan
  pengampu kedua, penolakan lintas institusi, akun nonaktif, pencabutan peran,
  mahasiswa, dan percobaan eskalasi peran.
- E2E: gunakan [playwright.academics.config.ts](../../playwright.academics.config.ts)
  dengan `E2E_ACADEMICS_LOCAL=1`, `E2E_ACADEMICS_DB_URL`,
  `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, dan
  `SUPABASE_SERVICE_ROLE_KEY` dari Supabase lokal sekali pakai yang sudah dimigrasi.
  URL HTTP dan PostgreSQL wajib loopback. Konfigurasi menolak server aplikasi
  yang sudah berjalan dan tidak memakai akun/sesi E2E yang ada.
  Jalankan Playwright dengan `--config=playwright.academics.config.ts`.
  Hentikan server dev lain terlebih dahulu; jangan jalankan migrasi atau build
  bersamaan. Fixture membuat institusi/dosen baru, menghapus hanya UUID miliknya,
  dan tidak boleh diarahkan ke tunnel atau data produksi.

Tidak ada migrasi otomatis maupun rebuild/reset database dalam E2E ini.

## Berkas implementasi

- Halaman dan alur kelas:
  [akademik dosen](../../src/app/(protected)/app/lecturer/academics/page.tsx),
  [daftar kelas](../../src/app/(protected)/app/lecturer/classes/page.tsx),
  [ringkasan kelas](../../src/app/(protected)/app/lecturer/classes/[classId]/page.tsx),
  [formulir kelas](../../src/features/classes/components/create-class-form.tsx),
  [formulir struktur bersama](../../src/features/administration/components/structure-forms.tsx).
- Otorisasi, penulisan, dan pembacaan:
  [aksi akademik dosen](../../src/actions/academics/lecturer.ts),
  [aksi kelas](../../src/actions/courses/classes.ts),
  [repositori akademik dosen](../../src/server/repositories/lecturer-academics.ts),
  [repositori kelas](../../src/server/repositories/classes.ts),
  [tipe RPC Supabase](../../src/lib/supabase/types.ts) (hanya RPC akademik dosen).
- Basis data:
  [migrasi 0052](../../supabase/migrations/20261202100052_lecturer_academic_creation.sql),
  [pgTAP akademik dosen](../../supabase/tests/lecturer-academic-creation.test.sql).
- Pengujian aplikasi:
  [unit aksi/lingkup/paginasi](../../src/test/lecturer-academics-actions.test.ts),
  [unit pengaman fixture lokal](../../src/test/lecturer-academics-local-fixture.test.ts),
  [regresi panel kelas](../../src/test/create-class-panel.test.tsx),
  [E2E akademik](../../e2e/lecturer-academics.spec.ts),
  [fixture lokal](../../e2e/fixtures/lecturer-academics.ts),
  [konfigurasi Playwright lokal](../../playwright.academics.config.ts).

## Hasil validasi implementasi (2 Desember 2026)

- TypeScript dan ESLint terarah: lulus.
- Unit terarah: 68 lulus (termasuk regresi aksi siklus hidup kelas dan validasi admin).
- pgTAP lokal: 51 pengujian baru + 22 siklus hidup kelas + 8 akses akademik lulus.
  Migrasi hanya dimuat dalam transaksi pengujian dan seluruh perubahan di-rollback.
- Suite isolasi tenant lama: 4 kegagalan baca admin yang identik tanpa maupun
  dengan migrasi ini; kebijakan `admin_read_all` sudah ada sebelumnya dan tidak
  diubah oleh pekerjaan ini.
- E2E: satu skenario berhasil ditemukan. Eksekusi browser belum dijalankan;
  memerlukan migrasi 0052 diterapkan pada Supabase lokal sekali pakai.
- Tidak menjalankan build, migrasi permanen, commit, push, ataupun penulisan produksi.