/** @format */

import type { CtDimension } from "@/lib/constants/stages";

/**
 * Instrumen 1 — Tes Kemampuan Berpikir Kritis Kewarganegaraan, versi 2
 * (November 2026). Isi disalin dari naskah peneliti; perubahan isi butir
 * wajib dilakukan pada naskah lebih dahulu dan pada kedua perangkat
 * sekaligus agar kesetaraannya tidak terganggu.
 */

export const CT_TEST_VERSION = "v2-2026-11";
export const CT_TEST_ITEM_COUNT = 12;
export const CT_TEST_MAX_ITEM_SCORE = 4;
export const CT_TEST_MAX_TOTAL = 48;
export const CT_TEST_DURATION_MINUTES = 90;

export type CtTestForm = "A" | "B";

export interface CtTestItem {
  number: number;
  skill: CtDimension;
  prompt: string;
  /** Butir regulasi diri yang memeriksa jawaban butir lain (Bagian I). */
  reviews?: number;
}

export interface CtTestPassage {
  number: number;
  text: string;
  glossary?: string;
  items: CtTestItem[];
}

export interface CtTestFormContent {
  form: CtTestForm;
  title: string;
  usage: string;
  passages: CtTestPassage[];
}

export const CT_TEST_TITLE =
  "Tes Kemampuan Berpikir Kritis Kewarganegaraan";

export const CT_TEST_INSTRUCTIONS: readonly string[] = [
  "Bacalah setiap wacana dengan cermat, lalu tuliskan jawaban pada kotak yang tersedia di bawah setiap pertanyaan.",
  "Seluruh kasus dalam tes ini disusun untuk keperluan tes. Nama, angka, dan peristiwanya tidak merujuk pada kejadian tertentu, sehingga Anda tidak perlu mencari sumber aslinya.",
  "Kerjakan butir secara berurutan. Butir 6 merujuk jawaban Anda pada butir 5, dan butir 12 merujuk jawaban Anda pada butir 11.",
  "Jawaban dinilai berdasarkan mutu penalaran, bukan panjang tulisan. Tidak ada pendirian yang dianggap benar atau salah; yang dinilai adalah alasan dan dasarnya.",
  "Waktu pengerjaan 90 menit, atau sekitar 15 menit untuk setiap wacana. Jawaban tersimpan otomatis; tes terkunci ketika waktu habis.",
  "Selama tes, jangan membuka bantuan AI, mesin pencari, atau catatan lain.",
];

const GLOSSARY_HEARING =
  "Rapat dengar pendapat: rapat dewan perwakilan rakyat daerah untuk mendengar masukan pihak yang berkepentingan.";

const PROMPT_ANALYSIS_2 =
  "Pilahlah pernyataan dalam wacana tersebut ke dalam tiga kelompok: fakta, opini, dan asumsi. Tuliskan sekurang-kurangnya dua contoh untuk setiap kelompok, lalu jelaskan dasar penggolongan yang Anda pergunakan.";
const PROMPT_INFERENCE_4 =
  "Berdasarkan keterangan yang tersedia dalam wacana, simpulan apa yang dapat Anda tarik mengenai ketentuan tersebut? Nyatakan simpulan Anda beserta syarat yang menyertainya, dan jelaskan bukti tambahan apa yang masih Anda perlukan.";
const PROMPT_EXPLANATION_5 =
  "Tentukan sikap Anda: usulan mana yang sebaiknya dipilih, dan dengan cara apa keputusan itu sebaiknya diambil. Susunlah argumentasi tertulis yang runtut atas sikap Anda, disertai dasar nilai Pancasila atau ketentuan lain yang relevan.";
const PROMPT_SELF_REGULATION_6 =
  "Bacalah kembali argumentasi yang Anda susun pada butir 5. Kenali sekurang-kurangnya dua kelemahan atau kemungkinan keberpihakan dalam penalaran Anda sendiri, sebutkan asumsi yang Anda pergunakan, lalu tuliskan perbaikan yang Anda lakukan.";
const PROMPT_ANALYSIS_9 =
  "Identifikasi pokok pendirian masing-masing pembicara beserta alasan yang mendasarinya. Jelaskan pula di titik mana ketiga pendirian itu sesungguhnya berbeda.";
const PROMPT_EXPLANATION_10 =
  "Susunlah argumentasi tertulis mengenai pendirian yang paling dapat Anda terima, lengkap dengan alasan dan dasar yang relevan. Sertakan satu keberatan yang mungkin diajukan pihak lain beserta tanggapan Anda.";
const PROMPT_SELF_REGULATION_12 =
  "Setelah menuliskan simpulan pada butir 11, periksalah kembali proses berpikir Anda. Jelaskan asumsi yang Anda pergunakan tanpa disadari, kemungkinan keberpihakan dalam simpulan Anda, serta koreksi yang Anda lakukan setelah pemeriksaan tersebut.";

const FORM_A: CtTestFormContent = {
  form: "A",
  title: "Perangkat A — Pratest",
  usage: "Dipergunakan sebelum perlakuan, pada kelas eksperimen maupun kelas kontrol.",
  passages: [
    {
      number: 1,
      text: "Pemerintah sebuah kota menyiapkan rancangan peraturan daerah yang membatasi jam berjualan pedagang kaki lima di kawasan pusat kota menjadi pukul 17.00 sampai 22.00. Naskah rancangan menyebutkan bahwa pembatasan bertujuan menata ketertiban, kebersihan, dan kelancaran lalu lintas. Perwakilan paguyuban pedagang menolak dan menyatakan bahwa sebagian besar anggotanya menggantungkan penghasilan pada jam pagi dan siang. Pemerintah kota menyatakan telah menyiapkan lokasi binaan sebagai pengganti, meskipun lokasi tersebut berjarak sekitar tiga kilometer dari pusat kota. Dalam rapat dengar pendapat, seorang anggota dewan menyatakan bahwa penataan adalah kewajiban pemerintah dan penolakan pedagang menunjukkan sikap tidak tertib.",
      glossary: `Lokasi binaan: tempat berjualan yang disediakan dan ditata pemerintah daerah. ${GLOSSARY_HEARING}`,
      items: [
        {
          number: 1,
          skill: "interpretation",
          prompt:
            "Jelaskan pokok persoalan yang diperdebatkan dalam wacana tersebut. Uraikan pula apa yang dikehendaki pemerintah kota dan apa yang dikehendaki paguyuban pedagang. Gunakan rumusan Anda sendiri, bukan kutipan kalimat dalam wacana.",
        },
        { number: 2, skill: "analysis", prompt: PROMPT_ANALYSIS_2 },
      ],
    },
    {
      number: 2,
      text: "Sebuah unggahan di media sosial menyebar luas dengan isi: “Mulai bulan depan seluruh penerima bantuan sosial akan dicoret jika memiliki kendaraan bermotor. Sudah 2,5 juta keluarga dihapus dari daftar.” Unggahan itu tidak mencantumkan sumber, tidak menyebut nama lembaga yang mengeluarkan ketentuan, dan tidak melampirkan tautan dokumen resmi. Dalam kolom komentar, sebagian warganet membagikan tangkapan layar berita dari situs yang tidak dikenal, sementara sebagian lain menyatakan telah memeriksa ke kantor kelurahan dan tidak memperoleh pemberitahuan apa pun. Unggahan tersebut telah dibagikan ulang puluhan ribu kali dalam dua hari.",
      items: [
        {
          number: 3,
          skill: "evaluation",
          prompt:
            "Nilailah kesahihan klaim dalam unggahan tersebut. Kemukakan sekurang-kurangnya tiga alasan yang mendasari penilaian Anda, lalu jelaskan langkah pemeriksaan yang semestinya ditempuh untuk memastikan kebenaran klaim itu.",
        },
        { number: 4, skill: "inference", prompt: PROMPT_INFERENCE_4 },
      ],
    },
    {
      number: 3,
      text: "Dalam musyawarah desa, warga membahas penggunaan dana desa tahun berjalan. Kelompok pertama mengusulkan dana dipergunakan untuk pengerasan jalan usaha tani karena dinilai langsung menunjang penghasilan petani. Kelompok kedua mengusulkan dana dipergunakan untuk pembangunan gedung serbaguna karena desa belum memiliki tempat pertemuan yang memadai. Kepala desa menyatakan dana tidak mencukupi untuk keduanya. Sebagian peserta musyawarah mengusulkan pemungutan suara, sebagian lain berpendapat keputusan semestinya diambil melalui musyawarah mufakat sebagaimana amanat sila keempat Pancasila.",
      items: [
        { number: 5, skill: "explanation", prompt: PROMPT_EXPLANATION_5 },
        {
          number: 6,
          skill: "self_regulation",
          prompt: PROMPT_SELF_REGULATION_6,
          reviews: 5,
        },
      ],
    },
    {
      number: 4,
      text: "Sebuah perguruan tinggi menerbitkan surat edaran yang mengatur penggunaan kecerdasan artifisial dalam penyelesaian tugas kuliah. Surat edaran itu memuat empat ketentuan: mahasiswa wajib mencantumkan bagian tugas yang dikerjakan dengan bantuan kecerdasan artifisial; mahasiswa wajib memeriksa kebenaran setiap rujukan yang dihasilkan sistem; dosen berwenang meminta mahasiswa menjelaskan ulang isi tugasnya secara lisan; dan tugas yang seluruhnya dihasilkan sistem dinyatakan tidak memenuhi syarat. Sebagian mahasiswa menilai ketentuan itu menghambat, sebagian dosen menilai ketentuan itu belum cukup tegas.",
      glossary:
        "Surat edaran: naskah dinas yang memuat pemberitahuan atau petunjuk dari pimpinan lembaga.",
      items: [
        {
          number: 7,
          skill: "interpretation",
          prompt:
            "Uraikan dengan rumusan Anda sendiri apa yang diatur dan apa yang belum diatur oleh surat edaran tersebut.",
        },
        {
          number: 8,
          skill: "evaluation",
          prompt:
            "Nilailah kekuatan dan kelemahan ketentuan dalam surat edaran itu sebagai sarana menjaga kejujuran akademik. Kemukakan penilaian Anda disertai alasan untuk sekurang-kurangnya dua ketentuan.",
        },
      ],
    },
    {
      number: 5,
      text: "Dalam sebuah diskusi publik, seorang pembicara mengusulkan agar seluruh perusahaan swasta diwajibkan menyelenggarakan upacara bendera setiap tanggal 17. Ia berpendapat kewajiban itu akan memperkuat rasa kebangsaan pekerja. Pembicara kedua menolak dengan alasan rasa kebangsaan tidak tumbuh melalui kewajiban administratif, dan bahwa negara sebaiknya tidak mengatur terlalu jauh kegiatan internal perusahaan. Pembicara ketiga menyatakan persoalannya bukan pada wajib atau tidak wajib, melainkan pada apakah pekerja memperoleh ruang untuk memahami makna kebangsaan dalam pekerjaan sehari-hari.",
      items: [
        { number: 9, skill: "analysis", prompt: PROMPT_ANALYSIS_9 },
        { number: 10, skill: "explanation", prompt: PROMPT_EXPLANATION_10 },
      ],
    },
    {
      number: 6,
      text: "Pemerintah daerah merencanakan relokasi permukiman di bantaran sungai yang kerap terdampak banjir. Rencana itu memuat penyediaan rumah susun sewa bagi warga terdampak dan masa transisi selama enam bulan. Hasil pendataan menunjukkan sebagian warga telah menempati lokasi tersebut lebih dari dua puluh tahun, sebagian memiliki bukti penguasaan tanah yang tidak seragam, dan sebagian bekerja pada sektor yang terikat pada lokasi itu. Dalam konsultasi publik, sejumlah warga menyatakan bersedia pindah apabila jaminan pekerjaan dan jarak sekolah anak dipertimbangkan.",
      items: [
        {
          number: 11,
          skill: "inference",
          prompt:
            "Berdasarkan keterangan dalam wacana, simpulan apa yang dapat ditarik mengenai kesiapan warga menerima rencana relokasi? Nyatakan simpulan Anda beserta syarat yang menyertainya, dan jelaskan keterangan tambahan apa yang masih diperlukan.",
        },
        {
          number: 12,
          skill: "self_regulation",
          prompt: PROMPT_SELF_REGULATION_12,
          reviews: 11,
        },
      ],
    },
  ],
};

const FORM_B: CtTestFormContent = {
  form: "B",
  title: "Perangkat B — Pascates",
  usage: "Dipergunakan setelah perlakuan, pada kelas eksperimen maupun kelas kontrol.",
  passages: [
    {
      number: 1,
      text: "Pemerintah sebuah kota menyiapkan rancangan peraturan daerah yang melarang pemasangan papan reklame pada kawasan cagar budaya. Naskah rancangan menyebutkan tujuan pelestarian wajah kawasan bersejarah dan keselamatan pejalan kaki. Perhimpunan pengusaha periklanan menolak dan menyatakan bahwa larangan itu menghilangkan sumber penghasilan sejumlah usaha kecil pemasang reklame. Pemerintah kota menyatakan telah menyiapkan kawasan alternatif pemasangan reklame, meskipun kawasan tersebut berada jauh dari pusat keramaian. Dalam rapat dengar pendapat, seorang anggota dewan menyatakan bahwa pelestarian kawasan adalah kewajiban bersama dan penolakan pengusaha menunjukkan sikap mementingkan diri sendiri.",
      glossary: `Kawasan cagar budaya: kawasan yang dilindungi karena nilai sejarah dan budayanya. ${GLOSSARY_HEARING}`,
      items: [
        {
          number: 1,
          skill: "interpretation",
          prompt:
            "Jelaskan pokok persoalan yang diperdebatkan dalam wacana tersebut. Uraikan pula apa yang dikehendaki pemerintah kota dan apa yang dikehendaki perhimpunan pengusaha. Gunakan rumusan Anda sendiri, bukan kutipan kalimat dalam wacana.",
        },
        { number: 2, skill: "analysis", prompt: PROMPT_ANALYSIS_2 },
      ],
    },
    {
      number: 2,
      text: "Sebuah pesan berantai menyebar melalui aplikasi percakapan dengan isi: “Mulai awal tahun seluruh kartu tanda penduduk lama tidak berlaku dan harus diganti dengan dipungut biaya. Sudah 1,8 juta warga ditolak layanan karena belum mengganti.” Pesan itu tidak mencantumkan sumber, tidak menyebut lembaga yang menerbitkan ketentuan, dan tidak melampirkan tautan dokumen resmi. Sebagian penerima membagikan tangkapan layar dari kanal yang tidak dikenal, sementara sebagian lain menyatakan telah bertanya ke kantor kecamatan dan tidak memperoleh pemberitahuan apa pun. Pesan tersebut diteruskan puluhan ribu kali dalam tiga hari.",
      items: [
        {
          number: 3,
          skill: "evaluation",
          prompt:
            "Nilailah kesahihan klaim dalam pesan tersebut. Kemukakan sekurang-kurangnya tiga alasan yang mendasari penilaian Anda, lalu jelaskan langkah pemeriksaan yang semestinya ditempuh untuk memastikan kebenaran klaim itu.",
        },
        { number: 4, skill: "inference", prompt: PROMPT_INFERENCE_4 },
      ],
    },
    {
      number: 3,
      text: "Dalam rapat kerja organisasi kemahasiswaan, peserta membahas alokasi dana kegiatan tahun berjalan. Kelompok pertama mengusulkan dana dipergunakan untuk pelatihan keterampilan kerja karena dinilai langsung menunjang kesiapan lulusan. Kelompok kedua mengusulkan dana dipergunakan untuk penyelenggaraan festival budaya kampus karena dinilai memperkuat kebersamaan. Ketua organisasi menyatakan dana tidak mencukupi untuk keduanya. Sebagian peserta mengusulkan pemungutan suara, sebagian lain berpendapat keputusan semestinya diambil melalui musyawarah mufakat sebagaimana amanat sila keempat Pancasila.",
      items: [
        { number: 5, skill: "explanation", prompt: PROMPT_EXPLANATION_5 },
        {
          number: 6,
          skill: "self_regulation",
          prompt: PROMPT_SELF_REGULATION_6,
          reviews: 5,
        },
      ],
    },
    {
      number: 4,
      text: "Sebuah pemerintah daerah menerbitkan peraturan tentang pemasangan kamera pengawas di ruang publik. Peraturan itu memuat empat ketentuan: pemasangan wajib disertai papan pemberitahuan yang mudah terbaca; rekaman hanya boleh dipergunakan untuk keperluan penegakan ketertiban; rekaman disimpan paling lama tiga puluh hari; dan permintaan akses rekaman oleh pihak lain harus melalui persetujuan tertulis. Sebagian warga menilai ketentuan itu belum cukup melindungi kehidupan pribadi, sebagian aparat menilai ketentuan itu menyulitkan pelaksanaan tugas.",
      glossary:
        "Kamera pengawas: kamera yang merekam keadaan suatu tempat secara terus-menerus, dikenal pula sebagai CCTV.",
      items: [
        {
          number: 7,
          skill: "interpretation",
          prompt:
            "Uraikan dengan rumusan Anda sendiri apa yang diatur dan apa yang belum diatur oleh peraturan tersebut.",
        },
        {
          number: 8,
          skill: "evaluation",
          prompt:
            "Nilailah kekuatan dan kelemahan ketentuan dalam peraturan itu sebagai sarana melindungi kepentingan warga. Kemukakan penilaian Anda disertai alasan untuk sekurang-kurangnya dua ketentuan.",
        },
      ],
    },
    {
      number: 5,
      text: "Dalam sebuah diskusi publik, seorang pembicara mengusulkan agar bahasa daerah diwajibkan sebagai muatan lokal pada seluruh jenjang pendidikan di daerahnya. Ia berpendapat kewajiban itu akan menyelamatkan bahasa daerah dari kepunahan. Pembicara kedua menolak dengan alasan pelestarian bahasa tidak tumbuh melalui kewajiban kurikuler, dan bahwa penambahan muatan akan membebani peserta didik. Pembicara ketiga menyatakan persoalannya bukan pada wajib atau tidak wajib, melainkan pada apakah bahasa daerah memperoleh ruang hidup dalam percakapan sehari-hari.",
      items: [
        { number: 9, skill: "analysis", prompt: PROMPT_ANALYSIS_9 },
        { number: 10, skill: "explanation", prompt: PROMPT_EXPLANATION_10 },
      ],
    },
    {
      number: 6,
      text: "Pemerintah kota merencanakan penertiban titik pangkalan angkutan daring yang dinilai mengganggu arus lalu lintas. Rencana itu memuat penyediaan titik jemput resmi dan masa penyesuaian selama tiga bulan. Hasil pendataan menunjukkan sebagian pengemudi telah menggunakan titik tersebut lebih dari lima tahun, sebagian memiliki izin usaha yang tidak seragam, dan sebagian menggantungkan penghasilan pada kedekatan titik dengan pusat keramaian. Dalam konsultasi publik, sejumlah pengemudi menyatakan bersedia berpindah apabila jarak titik jemput dan ketersediaan tempat berteduh dipertimbangkan.",
      items: [
        {
          number: 11,
          skill: "inference",
          prompt:
            "Berdasarkan keterangan dalam wacana, simpulan apa yang dapat ditarik mengenai kesiapan pengemudi menerima rencana penertiban? Nyatakan simpulan Anda beserta syarat yang menyertainya, dan jelaskan keterangan tambahan apa yang masih diperlukan.",
        },
        {
          number: 12,
          skill: "self_regulation",
          prompt: PROMPT_SELF_REGULATION_12,
          reviews: 11,
        },
      ],
    },
  ],
};

export const CT_TEST_FORMS: Record<CtTestForm, CtTestFormContent> = {
  A: FORM_A,
  B: FORM_B,
};

/** Kisi-kisi (Bagian C): dua butir per kecakapan dari dua wacana berbeda. */
export const CT_TEST_BLUEPRINT: readonly {
  skill: CtDimension;
  indicator: string;
  items: [number, number];
}[] = [
  {
    skill: "interpretation",
    indicator: "Menjelaskan makna isu publik, teks kebijakan, atau data kebangsaan",
    items: [1, 7],
  },
  {
    skill: "analysis",
    indicator: "Mengidentifikasi hubungan antarpernyataan, kepentingan, dan argumen",
    items: [2, 9],
  },
  {
    skill: "evaluation",
    indicator: "Menilai kredibilitas sumber dan kekuatan logis argumen",
    items: [3, 8],
  },
  {
    skill: "inference",
    indicator: "Menarik kesimpulan berdasarkan bukti yang tersedia",
    items: [4, 11],
  },
  {
    skill: "explanation",
    indicator: "Menyajikan alasan atas sikap atau keputusan secara tertata",
    items: [5, 10],
  },
  {
    skill: "self_regulation",
    indicator: "Memantau dan mengoreksi penalarannya sendiri",
    items: [6, 12],
  },
];

export function itemsOf(form: CtTestForm): CtTestItem[] {
  return CT_TEST_FORMS[form].passages.flatMap((passage) => passage.items);
}

/** Pasangan butir bergantung (Bagian I): butir pemeriksa → butir yang diperiksa. */
export const CT_TEST_DEPENDENT_ITEMS: Readonly<Record<number, number>> = {
  6: 5,
  12: 11,
};

export const CT_TEST_ITEM_SKILL: Readonly<Record<number, CtDimension>> =
  Object.fromEntries(
    CT_TEST_BLUEPRINT.flatMap((row) =>
      row.items.map((item) => [item, row.skill] as const),
    ),
  );
