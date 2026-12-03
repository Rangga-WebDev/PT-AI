# Unggahan dokumen hasil validator

## Ruang lingkup

- Dosen: `/app/lecturer/validator-uploads`, mengunggah dan melihat dokumen sendiri.
- Admin: `/app/admin/validator-uploads`, metadata lengkap seluruh dokumen dalam organisasi akun, dengan paginasi 50 dokumen.
- POST `/api/validator-uploads`: formulir multipart, same-origin, sesi aktif dosen tanpa kewajiban ganti kata sandi; tidak untuk mahasiswa (termasuk akun berperan ganda mahasiswa).
- GET `/api/validator-uploads/[uploadId]/download`: sesi aktif pemilik atau admin tenant, RLS + pemeriksaan eksplisit, unduhan attachment, `no-store`, `nosniff`. Tidak menerbitkan URL publik/signed.

**Unggahan dokumen, isi belum diverifikasi.** Tidak ada ekstraksi, impor nilai, skor sintetis, atau perubahan pada lembar `expert_validations`. Nama ahli, institusi, tanggal, judul, instrumen, dan deskripsi adalah metadata yang dinyatakan pengunggah. Asal universitas opsional adalah pernyataan terpisah, bukan organisasi akun. ID profil, nama akun, identifier, ID/nama organisasi disalin dari database saat unggah.

Navigasi/dashboard tidak diubah oleh implementasi ini. CSV tidak disediakan; metadata lengkap tersedia per dokumen dan lampiran diunduh satu per satu.

## Deployment dan batas

Migrasi: [20261202100053_validator_uploads.sql](../../supabase/migrations/20261202100053_validator_uploads.sql). Independen dari migrasi formulir mahasiswa 0051. Migrasi ini **belum dijalankan** oleh agen implementasi.

Bucket `validator-uploads` privat, maksimum **3 MiB / 3.145.728 byte**. Body total dibatasi 3 MiB + 64 KiB, di bawah batas Vercel 4,5 MB. Stream dihitung sebelum parsing multipart, termasuk saat `Content-Length` tidak ada atau salah. Batas global Server Action tetap tidak diubah. Kuota unggah memakai penghitung `material_upload` yang sudah tersedia.

PDF, DOCX, XLSX, JPEG, PNG saja; ekstensi, MIME, ukuran, dan magic diperiksa. OOXML diperiksa melalui direktori ZIP dan XML content-types dengan inflasi terbatas, tanpa mengekstrak berkas; container makro/enkripsi/ZIP64 ditolak. Ini **bukan pemindaian malware** dan tidak menjamin isi atau keaslian dokumen. Unduhan sengaja tidak dirender inline. Untuk deployment yang memerlukan antivirus, tambahkan pemindaian sebelum status `ready`.

## Penyimpanan dan kegagalan

1. Server memvalidasi pengguna dan dokumen sebelum membuka service role melalui `withAuditedAdmin`.
2. Baris `pending` dicatat lebih dulu. Snapshot identitas ditegakkan trigger DB.
3. Objek disimpan pada `<organization UUID>/<profile UUID>/<upload UUID>` acak, `upsert: false`. Nama berkas pengguna tidak pernah menjadi path.
4. Audit penyimpanan harus berhasil sebelum status menjadi `ready`. Hanya `ready` dapat dibaca lewat RLS.
5. Jika finalisasi gagal setelah unggahan terkonfirmasi, server memeriksa ulang reservasi pending dengan ID, organisasi, pemilik, dan path yang tepat sebelum menghapus objeknya. Kegagalan pembersihan menyisakan status `cleanup_required`; kegagalan/konflik respons upload tidak memicu penghapusan objek yang kepemilikannya belum terkonfirmasi.

Crash atau respons Storage yang tidak pasti dapat meninggalkan `pending`; baris reservasi tidak dihapus sehingga objek tetap terlacak. Operator perlu merekonsiliasi reservasi lama dan `cleanup_required` dalam maintenance terotorisasi: periksa status dan identitas/path/checksum terlebih dahulu, jangan hapus berdasarkan nama berkas atau input pengguna, jangan menghapus `ready`. Belum ada pekerjaan rekonsiliasi otomatis. Jangan mengubah data produksi untuk menjalankan tes.

Mutasi tabel dan semua akses Storage langsung oleh browser ditolak, termasuk admin. Policy Storage restrictive mencegah policy permisif generik di masa depan membuka bucket ini. Trigger mencegah path tanpa reservasi dan penggantian objek; perubahan timestamp akses Storage tetap diizinkan. Setiap penggunaan service role dan unduhan memiliki audit; kegagalan menyimpan audit sukses menggagalkan operasi.

## Verifikasi

- [Unit format/HTTP](../../src/test/validator-file-http.test.ts): tipe/magic/OOXML, ukuran, body chunked/panjang palsu, CSRF, header.
- [Unit layanan/rute](../../src/test/validator-uploads.test.ts): identitas, peran, tenant, password reset, metadata, pagination, cleanup, audit, unduhan.
- [Unit antarmuka](../../src/test/validator-uploads-ui.test.tsx): pemisahan identitas akun/ahli/asal universitas, metadata lengkap, penolakan berkas besar, tautan unduhan terjaga.
- [pgTAP](../../supabase/tests/validator-uploads.test.sql): RLS, identitas, privasi bucket, path/reservasi, mutation denial, mahasiswa, anon, tenant, akun nonaktif/password reset, role revoked. Seluruh fixture dibungkus transaksi rollback; hanya jalankan pada database tes disposable yang telah dimigrasikan dengan izin eksplisit.

Smoke test setelah deployment ke lingkungan tes: unggah PDF kecil dari dosen A, periksa metadata dan unduhan byte-identik; dosen B tidak melihatnya, admin tenant A melihatnya, admin tenant B dan mahasiswa tidak dapat mengambil ID dokumen maupun Storage path. Uji batas 3 MiB, DOCX/XLSX biasa, dan formulir mobile/keyboard. Jangan memakai dokumen atau akun pribadi nyata untuk pengujian.