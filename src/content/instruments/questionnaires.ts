/** @format */

/**
 * Angket dan pedoman wawancara pendamping. Naskah peneliti untuk instrumen
 * ini belum diunggah, sehingga butir di bawah adalah DRAF yang disusun dari
 * rundown lapangan dan perlu ditinjau peneliti sebelum dipakai sebagai data.
 * Kunci instrumen ikut tersimpan pada setiap jawaban; mengubah butir berarti
 * menaikkan versi kunci, bukan mengedit isi kunci lama.
 */

export type QuestionnaireKey = "readability_v1" | "student_response_v1";

export interface QuestionnaireItem {
  code: string;
  text: string;
  /** Butir negatif dibalik saat dihitung: skor 1 menjadi 4. */
  reversed?: boolean;
}

export interface QuestionnaireAspect {
  title: string;
  items: QuestionnaireItem[];
}

export interface Questionnaire {
  key: QuestionnaireKey;
  title: string;
  shortTitle: string;
  intro: string;
  /** Kelompok kelas yang mengisi; kelas kontrol tidak memakai PT-AI. */
  audience: "experiment" | "all";
  aspects: QuestionnaireAspect[];
  openQuestion: string;
}

export const QUESTIONNAIRE_SCALE: readonly { value: number; label: string }[] =
  [
    { value: 1, label: "Sangat tidak setuju" },
    { value: 2, label: "Tidak setuju" },
    { value: 3, label: "Setuju" },
    { value: 4, label: "Sangat setuju" },
  ];

export const QUESTIONNAIRES: Readonly<Record<QuestionnaireKey, Questionnaire>> =
  {
    readability_v1: {
      key: "readability_v1",
      title: "Angket Keterbacaan Modul dan PT-AI",
      shortTitle: "Angket keterbacaan",
      intro:
        "Angket ini menanyakan seberapa mudah modul dan aplikasi PT-AI dibaca dan dipakai. Tidak ada jawaban benar atau salah, dan jawaban Anda tidak memengaruhi nilai.",
      audience: "experiment",
      aspects: [
        {
          title: "Bahasa dan isi modul",
          items: [
            {
              code: "K1",
              text: "Bahasa dalam modul mudah saya pahami.",
            },
            {
              code: "K2",
              text: "Istilah sulit dalam modul diberi penjelasan yang cukup.",
            },
            {
              code: "K3",
              text: "Kasus yang disajikan jelas dan mudah diikuti.",
            },
            {
              code: "K4",
              text: "Perintah pada setiap tahap jelas sehingga saya tahu apa yang harus dikerjakan.",
            },
            {
              code: "K5",
              text: "Saya perlu membaca berulang kali untuk memahami isi modul.",
              reversed: true,
            },
          ],
        },
        {
          title: "Tampilan dan navigasi PT-AI",
          items: [
            {
              code: "K6",
              text: "Ukuran dan jenis huruf di PT-AI nyaman dibaca.",
            },
            {
              code: "K7",
              text: "Saya mudah menemukan tahap yang harus saya kerjakan berikutnya.",
            },
            {
              code: "K8",
              text: "PT-AI nyaman dipakai di perangkat yang saya gunakan.",
            },
            {
              code: "K9",
              text: "Saya sering bingung harus menekan tombol apa.",
              reversed: true,
            },
          ],
        },
        {
          title: "Umpan balik AI dan sumber",
          items: [
            {
              code: "K10",
              text: "Umpan balik AI mudah saya pahami.",
            },
            {
              code: "K11",
              text: "Pertanyaan penuntun dari AI membantu saya memperbaiki jawaban.",
            },
            {
              code: "K12",
              text: "Sumber bacaan yang disediakan mudah dibaca dan diperiksa.",
            },
          ],
        },
      ],
      openQuestion:
        "Tuliskan kata, kalimat, atau bagian modul dan PT-AI yang sulit Anda pahami, beserta saran perbaikannya.",
    },
    student_response_v1: {
      key: "student_response_v1",
      title: "Angket Respons Mahasiswa terhadap Pembelajaran PT-AI",
      shortTitle: "Angket respons akhir",
      intro:
        "Angket ini menanyakan pengalaman Anda selama tiga hari belajar dengan PT-AI. Jawaban Anda tidak memengaruhi nilai.",
      audience: "experiment",
      aspects: [
        {
          title: "Kebermanfaatan",
          items: [
            {
              code: "R1",
              text: "Pembelajaran dengan PT-AI membantu saya berpikir lebih runtut.",
            },
            {
              code: "R2",
              text: "Saya menjadi lebih terbiasa memeriksa sumber sebelum memakainya sebagai bukti.",
            },
            {
              code: "R3",
              text: "Saya lebih mampu membedakan fakta, opini, dan asumsi setelah pembelajaran ini.",
            },
            {
              code: "R4",
              text: "Menulis jawaban awal sebelum dibantu AI membuat saya berpikir lebih dahulu.",
            },
          ],
        },
        {
          title: "Peran AI",
          items: [
            {
              code: "R5",
              text: "AI memberi petunjuk tanpa memberikan jawaban jadi.",
            },
            {
              code: "R6",
              text: "Saya tetap merasa bertanggung jawab atas jawaban saya sendiri.",
            },
            {
              code: "R7",
              text: "Saya cenderung menyalin saran AI tanpa memeriksanya.",
              reversed: true,
            },
          ],
        },
        {
          title: "Keterlibatan",
          items: [
            {
              code: "R8",
              text: "Saya terdorong menyelesaikan setiap tahap pembelajaran.",
            },
            {
              code: "R9",
              text: "Merevisi jawaban setelah umpan balik terasa bermanfaat.",
            },
            {
              code: "R10",
              text: "Saya ingin memakai pembelajaran seperti ini pada mata kuliah lain.",
            },
          ],
        },
      ],
      openQuestion:
        "Apa yang paling membantu dan apa yang paling menghambat Anda selama belajar dengan PT-AI?",
    },
  };

export function questionnaireItemCodes(key: QuestionnaireKey): string[] {
  return QUESTIONNAIRES[key].aspects.flatMap((aspect) =>
    aspect.items.map((item) => item.code),
  );
}

export type InterviewKey = "lecturer_short_v1" | "lecturer_final_v1";

export interface InterviewGuide {
  key: InterviewKey;
  title: string;
  when: string;
  questions: { code: string; text: string }[];
}

export const INTERVIEW_GUIDES: Readonly<Record<InterviewKey, InterviewGuide>> =
  {
    lecturer_short_v1: {
      key: "lecturer_short_v1",
      title: "Wawancara singkat dosen pengampu",
      when: "Hari 2, 10.00–10.30",
      questions: [
        {
          code: "W1",
          text: "Bagaimana jalannya pembelajaran hari pertama dan pagi ini dibandingkan rencana?",
        },
        {
          code: "W2",
          text: "Tahap atau bagian mana yang paling menyulitkan mahasiswa?",
        },
        {
          code: "W3",
          text: "Kendala teknis atau sarana apa yang Bapak/Ibu temui?",
        },
        {
          code: "W4",
          text: "Apakah alokasi waktu dan materi antara kelas eksperimen dan kontrol tetap setara?",
        },
        {
          code: "W5",
          text: "Apa yang perlu disesuaikan untuk hari ketiga?",
        },
      ],
    },
    lecturer_final_v1: {
      key: "lecturer_final_v1",
      title: "Wawancara akhir dosen pengampu",
      when: "Hari 3, 11.50–12.20",
      questions: [
        {
          code: "W1",
          text: "Perubahan apa yang Bapak/Ibu amati pada cara mahasiswa bernalar selama tiga hari?",
        },
        {
          code: "W2",
          text: "Fase mana yang paling dan paling tidak terlaksana sesuai sintaks?",
        },
        {
          code: "W3",
          text: "Bagaimana mahasiswa memakai dan memeriksa bantuan AI?",
        },
        {
          code: "W4",
          text: "Apa yang menghambat penerapan model ini di perkuliahan rutin?",
        },
        {
          code: "W5",
          text: "Saran apa yang Bapak/Ibu berikan untuk perbaikan model dan PT-AI?",
        },
      ],
    },
  };
