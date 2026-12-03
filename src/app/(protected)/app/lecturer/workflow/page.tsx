/** @format */
import Link from "next/link";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { Button } from "@/components/ui/button";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { listClassesForLecturer } from "@/server/repositories/classes";

export const metadata = { title: "Alur tugas & hasil" };

export default async function LecturerWorkflowPage({ searchParams }: { searchParams: Promise<{ classId?: string }> }) {
  const user = await requireLecturerAccess();
  const [classes, params] = await Promise.all([listClassesForLecturer(user.id), searchParams]);
  const selected = classes.find((item) => item.id === params.classId) ?? classes[0];
  const base = selected ? `/app/lecturer/classes/${selected.id}` : null;
  const steps = [
    { title: "Dosen menyiapkan kelas", text: "Tambahkan fakultas, prodi/jurusan, mata kuliah, dan periode sesuai institusi akun. Kelas baru adalah draft dan Anda otomatis menjadi koordinator. Terbitkan kelas, lalu bagikan kode gabung kepada mahasiswa.", href: base ?? "/app/lecturer/academics", label: "Kelola kelas" },
    { title: "Dosen menyediakan materi", text: "Unggah bahan atau tulis materi. Pastikan isi sudah terbaca. Mesin mandiri menggunakan teks ini, bukan hanya nama berkas. Jangan menggunakan materi yang tidak sesuai tujuan tugas.", href: base ? `${base}/materials` : null, label: "Buka materi" },
    { title: "Dosen membuat dan menerbitkan tugas", text: "Buka Tugas & ujian, pilih sumber dan mesin Mandiri, lalu buat soal. Tinjau pertanyaan, pilihan, kunci, bobot, rubrik, durasi, serta waktu buka/tutup sebelum menerbitkan. Draft belum dapat dikerjakan mahasiswa.", href: base ? `${base}/exams` : null, label: "Buat / tinjau tugas" },
    { title: "Mahasiswa mengerjakan", text: "Di akun mahasiswa: Kelas saya → pilih kelas → Tugas & ujian. Mahasiswa yang terdaftar aktif membuka sesi yang sudah diterbitkan dan mengisi jawaban. Dosen tidak perlu masuk sebagai mahasiswa atau mengisi atas nama mereka.", href: base ? `${base}/students` : null, label: "Periksa anggota kelas" },
    { title: "Mahasiswa mengumpulkan", text: "Mahasiswa mengirim jawaban sebelum batas sesi. Jawaban final terkunci; status terkirim berbeda dari sekadar terdaftar atau membuka tugas. Nilai yang belum selesai dinilai tidak ditampilkan sebagai nol.", href: base ? `${base}/exams` : null, label: "Pantau pengumpulan" },
    { title: "Dosen memeriksa penilaian", text: "Pilihan ganda memakai kunci. Penilaian esai mandiri adalah estimasi heuristik, bukan pemahaman setara ahli. Periksa hasil per mahasiswa dan gunakan penilaian manual bila perlu. Pemrosesan otomatis bertahap tidak menimpa penilaian manual yang sudah ada.", href: base ? `${base}/agents#penilaian` : null, label: "Proses / tinjau penilaian" },
    { title: "Hasil muncul pada kedua akun", text: "Dosen: Nilai → pilih mahasiswa atau unduh rekap kelas. Mahasiswa: dashboard Nilai saya atau Kelas → Nilai. Rekap membedakan belum dikerjakan, menunggu, parsial, dan nilai lengkap.", href: base ? `${base}/grades` : null, label: "Buka rekap kelas" },
  ];
  return <PageContainer>
    <PageHeader eyebrow="Panduan operasional" title="Dari tugas ke hasil belajar" description="Dua jalur belajar dan satu jalur penelitian yang berbeda. Tautan di halaman ini membuka kelas Anda, bukan membuat pengumpulan atau nilai contoh." />
    {classes.length ? <form className="mb-8 flex flex-col gap-3 border-y border-border py-5 sm:flex-row sm:items-end">
      <div className="flex min-w-0 flex-1 flex-col gap-2"><label htmlFor="workflow-class" className="text-sm font-medium">Kelas yang ditinjau</label>
        <select id="workflow-class" name="classId" defaultValue={selected?.id} className="min-h-11 w-full rounded-md border border-input bg-background px-3 text-sm">{classes.map((item) => <option key={item.id} value={item.id}>{item.name} · {item.courseName}</option>)}</select>
      </div><Button type="submit" variant="outline">Lihat alur kelas</Button>
    </form> : <p className="mb-8 text-sm">Belum ada kelas. <Link className="underline underline-offset-4" href="/app/lecturer/academics">Buat struktur akademik dan kelas</Link> terlebih dahulu.</p>}
    <h2 className="font-heading text-h3 font-semibold">Jalur tugas & ujian</h2>
    <ol className="mt-5 divide-y divide-border border-y border-border">{steps.map((step, index) => <li key={step.title} className="grid grid-cols-[2rem_1fr] gap-3 py-5 sm:grid-cols-[3rem_1fr] sm:gap-5">
      <span className="font-mono text-lg text-muted-foreground" aria-hidden="true">{String(index + 1).padStart(2, "0")}</span>
      <div className="space-y-2"><h3 className="font-semibold">{step.title}</h3><p className="max-w-3xl text-sm leading-relaxed text-muted-foreground">{step.text}</p>{step.href && <Link href={step.href} className="inline-block text-sm underline underline-offset-4">{step.label}</Link>}</div>
    </li>)}</ol>
    <section className="mt-8 space-y-3" aria-labelledby="alur-pintara">
      <h2 id="alur-pintara" className="font-heading text-h3 font-semibold">Jalur aktivitas PINTARA</h2>
      <p className="max-w-3xl text-sm leading-relaxed">Dosen menyiapkan unit, kasus, sumber, rubrik, dan enam tahap. Mahasiswa membaca kasus, mengirim respons awal sendiri, lalu menggunakan coach hanya pada tahap yang mengizinkan. Verifikasi sumber, revisi beralasan, dan review rubrik tetap diperlukan sesuai pengaturan unit. Coach mandiri memberi pertanyaan panduan dan kutipan sumber, bukan jawaban tugas siap salin.</p>
      {base && <div className="flex gap-6 text-sm"><Link href={`${base}/builder`} className="underline underline-offset-4">Buka penyusun PINTARA</Link><Link href="/app/lecturer/review" className="underline underline-offset-4">Review respons PINTARA</Link></div>}
    </section>
    <section className="mt-8 space-y-3 border-t border-border pt-6" aria-labelledby="alur-penelitian">
      <h2 id="alur-penelitian" className="font-heading text-h3 font-semibold">Jalur validator / penelitian</h2>
      <p className="max-w-3xl text-sm leading-relaxed">Admin meninjau dan menerbitkan angket → mahasiswa mengisi pada dashboard, menyatakan universitas asal, dan menyetujui kiriman beridentitas → admin melihat dan mengunduh semua jawaban final. Dosen mengunggah dokumen hasil validator pada menu terpisah. Keanggotaan kelas, nilai tugas, kiriman angket, dan validasi ahli tidak saling menggantikan.</p>
      <Link href="/app/lecturer/validator-uploads" className="inline-block text-sm underline underline-offset-4">Unggah hasil validator dosen</Link>
    </section>
    <p className="mt-8 border-t border-border pt-5 text-sm text-muted-foreground">Tanpa token berarti tanpa kunci API AI eksternal untuk jalur mandiri. Login, jaringan untuk database, serta hak akses tetap diperlukan. Gemini tetap opsional dan membutuhkan kredensial penyedia. Halaman ini menjelaskan alur; bukti keberhasilan berasal dari pengujian pengumpulan dan hasil yang benar-benar tersimpan.</p>
  </PageContainer>;
}