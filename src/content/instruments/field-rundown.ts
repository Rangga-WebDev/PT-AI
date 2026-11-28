/** @format */

/**
 * Rundown tiga hari di Unismuh Bone, disesuaikan untuk pelaksanaan tanpa
 * kertas. Jadwal dan urutan mengikuti naskah peneliti; yang berubah hanya
 * cara kerjanya, yang dicatat pada kolom `digital`.
 */

import type { QuestionnaireKey } from "@/content/instruments/questionnaires";
import type { StageKey } from "@/lib/constants/stages";
import type {
  ResearchGroup,
  SessionPurpose,
} from "@/lib/research/instrument-types";

export type RundownLinkTarget =
  | "class_instruments"
  | "scoring"
  | "admin_scoring"
  | "admin_interviews"
  | "admin_validation"
  | "ptai";

export interface RundownSlot {
  time: string;
  experiment: string;
  control: string;
  /** Cara digital yang menggantikan langkah berbasis kertas. */
  digital?: string;
  link?: RundownLinkTarget;
}

export interface RundownDay {
  day: number;
  title: string;
  slots: RundownSlot[];
}

export const RUNDOWN_TITLE = "Rundown 3 Hari di Unismuh Bone";

export const RUNDOWN_NOTE =
  "Idealnya pengawas pratest dan pascates ada dua orang di dua ruang secara serentak, karena satu sesi tes memakan 110 menit penuh. Jika pengawas hanya satu, kedua kelas bergantian dan jadwal mundur sekitar dua jam. Karena tes dikerjakan di PT-AI, setiap mahasiswa memerlukan perangkat dengan baterai cukup; siapkan cadangan perangkat dan titik internet. Sesi yang sudah ditutup tidak dapat dibuka lagi, jadi tekan Tutup sesi hanya setelah semua mahasiswa yang hadir selesai atau waktunya habis.";

export const PAPERLESS_CHANGES: readonly { paper: string; digital: string }[] =
  [
    {
      paper: "Lembar jawaban berkode diserahterimakan ke pengawas",
      digital:
        "Kode lembar dibuat otomatis oleh sistem saat mahasiswa memulai tes. Mahasiswa dan dosen pengampu tidak melihat kode itu.",
    },
    {
      paper: "Pengawas mencatat waktu mulai dan selesai",
      digital:
        "Penghitung waktu 90 menit berjalan di server sejak mahasiswa memulai. Jawaban tersimpan otomatis dan terkunci ketika waktu habis.",
    },
    {
      paper: "Lembar dikumpulkan, dicek kelengkapan kode, disegel dalam amplop",
      digital:
        "Dosen menutup sesi. Jawaban yang belum dikumpulkan ikut terkunci, dan progres kelas menunjukkan siapa yang belum mengumpulkan.",
    },
    {
      paper: "Penilai menerima lembar tanpa nama (blind coding)",
      digital:
        "Penilai hanya melihat kode lembar dan jawaban. Kelas, kelompok, dan nama mahasiswa tidak ditampilkan.",
    },
    {
      paper: "Undi acak ≥30% lembar untuk skor ganda",
      digital:
        "Admin menekan tombol undi; sistem memilih sampel acak per sesi dan mencatat waktu serta pelakunya.",
    },
    {
      paper: "Rekap skor dan hitung reliabilitas di lembar kerja",
      digital:
        "Kappa dan ICC dihitung otomatis dari skor dua penilai. Selisih butir lebih dari 1 wajib diselesaikan sebelum skor difinalkan.",
    },
    {
      paper: "Angket dan pedoman wawancara dicetak",
      digital:
        "Angket diisi di PT-AI; catatan wawancara diketik langsung pada pedoman di aplikasi.",
    },
  ];

export const RUNDOWN_DAYS: readonly RundownDay[] = [
  {
    day: 1,
    title: "Pratest dan awal perlakuan",
    slots: [
      {
        time: "07.00–07.30",
        experiment:
          "Persiapan ruang dan sistem: Wi-Fi, stopkontak, perangkat cadangan",
        control: "Sama",
        digital:
          "Peneliti memastikan di Kelas → Instrumen: kelompok kelas sudah benar (Eksperimen/Kontrol) dan sesi Pratest, Pascates, serta angket sudah dibuat. Admin menetapkan penilai 1 dan 2 di Penyekoran & reliabilitas.",
        link: "class_instruments",
      },
      {
        time: "07.30–08.00",
        experiment:
          "Briefing pengawas dan penegasan aturan penilaian tersamar",
        control: "Bersama",
        digital:
          "Pengawas masuk sebagai dosen dan membuka Kelas → Instrumen. Mahasiswa masuk ke PT-AI, membuka kelasnya, lalu menu Tes & angket. Pastikan semua sudah berhasil masuk sebelum pukul 08.00.",
        link: "class_instruments",
      },
      {
        time: "08.00–09.50",
        experiment:
          "Pratest Perangkat A (110 menit: 10' pembukaan, 90' pengerjaan, 10' penutup)",
        control: "Pratest Perangkat A (ruang terpisah, serentak jika dua pengawas)",
        digital:
          "Setelah pembukaan, tekan Buka sesi pada Pratest (Perangkat A). Mahasiswa menekan Kerjakan → Mulai tes; 90 menit dihitung per mahasiswa sejak menekan Mulai. Jawaban tersimpan otomatis. Bila perangkat mati, mahasiswa masuk lagi dan menekan Lanjutkan; waktunya tetap berjalan.",
        link: "class_instruments",
      },
      {
        time: "10.00–10.15",
        experiment: "Pengumpulan dan pemeriksaan kelengkapan",
        control: "Sama",
        digital:
          "Pantau baris progres (selesai · mengerjakan · belum mulai). Setelah semua selesai atau waktunya habis, tekan Tutup sesi. Sesi yang ditutup tidak dapat dibuka lagi.",
        link: "class_instruments",
      },
      {
        time: "10.30–12.00",
        experiment: "Tahap 1 dan Tahap 2 melalui PT-AI",
        control: "Pembelajaran konvensional, materi dan alokasi waktu setara",
        link: "ptai",
      },
      {
        time: "12.00–12.30",
        experiment: "Evaluasi singkat hari 1 bersama dosen pengampu",
        control: "Sama",
        digital:
          "Pastikan sesi pratest kedua kelas berstatus ditutup. Catat kendala teknis untuk diantisipasi besok.",
        link: "class_instruments",
      },
    ],
  },
  {
    day: 2,
    title: "Lanjutan perlakuan",
    slots: [
      {
        time: "08.00–09.30",
        experiment: "Tahap 3 dan Tahap 4 melalui PT-AI",
        control: "Lanjutan materi konvensional",
        link: "ptai",
      },
      {
        time: "09.30–10.00",
        experiment: "Angket keterbacaan modul dan PT-AI",
        control: "—",
        digital:
          "Tekan Buka sesi pada Angket keterbacaan; mahasiswa mengisi dari Tes & angket. Tutup sesi setelah semua mengirim. Rerata per pernyataan langsung tampil pada kartu sesi.",
        link: "class_instruments",
      },
      {
        time: "10.00–10.30",
        experiment: "Wawancara singkat dosen pengampu eksperimen",
        control: "Wawancara singkat dosen pengampu kontrol",
        digital:
          "Penelitian → Wawancara. Pilih kelas dan pedoman Wawancara singkat, ketik jawaban W1–W5 dan ringkasannya selama wawancara berlangsung.",
        link: "admin_interviews",
      },
      {
        time: "13.00–15.00",
        experiment:
          "Jika memungkinkan, mulai penyekoran pratest oleh dua penilai dengan kode tetap tersamar",
        control: "",
        digital:
          "Penilai 1 membuka Penelitian → Penyekoran, memilih lembar berkode, dan mencentang unsur U1–U4 per butir; skor dan kode K terhitung otomatis. Karena sesi pratest sudah ditutup, admin dapat menekan Undi sampel sekarang agar penilai 2 bisa mulai lebih awal.",
        link: "scoring",
      },
    ],
  },
  {
    day: 3,
    title: "Penutup perlakuan dan pascates",
    slots: [
      {
        time: "08.00–09.30",
        experiment: "Tahap 5 dan Tahap 6 melalui PT-AI",
        control: "Penyelesaian materi konvensional",
        link: "ptai",
      },
      {
        time: "09.45–11.35",
        experiment: "Pascates Perangkat B (110 menit, prosedur sama)",
        control: "Pascates Perangkat B (serentak jika dua pengawas)",
        digital:
          "Tekan Buka sesi pada Pascates (Perangkat B). Langkah mahasiswa sama dengan pratest: Tes & angket → Kerjakan → Mulai tes.",
        link: "class_instruments",
      },
      {
        time: "11.35–11.50",
        experiment: "Pengumpulan dan penguncian",
        control: "Sama",
        digital:
          "Pastikan tidak ada mahasiswa berstatus mengerjakan, lalu tekan Tutup sesi pada pascates.",
        link: "class_instruments",
      },
      {
        time: "11.50–12.20",
        experiment:
          "Angket respons akhir mahasiswa, serta FGD atau wawancara dosen eksperimen",
        control: "Wawancara akhir dosen kontrol (opsional)",
        digital:
          "Buka lalu tutup sesi Angket respons akhir di kelas eksperimen. Wawancara dicatat di Penelitian → Wawancara dengan pedoman Wawancara akhir.",
        link: "admin_interviews",
      },
      {
        time: "13.00–15.30",
        experiment:
          "Undi acak ≥30% lembar dari keempat kelompok untuk skor ganda; mulai penyekoran pascates; cek kelengkapan seluruh berkas sebelum kembali ke Makassar",
        control: "",
        digital:
          "Admin menekan Undi sampel pada sesi yang belum diundi, sehingga keempat sesi (pratest dan pascates, kedua kelas) masing-masing tersampel ≥30%. Pastikan keempat sesi tes berstatus ditutup; tidak ada berkas kertas yang perlu dibawa pulang.",
        link: "admin_scoring",
      },
      {
        time: "15.30–16.00",
        experiment: "Penutupan dan pamit kepada pihak Unismuh Bone",
        control: "Bersama",
      },
    ],
  },
];

/** Pekerjaan yang dilanjutkan setelah kembali ke Makassar. */
export const RUNDOWN_AFTER: readonly string[] = [
  "Penilai 1 menyekor semua lembar dan penilai 2 menyekor lembar sampel di menu Penyekoran. Simpan draf boleh berkali-kali; Kirim skor mengunci lembar.",
  "Admin memeriksa Kappa Cohen dan ICC(2,1) di Penyekoran & reliabilitas, menyelesaikan butir yang selisihnya lebih dari 1, lalu menekan Finalkan skor pada setiap sesi.",
];

/**
 * Jadwal yang dilihat mahasiswa di kelasnya. Setiap langkah menunjuk ke
 * kegiatan nyata di PT-AI (tes, angket, atau tahap unit) sehingga halaman
 * jadwal dapat menampilkan status dan tombol yang sesuai.
 */
export type StudentRundownStep =
  | { kind: "info" }
  | { kind: "test"; purpose: SessionPurpose }
  | { kind: "questionnaire"; key: QuestionnaireKey }
  | { kind: "stages"; stages: readonly StageKey[] };

export interface StudentRundownSlot {
  time: string;
  title: string;
  detail: string;
  groups: readonly ResearchGroup[];
  step: StudentRundownStep;
}

export interface StudentRundownDay {
  day: number;
  title: string;
  slots: readonly StudentRundownSlot[];
}

const BOTH: readonly ResearchGroup[] = ["experiment", "control"];
const EXPERIMENT: readonly ResearchGroup[] = ["experiment"];
const CONTROL: readonly ResearchGroup[] = ["control"];

const CLASS_LESSON =
  "Ikuti pembelajaran bersama dosen pengampu di kelas. Tidak ada kegiatan PT-AI pada sesi ini.";

export const STUDENT_RUNDOWN_DAYS: readonly StudentRundownDay[] = [
  {
    day: 1,
    title: "Pratest dan awal pembelajaran",
    slots: [
      {
        time: "07.30–08.00",
        title: "Masuk ke PT-AI",
        detail:
          "Masuk dengan akun sendiri, buka kelas ini, dan pastikan baterai perangkat cukup untuk dua jam. Lapor ke pengawas bila lupa kata sandi.",
        groups: BOTH,
        step: { kind: "info" },
      },
      {
        time: "08.00–09.50",
        title: "Pratest",
        detail:
          "Tekan Kerjakan setelah pengawas membuka sesi, lalu Mulai tes. Waktu 90 menit, jawaban tersimpan otomatis. Kerjakan sendiri tanpa AI, mesin pencari, atau catatan.",
        groups: BOTH,
        step: { kind: "test", purpose: "pretest" },
      },
      {
        time: "10.30–12.00",
        title: "Tahap 1 dan 2: Interpretasi dan Analisis",
        detail:
          "Kerjakan aktivitas pada unit PT-AI. Tahap berikutnya terbuka setelah tahap sebelumnya selesai.",
        groups: EXPERIMENT,
        step: { kind: "stages", stages: ["interpretation", "analysis"] },
      },
      {
        time: "10.30–12.00",
        title: "Pembelajaran di kelas",
        detail: CLASS_LESSON,
        groups: CONTROL,
        step: { kind: "info" },
      },
    ],
  },
  {
    day: 2,
    title: "Lanjutan pembelajaran",
    slots: [
      {
        time: "08.00–09.30",
        title: "Tahap 3 dan 4: Evaluasi dan Inferensi",
        detail: "Lanjutkan unit PT-AI dari tahap terakhir yang Anda kerjakan.",
        groups: EXPERIMENT,
        step: { kind: "stages", stages: ["evaluation", "inference"] },
      },
      {
        time: "08.00–09.30",
        title: "Pembelajaran di kelas",
        detail: CLASS_LESSON,
        groups: CONTROL,
        step: { kind: "info" },
      },
      {
        time: "09.30–10.00",
        title: "Angket keterbacaan",
        detail:
          "Sekitar 10 menit, dibuka oleh dosen. Jawaban tidak memengaruhi nilai.",
        groups: EXPERIMENT,
        step: { kind: "questionnaire", key: "readability_v1" },
      },
    ],
  },
  {
    day: 3,
    title: "Penutup dan pascates",
    slots: [
      {
        time: "08.00–09.30",
        title: "Tahap 5 dan 6: Eksplanasi dan Refleksi",
        detail: "Selesaikan unit PT-AI hingga tahap Refleksi.",
        groups: EXPERIMENT,
        step: { kind: "stages", stages: ["explanation", "reflection"] },
      },
      {
        time: "08.00–09.30",
        title: "Pembelajaran di kelas",
        detail: CLASS_LESSON,
        groups: CONTROL,
        step: { kind: "info" },
      },
      {
        time: "09.45–11.35",
        title: "Pascates",
        detail:
          "Langkahnya sama dengan pratest: Kerjakan, lalu Mulai tes. Waktu 90 menit.",
        groups: BOTH,
        step: { kind: "test", purpose: "posttest" },
      },
      {
        time: "11.50–12.20",
        title: "Angket respons akhir",
        detail:
          "Sekitar 10 menit. Ceritakan pengalaman Anda belajar dengan PT-AI.",
        groups: EXPERIMENT,
        step: { kind: "questionnaire", key: "student_response_v1" },
      },
    ],
  },
];

/** Yang dibawa dan dipastikan sebelum Hari 1 pukul 07.00. */
export const RUNDOWN_CHECKLIST: readonly string[] = [
  "Laptop peneliti dengan akun admin PT-AI yang sudah dapat masuk",
  "Modem atau hotspot cadangan serta terminal listrik",
  "Dua atau tiga perangkat cadangan yang sudah dapat membuka PT-AI",
  "Daftar akun mahasiswa per kelas untuk membantu yang lupa kata sandi",
  "Kontak dosen pengampu, pengawas, dan kedua penilai",
];
