/** @format */

export type ProviderMode = "external" | "simulation" | "unconfigured" | "mandiri";
export type AgentLink = { label: string; href: string; description: string; mode: string; secondary?: { label: string; href: string } };

/** One source of destinations for the dashboard and class hub. No student-only links. */
export function lecturerAgentLinks(classId: string | null): AgentLink[] {
  const base = classId ? `/app/lecturer/classes/${encodeURIComponent(classId)}` : null;
  const global: AgentLink[] = [
    { label: "Review rubrik", href: "/app/lecturer/review#bulk-review-heading", description: "Checklist rubrik dan kutipan karya mahasiswa tersedia mandiri; tidak menebak skor. Gemini opsional bila dikonfigurasi.", mode: "Mandiri — tanpa API AI eksternal" },
    { label: "Penyekoran Instrumen 1", href: "/app/lecturer/critical-thinking-test#sekor-lembar", description: "Muat kode lembar, periksa unsur U1–U4, lalu simpan keputusan penilai.", mode: "Tanpa Gemini" },
    { label: "Validasi ahli", href: "/app/lecturer/expert-validation", description: "Isi lembar ahli sesuai penugasan; rekap koefisien dihitung sistem, bukan penilaian AI terhadap ahli.", mode: "Perkakas penelitian" },
  ];
  if (!base) return global;
  return [
    { label: "Buat tugas & soal", href: `${base}/exams#buat-sesi`, description: "Buat sesi, pilih modul dan mesin penyusun. Mode mandiri tidak memerlukan Gemini.", mode: "Gemini + cadangan mandiri", secondary: {label:"Pratinjau soal mandiri", href:`${base}/agents#latihan`} },
    { label: "Draf modul mandiri", href: `${base}/agents#mandiri`, description: "Siapkan ringkasan bersumber dan unduh TXT tanpa menghubungi penyedia AI.", mode: "Mandiri di peramban" },
    { label: "RPS & pertemuan", href: `${base}/quick-setup`, description: "Ekstrak baris CPMK dan pertemuan bernomor dari dokumen. Gemini opsional; kegagalan beralih ke ekstraksi mandiri.", mode: "Mandiri — tanpa API AI eksternal", secondary:{label:"Bahan awal tanpa Gemini",href:`${base}/agents#mandiri`} },
    { label: "Enam unit PINTARA", href: `${base}/builder#ai-unit-heading`, description: "Susun enam unit dengan kutipan terverifikasi dan templat enam tahap per unit; tinjau sebelum diterapkan.", mode: "Mandiri — tanpa API AI eksternal" },
    { label: "Video materi Gustaf", href: `${base}/agents#video`, description: "Dosen mempratinjau slide bernarasi dari modul. Suara mengikuti kemampuan perangkat.", mode: "Mandiri + suara peramban" },
    { label: "Pendamping belajar", href: `${base}/agents#coach`, description: "Pratinjau untuk dosen. Coach mahasiswa juga memiliki jalur mandiri di aktivitasnya, setelah baseline dan izin tahap terpenuhi.", mode: "Mandiri — tanpa API AI eksternal" },
    { label: "Proses nilai otomatis", href: `${base}/agents#penilaian`, description: "Periksa jawaban terkumpul yang belum dinilai, bertahap. Tidak menimpa nilai dosen.", mode: "Estimasi heuristik" },
    { label: "Rekap nilai", href: `${base}/grades`, description: "Periksa hasil setiap tugas dan rekap tiap mahasiswa setelah penilaian tersimpan.", mode: "Data kelas" },
    ...global,
  ];
}