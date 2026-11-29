<!-- @format -->

# ENVIRONMENT — PINTARA Learning Management System

## 1. Environment Terverifikasi (PHASE 0 — 2026-08-05)

| Komponen | Versi            | Metode verifikasi |
| -------- | ---------------- | ----------------- |
| OS       | Windows          | Info workspace    |
| Node.js  | v24.14.0         | `node --version`  |
| npm      | 11.9.0           | `npm --version`   |
| git      | 2.45.1.windows.1 | `git --version`   |

Catatan: Node v24 adalah rilis Current/LTS-line yang kompatibel dengan Next.js stable terbaru (persyaratan minimal Next.js 15: Node 18.18+). Sesuai LOCK-TECH-003.

## 2. Versi Dependency Utama

Terpasang pada PHASE 1 (2026-08-05). Nama package: `pt-ai-lms` (npm menolak huruf kapital).

| Paket                                                                                       | Versi                                                | Fase ditambahkan | Alasan                                                   |
| ------------------------------------------------------------------------------------------- | ---------------------------------------------------- | ---------------- | -------------------------------------------------------- |
| next                                                                                        | 16.3.0                                               | PHASE 1          | Framework inti (LOCK-TECH-001)                           |
| react / react-dom                                                                           | 19.2.8                                               | PHASE 1          | Library UI                                               |
| typescript                                                                                  | ^5                                                   | PHASE 1          | TS strict (LOCK-TECH-002)                                |
| tailwindcss / @tailwindcss/postcss                                                          | ^4                                                   | PHASE 1          | Styling (LOCK-TECH-010)                                  |
| eslint / eslint-config-next                                                                 | ^9 / 16.3.0                                          | PHASE 1          | Lint baseline                                            |
| shadcn / @base-ui/react / class-variance-authority / clsx / tailwind-merge / tw-animate-css | ^4.16.1 / ^1.7.0 / ^0.7.1 / ^2.1.1 / ^3.6.0 / ^1.4.0 | PHASE 1          | Komponen dasar shadcn/ui style base-nova (LOCK-TECH-011) |
| lucide-react                                                                                | ^1.28.0                                              | PHASE 1          | Icon (LOCK-TECH-012)                                     |
| vitest / @vitejs/plugin-react-swc / jsdom                                                   | ^4.1.10 / ^4.3.3 / ^29.1.1                           | PHASE 1          | Unit & component test (LOCK-TECH-024)                    |
| @testing-library/react / jest-dom / user-event                                              | ^16.3.2 / ^7.0.0 / ^14.6.3                           | PHASE 1          | Component testing (LOCK-TECH-024)                        |
| @playwright/test                                                                            | ^1.62.1                                              | PHASE 1          | E2E (LOCK-TECH-024); browser Chromium terinstal          |

Belum diinstal (menunggu fase yang membutuhkan): `zod`, `zustand`, `@tanstack/react-query`, `@supabase/ssr`, `@supabase/supabase-js`, `react-hook-form`.

## 3. Perintah Pengembangan (Aktif sejak PHASE 1)

| Perintah             | Fungsi                                      |
| -------------------- | ------------------------------------------- |
| `npm run dev`        | Development server di http://localhost:3000 |
| `npm run build`      | Production build                            |
| `npm run start`      | Production server                           |
| `npm run lint`       | ESLint                                      |
| `npm run typecheck`  | TypeScript type checking                    |
| `npm run test`       | Vitest unit/component test                  |
| `npm run test:watch` | Vitest mode watch                           |
| `npm run test:e2e`   | Playwright end-to-end test                  |

### Perintah database (Supabase CLI v2.113.0 via `npx`, tanpa instalasi global)

| Perintah                                                                 | Fungsi                                     | Prasyarat            |
| ------------------------------------------------------------------------ | ------------------------------------------ | -------------------- |
| `npx supabase init`                                                      | Membuat struktur `supabase/`               | — (sudah dijalankan) |
| `npx supabase link --project-ref <ref>`                                  | Menautkan ke project Cloud                 | Project + kredensial |
| `npx supabase db push`                                                   | Menerapkan migration ke database           | Sudah link           |
| `npx supabase db diff`                                                   | Meninjau perbedaan schema sebelum push     | Sudah link           |
| `npx supabase test db --db-url "<connection>"`                           | Menjalankan `supabase/tests/*.sql` (pgTAP) | Connection string    |
| `npx supabase gen types typescript --linked > src/lib/supabase/types.ts` | Generated database types                   | Sudah link           |

**Docker tidak diperlukan** untuk `push`, `diff`, dan `gen types` karena kita memakai Supabase Cloud.
Kredensial dimasukkan langsung oleh pengguna — tidak pernah melalui chat.

> ⚠️ `supabase test db` **tetap memerlukan Docker** meski targetnya database Cloud. Karena Docker tidak dipakai di proyek ini, test dijalankan lewat `npm run test:db`.
> ⚠️ Redirect `>` pada PowerShell 5.1 menghasilkan berkas **UTF-16LE**; setelah `gen types`, konversi `types.ts` ke UTF-8.

### Perintah database berbasis Node (tanpa Docker)

| Perintah            | Fungsi                                                |
| ------------------- | ----------------------------------------------------- |
| `npm run test:db`   | Menjalankan `supabase/tests/*.sql` (pgTAP)            |
| `npm run db:seed`   | Menjalankan `supabase/seed/*.sql`                     |
| `npm run check:sql` | Pemeriksaan konsistensi statis antar berkas migration |

Ketiganya membaca kredensial dari `.env.local`: `SUPABASE_DB_PASSWORD` (host diambil otomatis dari hasil `supabase link`) atau `DATABASE_URL` penuh.

## 4. Variabel Environment

File `.env.example` tersedia sejak PHASE 1 (tanpa nilai). **Secret tidak pernah dikommit** — `.gitignore` memblokir `.env*`.

| Variabel                               | Sisi            | Prefix NEXT*PUBLIC*               | Keterangan                                                                                          |
| -------------------------------------- | --------------- | --------------------------------- | --------------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SUPABASE_URL`             | Client + Server | Ya (bukan secret)                 | URL project Supabase                                                                                |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY`        | Client + Server | Ya (bukan secret, dilindungi RLS) | Anon/publishable key                                                                                |
| `SUPABASE_SERVICE_ROLE_KEY`            | Server only     | **DILARANG**                      | Service role — hanya `src/lib/supabase/admin.ts` (server-only)                                      |
| `GEMINI_API_KEY`                       | Server only     | **DILARANG**                      | Hanya dibaca `src/server/ai/provider.ts` (server-only)                                              |
| `CRON_SECRET`                          | Server only     | **DILARANG**                      | Rahasia yang dikirim Vercel Cron ke `/api/maintenance`; tanpa ini endpoint menolak semua permintaan |
| `STUDENT_REGISTRATION_ORGANIZATION_ID` | Server only     | **DILARANG**                      | UUID institusi aktif tujuan pendaftaran mahasiswa; kosong berarti pendaftaran ditutup               |
| `AI_PROVIDER_MODE`                     | Server only     | **DILARANG**                      | Diisi `fake` untuk mematikan panggilan Gemini; dipakai E2E agar deterministik dan hemat kuota       |
| `SUPABASE_DB_PASSWORD`                 | Perkakas        | **DILARANG**                      | Hanya untuk skrip database Node; tidak dibaca aplikasi                                              |
| `DATABASE_URL`                         | Perkakas        | **DILARANG**                      | Alternatif penuh dari `SUPABASE_DB_PASSWORD`                                                        |

Provider AI proyek ini adalah **Google Gemini** (LOCK-TECH-022 rev. CR-001). Tidak ada `OPENAI_API_KEY`; tidak ada kode yang membacanya.

`AI_PROVIDER_MODE` harus disetel pada proses **server**, bukan pada proses Playwright — Server Action membaca variabel itu di sisi server.

Aturan (LOCKED — SEC-002):

1. Jangan menyimpan secret di source code.
2. Jangan menggunakan prefix `NEXT_PUBLIC_` untuk secret.
3. API key Gemini hanya tersedia server-side.
4. Supabase service role hanya tersedia server-side.

## 5. Alamat Pengembangan

- Lokal: `http://localhost:3000` (LOCK-TECH-004). Port tidak diganti kecuali ada konflik nyata dan pengguna menyetujui.

## 6. Deployment (Terencana — PHASE 15)

- Frontend + Next.js server: **Vercel**
- Database, Auth, Storage, pgvector: **Supabase**

### Cron pemeliharaan

`vercel.json` menjadwalkan `GET /api/maintenance` pada `0 18 * * *`. Vercel Cron memakai UTC, sehingga jadwal itu jatuh sekitar pukul 02.00 WITA (Asia/Makassar).

Sekali sehari, bukan sekali sejam: paket Vercel Hobby hanya mengizinkan satu eksekusi cron per hari per jadwal. Presisinya pun tidak dijamin — Hobby dapat menggeser eksekusi ke mana saja dalam jam yang dijadwalkan.

Otorisasinya memakai `CRON_SECRET`. Vercel mengirimkannya sendiri sebagai `Authorization: Bearer <CRON_SECRET>` bila variabel itu ada di project; endpoint menolak seluruh permintaan bila variabel itu tidak disetel.

### Pendaftaran mahasiswa

`/register` menerima surel dengan domain apa pun (misalnya Gmail atau `student.unismuh.ac.id`), NIM 6-24 angka, dan kata sandi minimal 12 karakter. Peran selalu mahasiswa; dosen dan admin dibuat administrator. `STUDENT_REGISTRATION_ORGANIZATION_ID` harus menunjuk institusi yang aktif, bukan nilai dari formulir pengguna.

Di Supabase Cloud, matikan **Allow new users to sign up** dan **Confirm email**. Perubahan `supabase/config.toml` hanya mengatur lingkungan lokal, tidak otomatis mengubah Cloud. Server memeriksa `/auth/v1/settings` dan menolak pendaftaran bila signup publik masih aktif atau pemeriksaan gagal. Akun dibuat melalui Admin API dengan `email_confirm: true`, tanpa mengirim surel konfirmasi. Ini bukan bukti kepemilikan surel; dosen wajib mencocokkan NIM dengan daftar resmi sebelum menyetujui kelas.

Pembatas pendaftaran menyimpan HMAC IP/surel, bukan alamat mentah: maksimum 180 percobaan per IP/jam (mengakomodasi jaringan kampus bersama) dan 5 per surel/jam. Pada Vercel, IP hanya diambil dari header `x-vercel-forwarded-for` yang diatur platform. Host produksi di luar Vercel ditolak sampai sumber IP tepercaya disediakan. `next dev` memakai bucket lokal bersama.

Setelah akun dibuat, mahasiswa masuk dan mengajukan kode gabung 12 karakter dari dosen melalui **Kelas saya**. Pengajuan tidak membuka materi. Dosen memeriksa NIM di **Kelas > Mahasiswa > Pengajuan masuk**, kemudian menyetujui atau menolak dengan alasan. Kode tidak membuka daftar kelas lain atau pendaftaran lintas institusi.

### Admin pertama

`npm run pilot:bootstrap -- --organization-only` menyiapkan institusi UNISMUH secara idempoten, tanpa akun, kelas, atau data penelitian. Gunakan UUID yang dicetak sebagai `STUDENT_REGISTRATION_ORGANIZATION_ID` di `.env.local` dan Vercel.

Buat akun admin melalui Supabase Dashboard > Authentication > Users > Add user, dengan **Auto Confirm User** aktif. Setelah itu hubungkan UUID Auth ke profil dan peran admin:

```powershell
npm run pilot:bootstrap -- --admin-user=<UUID-AUTH> --name="Nama Admin" --identifier="Identitas Admin"
```

Skrip ini tidak menerima kata sandi, tidak membuat akun Auth, menolak organisasi/identifier yang tidak cocok, dan hanya digunakan untuk admin pertama. Admin kemudian membuat akun dosen, fakultas/prodi, periode akademik, dan mata kuliah melalui aplikasi. Jalankan `npm run ai:index` setelah admin tersedia untuk memasang templat prompt AI. Jangan gunakan seed development pada database pilot.
