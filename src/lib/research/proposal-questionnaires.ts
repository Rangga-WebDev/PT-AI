/** @format */
import type { QuestionnaireAudience, QuestionnaireSource } from "./questionnaire-source";

/** Exact transcription from the supplied proposal; no ratings/responses are seeded. */
export const PROPOSAL_DOCUMENT = "REVISI PROPOSAL GUSTAF SETELAH SEMPRO (2).docx";
export const PROPOSAL_SHA256 = "e150b41d84070060aca13beb01c69a64527b74c54ce30896a93410c2983afbd0";
export const PROPOSAL_TEMPLATE_KEYS = ["proposal-student-needs-v1", "proposal-student-response-v1", "proposal-lecturer-response-v1"] as const;
export type ProposalTemplateKey = typeof PROPOSAL_TEMPLATE_KEYS[number];
export type ProposalQuestion = {
  id: string; text: string; type: "rating" | "text"; required: boolean;
  ratingMax?: 4 | 5; indicator?: string; sourceParagraph: string; sourceItem?: number;
};
export interface ProposalQuestionnaire {
  systemKey: ProposalTemplateKey;
  audience: QuestionnaireAudience;
  title: string;
  instructions: string;
  sourceMetadata: QuestionnaireSource;
  questions: ProposalQuestion[];
}

const SCALE = "Skala: 1 = sangat tidak setuju, 2 = tidak setuju, 3 = ragu-ragu, 4 = setuju, 5 = sangat setuju. Tidak ada pilihan yang terisi otomatis. Jawaban ini bukan nilai akademik.";
const RIGHTS = "Keikutsertaan bersifat sukarela. Anda dapat menolak atau menarik persetujuan tanpa akibat terhadap nilai atau kedudukan akademik. Admin institusi dapat melihat identitas untuk administrasi; gunakan ekspor tersamar untuk berkas analisis. Isi sesuai keadaan sendiri, bukan untuk mengejar penilaian positif.";
const SOURCE_NOTE = `Butir ditranskripsikan dari ${PROPOSAL_DOCUMENT}. Kesesuaian dengan naskah tidak membuktikan validitas atau reliabilitas empiris instrumen.`;
const metadata = (appendix: "8" | "9" | "11", purpose: QuestionnaireSource["purpose"], ratedItems: number, paragraphRange: string): QuestionnaireSource => ({
  document: PROPOSAL_DOCUMENT, sha256: PROPOSAL_SHA256, appendix,
  table: appendix === "8" ? "T033" : appendix === "9" ? "T034" : "T035",
  paragraphRange, purpose, phase: purpose === "student_needs" ? "analysis" : "implementation",
  ratedItems, ratingMax: 5, validationStatus: "transcribed_from_proposal_not_empirical_validation",
});
const rating = (number: number, text: string, paragraph: string, indicator?: string): ProposalQuestion => ({
  id: `q${number}`, text, type: "rating", required: true, ratingMax: 5,
  sourceParagraph: paragraph, sourceItem: number, ...(indicator ? { indicator } : {}),
});

export const PROPOSAL_QUESTIONNAIRES: readonly ProposalQuestionnaire[] = [
  {
    systemKey: "proposal-student-needs-v1", audience: "student", title: "Angket Analisis Kebutuhan Mahasiswa",
    instructions: `Lampiran 11 · Tahap analisis kebutuhan, bukan penilaian kepraktisan setelah penggunaan. Semua mahasiswa aktif dapat mengisi, termasuk yang belum memakai PINTARA dan belum bergabung kelas; tidak perlu persetujuan dosen. ${SCALE} Penamaan kategori tengah mengikuti skala Likert pada Lampiran 9; Lampiran 11 menyebut batas 1 dan 5. ${RIGHTS} ${SOURCE_NOTE}`,
    sourceMetadata: metadata("11", "student_needs", 10, "P2138–P2219"),
    questions: [
      rating(1, "Saya membutuhkan materi yang disajikan secara bertahap dari yang sederhana menuju yang kompleks.", "P2149"),
      rating(2, "Saya membutuhkan pembelajaran yang dapat menyesuaikan dengan kecepatan belajar saya.", "P2156"),
      rating(3, "Saya membutuhkan umpan balik yang dapat saya terima segera setelah mengerjakan tugas.", "P2163"),
      rating(4, "Saya membutuhkan umpan balik yang menjelaskan alasan, bukan sekadar menyatakan benar atau salah.", "P2170"),
      rating(5, "Saya membutuhkan latihan menganalisis isu kebangsaan berdasarkan data dan bukti.", "P2177"),
      rating(6, "Saya membutuhkan latihan menilai kesahihan informasi yang beredar di media sosial.", "P2184"),
      rating(7, "Saya membutuhkan ruang diskusi untuk menguji argumen bersama teman sekelas.", "P2191"),
      rating(8, "Saya membutuhkan panduan penggunaan kecerdasan artifisial secara bertanggung jawab dalam perkuliahan.", "P2198"),
      rating(9, "Saya memiliki perangkat dan akses internet yang memadai untuk pembelajaran daring.", "P2205"),
      rating(10, "Saya bersedia mengikuti pembelajaran yang menuntut verifikasi atas setiap informasi yang saya gunakan.", "P2212"),
    ],
  },
  {
    systemKey: "proposal-student-response-v1", audience: "student", title: "Angket Respons Mahasiswa",
    instructions: `Lampiran 9 · Tahap implementasi, diisi berdasarkan pengalaman setelah mengikuti pembelajaran dengan model. Angket tersedia untuk setiap mahasiswa aktif tanpa persetujuan dosen atau syarat keanggotaan kelas. Bila belum menggunakan model, isi Angket Analisis Kebutuhan terlebih dahulu; jangan mengarang pengalaman atau memilih nilai untuk fitur yang belum dicoba. ${SCALE} Butir 1–4: kognitif; 5–7: afektif; 8–10: konatif. Saran tidak diberi skor. ${RIGHTS} ${SOURCE_NOTE}`,
    sourceMetadata: metadata("9", "student_response", 10, "P2030–P2122"),
    questions: [
      rating(1, "Materi disajikan bertahap sehingga saya mudah mengikutinya.", "P2042", "Kognitif"),
      rating(2, "Umpan balik yang saya terima menjelaskan letak kekeliruan penalaran saya.", "P2050", "Kognitif"),
      rating(3, "Saya dapat belajar sesuai kecepatan saya sendiri.", "P2058", "Kognitif"),
      rating(4, "Kasus kewarganegaraan yang disajikan sesuai dengan persoalan nyata.", "P2066", "Kognitif"),
      rating(5, "Saya merasa tertarik mengikuti pembelajaran dengan model ini.", "P2074", "Afektif"),
      rating(6, "Saya merasa lebih percaya diri menilai kesahihan informasi kebangsaan.", "P2082", "Afektif"),
      rating(7, "Saya tidak merasa tertekan ketika jawaban saya dinyatakan belum tepat.", "P2090", "Afektif"),
      rating(8, "Saya terbiasa memeriksa kembali keluaran kecerdasan artifisial sebelum menggunakannya.", "P2098", "Konatif"),
      rating(9, "Saya terdorong mencari bukti tambahan sebelum menyimpulkan suatu isu.", "P2106", "Konatif"),
      rating(10, "Saya bersedia mengikuti pembelajaran dengan model ini pada pokok bahasan berikutnya.", "P2114", "Konatif"),
      { id: "q11", type: "text", required: false, text: "Saran perbaikan", sourceParagraph: "P2122" },
    ],
  },
  {
    systemKey: "proposal-lecturer-response-v1", audience: "lecturer", title: "Angket Respons Dosen",
    instructions: `Lampiran 8 · Diisi dosen setelah menerapkan model pada pembelajaran. Ini respons pengguna untuk kepraktisan, bukan lembar ahli A–E dan bukan penilaian mahasiswa. ${SCALE} Saran tidak diberi skor. ${RIGHTS} ${SOURCE_NOTE}`,
    sourceMetadata: metadata("8", "lecturer_response", 11, "P1940–P2028"),
    questions: [
      rating(1, "Sintaks model mudah dipahami dan dapat saya laksanakan sesuai panduan.", "P1951"),
      rating(2, "Alokasi waktu setiap fase sintaks sesuai dengan durasi perkuliahan yang tersedia.", "P1958"),
      rating(3, "Perangkat lunak model mudah dioperasikan tanpa memerlukan latar belakang teknologi khusus.", "P1965"),
      rating(4, "Umpan balik yang dihasilkan sistem membantu saya mengenali kesulitan mahasiswa lebih awal.", "P1972"),
      rating(5, "Pembagian peran antara sistem dan dosen dalam memberikan respons sudah jelas.", "P1979"),
      rating(6, "Model ini membantu saya memfasilitasi kegiatan analisis dan evaluasi argumen kewarganegaraan.", "P1986"),
      rating(7, "Bahan ajar berbasis kasus sesuai dengan capaian pembelajaran mata kuliah.", "P1993"),
      rating(8, "Panduan dosen memuat petunjuk yang lengkap dan tidak menimbulkan tafsir ganda.", "P2000"),
      rating(9, "Penilaian akhir atas mutu argumentasi mahasiswa tetap berada dalam kendali saya.", "P2007"),
      rating(10, "Model ini dapat saya terapkan kembali pada kelas lain tanpa pendampingan peneliti.", "P2014"),
      rating(11, "Saya menilai model ini layak dipergunakan pada pembelajaran Pendidikan Kewarganegaraan.", "P2021"),
      { id: "q12", type: "text", required: false, text: "Saran perbaikan", sourceParagraph: "P2028" },
    ],
  },
];