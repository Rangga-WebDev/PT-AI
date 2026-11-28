/** @format */

// Instrumen 1 — Tes Kemampuan Berpikir Kritis Kewarganegaraan (versi 2).
// Isi wacana, butir, dan unsur penskoran disalin dari naskah peneliti;
// ubah hanya bersama naskahnya, dan selalu pada kedua perangkat sekaligus.

export type TestSet = "A" | "B";

export const SKILLS = [
  "Interpretasi",
  "Analisis",
  "Evaluasi",
  "Inferensi",
  "Eksplanasi",
  "Regulasi diri",
] as const;

export interface TestItem {
  no: number;
  skill: (typeof SKILLS)[number];
  passage: number;
  prompt: Record<TestSet, string>;
  elements: [string, string, string, string];
}

export interface Passage {
  no: number;
  title: Record<TestSet, string>;
  text: Record<TestSet, string>;
  glossary?: Record<TestSet, string>;
}

export const TEST_SETS: Record<TestSet, { label: string; use: string }> = {
  A: { label: "Perangkat A — Pratest", use: "Dipergunakan sebelum perlakuan, pada kelas eksperimen maupun kontrol." },
  B: { label: "Perangkat B — Pascates", use: "Dipergunakan setelah perlakuan, pada kelas eksperimen maupun kontrol." },
};

export const STUDENT_INSTRUCTIONS = [
  "Bacalah setiap wacana dengan cermat, lalu jawablah pertanyaan yang menyertainya pada ruang jawaban.",
  "Seluruh kasus dalam tes ini disusun untuk keperluan tes. Nama, angka, dan peristiwanya tidak merujuk pada kejadian tertentu, sehingga Anda tidak perlu mencari sumber aslinya.",
  "Kerjakan butir secara berurutan. Butir 6 merujuk jawaban Anda pada butir 5, dan butir 12 merujuk jawaban Anda pada butir 11.",
  "Jawaban dinilai berdasarkan mutu penalaran, bukan panjang tulisan. Tidak ada pendirian yang dianggap benar atau salah; yang dinilai adalah alasan dan dasarnya.",
  "Waktu pengerjaan 90 menit, atau sekitar 15 menit untuk setiap wacana.",
];

export const PASSAGES: Passage[] = [
  {
    no: 1,
    title: { A: "Pembatasan jam pedagang kaki lima", B: "Larangan reklame di cagar budaya" },
    text: {
      A: "Pemerintah sebuah kota menyiapkan rancangan peraturan daerah yang membatasi jam berjualan pedagang kaki lima di kawasan pusat kota menjadi pukul 17.00 sampai 22.00. Naskah rancangan menyebutkan bahwa pembatasan bertujuan menata ketertiban, kebersihan, dan kelancaran lalu lintas. Perwakilan paguyuban pedagang menolak dan menyatakan bahwa sebagian besar anggotanya menggantungkan penghasilan pada jam pagi dan siang. Pemerintah kota menyatakan telah menyiapkan lokasi binaan sebagai pengganti, meskipun lokasi tersebut berjarak sekitar tiga kilometer dari pusat kota. Dalam rapat dengar pendapat, seorang anggota dewan menyatakan bahwa penataan adalah kewajiban pemerintah dan penolakan pedagang menunjukkan sikap tidak tertib.",
      B: "Pemerintah sebuah kota menyiapkan rancangan peraturan daerah yang melarang pemasangan papan reklame pada kawasan cagar budaya. Naskah rancangan menyebutkan tujuan pelestarian wajah kawasan bersejarah dan keselamatan pejalan kaki. Perhimpunan pengusaha periklanan menolak dan menyatakan bahwa larangan itu menghilangkan sumber penghasilan sejumlah usaha kecil pemasang reklame. Pemerintah kota menyatakan telah menyiapkan kawasan alternatif pemasangan reklame, meskipun kawasan tersebut berada jauh dari pusat keramaian. Dalam rapat dengar pendapat, seorang anggota dewan menyatakan bahwa pelestarian kawasan adalah kewajiban bersama dan penolakan pengusaha menunjukkan sikap mementingkan diri sendiri.",
    },
    glossary: {
      A: "Lokasi binaan: tempat berjualan yang disediakan dan ditata pemerintah daerah. Rapat dengar pendapat: rapat dewan perwakilan rakyat daerah untuk mendengar masukan pihak yang berkepentingan.",
      B: "Kawasan cagar budaya: kawasan yang dilindungi karena nilai sejarah dan budayanya. Rapat dengar pendapat: rapat dewan perwakilan rakyat daerah untuk mendengar masukan pihak yang berkepentingan.",
    },
  },
  {
    no: 2,
    title: { A: "Pencoretan bantuan sosial", B: "Penggantian KTP berbayar" },
    text: {
      A: "Sebuah unggahan di media sosial menyebar luas dengan isi: “Mulai bulan depan seluruh penerima bantuan sosial akan dicoret jika memiliki kendaraan bermotor. Sudah 2,5 juta keluarga dihapus dari daftar.” Unggahan itu tidak mencantumkan sumber, tidak menyebut nama lembaga yang mengeluarkan ketentuan, dan tidak melampirkan tautan dokumen resmi. Dalam kolom komentar, sebagian warganet membagikan tangkapan layar berita dari situs yang tidak dikenal, sementara sebagian lain menyatakan telah memeriksa ke kantor kelurahan dan tidak memperoleh pemberitahuan apa pun. Unggahan tersebut telah dibagikan ulang puluhan ribu kali dalam dua hari.",
      B: "Sebuah pesan berantai menyebar melalui aplikasi percakapan dengan isi: “Mulai awal tahun seluruh kartu tanda penduduk lama tidak berlaku dan harus diganti dengan dipungut biaya. Sudah 1,8 juta warga ditolak layanan karena belum mengganti.” Pesan itu tidak mencantumkan sumber, tidak menyebut lembaga yang menerbitkan ketentuan, dan tidak melampirkan tautan dokumen resmi. Sebagian penerima membagikan tangkapan layar dari kanal yang tidak dikenal, sementara sebagian lain menyatakan telah bertanya ke kantor kecamatan dan tidak memperoleh pemberitahuan apa pun. Pesan tersebut diteruskan puluhan ribu kali dalam tiga hari.",
    },
  },
  {
    no: 3,
    title: { A: "Dana desa", B: "Dana organisasi kemahasiswaan" },
    text: {
      A: "Dalam musyawarah desa, warga membahas penggunaan dana desa tahun berjalan. Kelompok pertama mengusulkan dana dipergunakan untuk pengerasan jalan usaha tani karena dinilai langsung menunjang penghasilan petani. Kelompok kedua mengusulkan dana dipergunakan untuk pembangunan gedung serbaguna karena desa belum memiliki tempat pertemuan yang memadai. Kepala desa menyatakan dana tidak mencukupi untuk keduanya. Sebagian peserta musyawarah mengusulkan pemungutan suara, sebagian lain berpendapat keputusan semestinya diambil melalui musyawarah mufakat sebagaimana amanat sila keempat Pancasila.",
      B: "Dalam rapat kerja organisasi kemahasiswaan, peserta membahas alokasi dana kegiatan tahun berjalan. Kelompok pertama mengusulkan dana dipergunakan untuk pelatihan keterampilan kerja karena dinilai langsung menunjang kesiapan lulusan. Kelompok kedua mengusulkan dana dipergunakan untuk penyelenggaraan festival budaya kampus karena dinilai memperkuat kebersamaan. Ketua organisasi menyatakan dana tidak mencukupi untuk keduanya. Sebagian peserta mengusulkan pemungutan suara, sebagian lain berpendapat keputusan semestinya diambil melalui musyawarah mufakat sebagaimana amanat sila keempat Pancasila.",
    },
  },
  {
    no: 4,
    title: { A: "Surat edaran kecerdasan artifisial", B: "Peraturan kamera pengawas" },
    text: {
      A: "Sebuah perguruan tinggi menerbitkan surat edaran yang mengatur penggunaan kecerdasan artifisial dalam penyelesaian tugas kuliah. Surat edaran itu memuat empat ketentuan: mahasiswa wajib mencantumkan bagian tugas yang dikerjakan dengan bantuan kecerdasan artifisial; mahasiswa wajib memeriksa kebenaran setiap rujukan yang dihasilkan sistem; dosen berwenang meminta mahasiswa menjelaskan ulang isi tugasnya secara lisan; dan tugas yang seluruhnya dihasilkan sistem dinyatakan tidak memenuhi syarat. Sebagian mahasiswa menilai ketentuan itu menghambat, sebagian dosen menilai ketentuan itu belum cukup tegas.",
      B: "Sebuah pemerintah daerah menerbitkan peraturan tentang pemasangan kamera pengawas di ruang publik. Peraturan itu memuat empat ketentuan: pemasangan wajib disertai papan pemberitahuan yang mudah terbaca; rekaman hanya boleh dipergunakan untuk keperluan penegakan ketertiban; rekaman disimpan paling lama tiga puluh hari; dan permintaan akses rekaman oleh pihak lain harus melalui persetujuan tertulis. Sebagian warga menilai ketentuan itu belum cukup melindungi kehidupan pribadi, sebagian aparat menilai ketentuan itu menyulitkan pelaksanaan tugas.",
    },
    glossary: {
      A: "Surat edaran: naskah dinas yang memuat pemberitahuan atau petunjuk dari pimpinan lembaga.",
      B: "Kamera pengawas: kamera yang merekam keadaan suatu tempat secara terus-menerus, dikenal pula sebagai CCTV.",
    },
  },
  {
    no: 5,
    title: { A: "Upacara bendera di perusahaan", B: "Bahasa daerah sebagai muatan lokal" },
    text: {
      A: "Dalam sebuah diskusi publik, seorang pembicara mengusulkan agar seluruh perusahaan swasta diwajibkan menyelenggarakan upacara bendera setiap tanggal 17. Ia berpendapat kewajiban itu akan memperkuat rasa kebangsaan pekerja. Pembicara kedua menolak dengan alasan rasa kebangsaan tidak tumbuh melalui kewajiban administratif, dan bahwa negara sebaiknya tidak mengatur terlalu jauh kegiatan internal perusahaan. Pembicara ketiga menyatakan persoalannya bukan pada wajib atau tidak wajib, melainkan pada apakah pekerja memperoleh ruang untuk memahami makna kebangsaan dalam pekerjaan sehari-hari.",
      B: "Dalam sebuah diskusi publik, seorang pembicara mengusulkan agar bahasa daerah diwajibkan sebagai muatan lokal pada seluruh jenjang pendidikan di daerahnya. Ia berpendapat kewajiban itu akan menyelamatkan bahasa daerah dari kepunahan. Pembicara kedua menolak dengan alasan pelestarian bahasa tidak tumbuh melalui kewajiban kurikuler, dan bahwa penambahan muatan akan membebani peserta didik. Pembicara ketiga menyatakan persoalannya bukan pada wajib atau tidak wajib, melainkan pada apakah bahasa daerah memperoleh ruang hidup dalam percakapan sehari-hari.",
    },
  },
  {
    no: 6,
    title: { A: "Relokasi bantaran sungai", B: "Penertiban pangkalan angkutan daring" },
    text: {
      A: "Pemerintah daerah merencanakan relokasi permukiman di bantaran sungai yang kerap terdampak banjir. Rencana itu memuat penyediaan rumah susun sewa bagi warga terdampak dan masa transisi selama enam bulan. Hasil pendataan menunjukkan sebagian warga telah menempati lokasi tersebut lebih dari dua puluh tahun, sebagian memiliki bukti penguasaan tanah yang tidak seragam, dan sebagian bekerja pada sektor yang terikat pada lokasi itu. Dalam konsultasi publik, sejumlah warga menyatakan bersedia pindah apabila jaminan pekerjaan dan jarak sekolah anak dipertimbangkan.",
      B: "Pemerintah kota merencanakan penertiban titik pangkalan angkutan daring yang dinilai mengganggu arus lalu lintas. Rencana itu memuat penyediaan titik jemput resmi dan masa penyesuaian selama tiga bulan. Hasil pendataan menunjukkan sebagian pengemudi telah menggunakan titik tersebut lebih dari lima tahun, sebagian memiliki izin usaha yang tidak seragam, dan sebagian menggantungkan penghasilan pada kedekatan titik dengan pusat keramaian. Dalam konsultasi publik, sejumlah pengemudi menyatakan bersedia berpindah apabila jarak titik jemput dan ketersediaan tempat berteduh dipertimbangkan.",
    },
  },
];

const same = (text: string): Record<TestSet, string> => ({ A: text, B: text });

export const ITEMS: TestItem[] = [
  {
    no: 1, skill: "Interpretasi", passage: 1,
    prompt: {
      A: "Jelaskan pokok persoalan yang diperdebatkan dalam wacana tersebut. Uraikan pula apa yang dikehendaki pemerintah kota dan apa yang dikehendaki paguyuban pedagang. Gunakan rumusan Anda sendiri, bukan kutipan kalimat dalam wacana.",
      B: "Jelaskan pokok persoalan yang diperdebatkan dalam wacana tersebut. Uraikan pula apa yang dikehendaki pemerintah kota dan apa yang dikehendaki perhimpunan pengusaha. Gunakan rumusan Anda sendiri, bukan kutipan kalimat dalam wacana.",
    },
    elements: [
      "Pokok persoalan dirumuskan sebagai benturan dua kepentingan, bukan sekadar mengulang isi kebijakan",
      "Kehendak pemerintah kota diuraikan tepat",
      "Kehendak pihak lain diuraikan, bukan hanya disebut menolak",
      "Dirumuskan dengan kalimat sendiri: kalimat yang disalin utuh atau hampir utuh dari wacana tidak lebih dari satu",
    ],
  },
  {
    no: 2, skill: "Analisis", passage: 1,
    prompt: same("Pilahlah pernyataan dalam wacana tersebut ke dalam tiga kelompok: fakta, opini, dan asumsi. Tuliskan sekurang-kurangnya dua contoh untuk setiap kelompok, lalu jelaskan dasar penggolongan yang Anda pergunakan."),
    elements: [
      "Sekurang-kurangnya dua fakta digolongkan tepat",
      "Sekurang-kurangnya dua opini digolongkan tepat",
      "Sekurang-kurangnya dua asumsi (anggapan tersirat) digolongkan tepat",
      "Dasar penggolongan dijelaskan: fakta dapat diperiksa, opini adalah penilaian pihak tertentu, asumsi adalah anggapan tidak tertulis yang diperlukan agar argumen berlaku",
    ],
  },
  {
    no: 3, skill: "Evaluasi", passage: 2,
    prompt: {
      A: "Nilailah kesahihan klaim dalam unggahan tersebut. Kemukakan sekurang-kurangnya tiga alasan yang mendasari penilaian Anda, lalu jelaskan langkah pemeriksaan yang semestinya ditempuh untuk memastikan kebenaran klaim itu.",
      B: "Nilailah kesahihan klaim dalam pesan tersebut. Kemukakan sekurang-kurangnya tiga alasan yang mendasari penilaian Anda, lalu jelaskan langkah pemeriksaan yang semestinya ditempuh untuk memastikan kebenaran klaim itu.",
    },
    elements: [
      "Penilaian kesahihan dinyatakan tegas dan sejalan dengan keterangan wacana (klaim belum dapat dipercaya)",
      "Sekurang-kurangnya dua alasan berbeda yang tepat; alasan yang sama dengan kata lain dihitung satu",
      "Alasan ketiga yang tepat, termasuk mengenali bahwa banyaknya pembagian bukan bukti kebenaran",
      "Sekurang-kurangnya satu langkah pemeriksaan yang menuju sumber primer, yakni lembaga penerbit ketentuan atau dokumen resminya",
    ],
  },
  {
    no: 4, skill: "Inferensi", passage: 2,
    prompt: same("Berdasarkan keterangan yang tersedia dalam wacana, simpulan apa yang dapat Anda tarik mengenai ketentuan tersebut? Nyatakan simpulan Anda beserta syarat yang menyertainya, dan jelaskan bukti tambahan apa yang masih Anda perlukan."),
    elements: [
      "Simpulan tidak melampaui bukti: keberadaan ketentuan belum dapat dipastikan. Simpulan \"pasti benar\" atau \"pasti hoaks\" tidak memenuhi unsur ini",
      "Syarat yang dapat mengubah simpulan dinyatakan",
      "Rantai penalaran dari bukti menuju simpulan tampak",
      "Bukti tambahan yang masih diperlukan disebut",
    ],
  },
  {
    no: 5, skill: "Eksplanasi", passage: 3,
    prompt: same("Tentukan sikap Anda: usulan mana yang sebaiknya dipilih, dan dengan cara apa keputusan itu sebaiknya diambil. Susunlah argumentasi tertulis yang runtut atas sikap Anda, disertai dasar nilai Pancasila atau ketentuan lain yang relevan."),
    elements: [
      "Pendirian jelas atas dua hal: usulan yang dipilih dan cara mengambil keputusan. Pilihan apa pun dapat memperoleh skor penuh",
      "Sekurang-kurangnya dua alasan yang berkaitan dengan keterangan wacana",
      "Dasar nilai atau ketentuan disebut dan dikaitkan dengan pendirian. Menyebut sila Pancasila tanpa menunjukkan kaitannya tidak memenuhi unsur ini",
      "Susunan runtut: pendirian, alasan, dasar, simpulan",
    ],
  },
  {
    no: 6, skill: "Regulasi diri", passage: 3,
    prompt: same("Bacalah kembali argumentasi yang Anda susun pada butir 5. Kenali sekurang-kurangnya dua kelemahan atau kemungkinan keberpihakan dalam penalaran Anda sendiri, sebutkan asumsi yang Anda pergunakan, lalu tuliskan perbaikan yang Anda lakukan."),
    elements: [
      "Kelemahan pertama yang menunjuk bagian tertentu dari argumen pada butir 5",
      "Kelemahan atau keberpihakan kedua yang juga menunjuk bagian tertentu",
      "Asumsi yang dipergunakan disebut",
      "Perbaikan ditulis isinya, bukan sekadar niat memperbaiki",
    ],
  },
  {
    no: 7, skill: "Interpretasi", passage: 4,
    prompt: {
      A: "Uraikan dengan rumusan Anda sendiri apa yang diatur dan apa yang belum diatur oleh surat edaran tersebut.",
      B: "Uraikan dengan rumusan Anda sendiri apa yang diatur dan apa yang belum diatur oleh peraturan tersebut.",
    },
    elements: [
      "Tujuan pengaturan dirumuskan",
      "Sekurang-kurangnya dua hal yang diatur diuraikan dengan rumusan sendiri",
      "Sekurang-kurangnya satu hal yang belum diatur dikenali tepat",
      "Dirumuskan dengan kalimat sendiri: kalimat yang disalin utuh atau hampir utuh dari wacana tidak lebih dari satu",
    ],
  },
  {
    no: 8, skill: "Evaluasi", passage: 4,
    prompt: {
      A: "Nilailah kekuatan dan kelemahan ketentuan dalam surat edaran itu sebagai sarana menjaga kejujuran akademik. Kemukakan penilaian Anda disertai alasan untuk sekurang-kurangnya dua ketentuan.",
      B: "Nilailah kekuatan dan kelemahan ketentuan dalam peraturan itu sebagai sarana melindungi kepentingan warga. Kemukakan penilaian Anda disertai alasan untuk sekurang-kurangnya dua ketentuan.",
    },
    elements: [
      "Ketentuan pertama dinilai disertai alasan",
      "Ketentuan kedua dinilai disertai alasan",
      "Sekurang-kurangnya satu kelemahan atau celah dikenali, bukan hanya kekuatan",
      "Kriteria penilaian dinyatakan",
    ],
  },
  {
    no: 9, skill: "Analisis", passage: 5,
    prompt: same("Identifikasi pokok pendirian masing-masing pembicara beserta alasan yang mendasarinya. Jelaskan pula di titik mana ketiga pendirian itu sesungguhnya berbeda."),
    elements: [
      "Pendirian pembicara pertama beserta alasannya",
      "Pendirian pembicara kedua beserta alasannya",
      "Pendirian pembicara ketiga beserta alasannya",
      "Titik perbedaan dinyatakan",
    ],
  },
  {
    no: 10, skill: "Eksplanasi", passage: 5,
    prompt: same("Susunlah argumentasi tertulis mengenai pendirian yang paling dapat Anda terima, lengkap dengan alasan dan dasar yang relevan. Sertakan satu keberatan yang mungkin diajukan pihak lain beserta tanggapan Anda."),
    elements: [
      "Pendirian jelas",
      "Sekurang-kurangnya dua alasan dan dasar yang relevan",
      "Satu keberatan pihak lain dikemukakan secara adil, tidak dipelintir",
      "Tanggapan atas keberatan itu mengena pokoknya",
    ],
  },
  {
    no: 11, skill: "Inferensi", passage: 6,
    prompt: {
      A: "Berdasarkan keterangan dalam wacana, simpulan apa yang dapat ditarik mengenai kesiapan warga menerima rencana relokasi? Nyatakan simpulan Anda beserta syarat yang menyertainya, dan jelaskan keterangan tambahan apa yang masih diperlukan.",
      B: "Berdasarkan keterangan dalam wacana, simpulan apa yang dapat ditarik mengenai kesiapan pengemudi menerima rencana penertiban? Nyatakan simpulan Anda beserta syarat yang menyertainya, dan jelaskan keterangan tambahan apa yang masih diperlukan.",
    },
    elements: [
      "Simpulan tidak melampaui bukti: kesiapan bersifat bersyarat dan beragam, tidak seluruhnya siap maupun menolak",
      "Syarat dinyatakan",
      "Rantai penalaran dari keterangan menuju simpulan tampak",
      "Keterangan tambahan yang masih diperlukan disebut",
    ],
  },
  {
    no: 12, skill: "Regulasi diri", passage: 6,
    prompt: same("Setelah menuliskan simpulan pada butir 11, periksalah kembali proses berpikir Anda. Jelaskan asumsi yang Anda pergunakan tanpa disadari, kemungkinan keberpihakan dalam simpulan Anda, serta koreksi yang Anda lakukan setelah pemeriksaan tersebut."),
    elements: [
      "Asumsi yang dipergunakan tanpa disadari disebut spesifik",
      "Kemungkinan keberpihakan dikenali",
      "Letak kelemahan dalam simpulan butir 11 ditunjuk",
      "Koreksi ditulis isinya",
    ],
  },
];

/** Butir regulasi diri dan butir sumber yang diperiksanya (Bagian I). */
export const DEPENDENT_ITEMS: Record<number, number> = { 6: 5, 12: 11 };

export const MAX_SCORE = 48;

/** Jawaban per butir: unsur U1–U4 yang terpenuhi dan penanda tidak menjawab. */
export interface ItemMark {
  u: [boolean, boolean, boolean, boolean];
  blank: boolean;
}

export type SheetMarks = Record<string, ItemMark>;

/** Tabel konversi Bagian G. */
export function rawItemScore(mark: ItemMark | undefined): number {
  if (!mark || mark.blank) return 0;
  const n = mark.u.filter(Boolean).length;
  return n >= 2 ? n : 1;
}

export interface ScoredSheet {
  items: Record<number, number>;
  kCodes: number[];
  total: number;
  grade: number;
}

/** Skor per butir dengan ketentuan kode K (Bagian I). */
export function scoreSheet(marks: SheetMarks): ScoredSheet {
  const items: Record<number, number> = {};
  for (const item of ITEMS) items[item.no] = rawItemScore(marks[String(item.no)]);
  const kCodes: number[] = [];
  for (const [dep, src] of Object.entries(DEPENDENT_ITEMS)) {
    if (items[src] === 0) {
      items[Number(dep)] = 0;
      kCodes.push(Number(dep));
    }
  }
  const total = Object.values(items).reduce((a, b) => a + b, 0);
  return { items, kCodes, total, grade: (total / MAX_SCORE) * 100 };
}

export function skillScores(items: Record<number, number>): Record<string, number> {
  const out: Record<string, number> = {};
  for (const skill of SKILLS) out[skill] = 0;
  for (const item of ITEMS) out[item.skill] = (out[item.skill] ?? 0) + (items[item.no] ?? 0);
  return out;
}

/** Kappa Cohen tanpa bobot atas pasangan skor butir (kategori 0–4). */
export function cohenKappa(pairs: Array<[number, number]>): number | null {
  const n = pairs.length;
  if (n === 0) return null;
  const agree = pairs.filter(([a, b]) => a === b).length / n;
  let expected = 0;
  for (let c = 0; c <= 4; c++) {
    const p1 = pairs.filter(([a]) => a === c).length / n;
    const p2 = pairs.filter(([, b]) => b === c).length / n;
    expected += p1 * p2;
  }
  if (expected === 1) return agree === 1 ? 1 : null;
  return (agree - expected) / (1 - expected);
}

/** ICC(2,1): dua arah acak, kesepakatan absolut, penilai tunggal (Koo & Li, 2016). */
export function icc21(pairs: Array<[number, number]>): number | null {
  const n = pairs.length;
  const k = 2;
  if (n < 2) return null;
  const grand = pairs.reduce((s, [a, b]) => s + a + b, 0) / (n * k);
  const rowMeans = pairs.map(([a, b]) => (a + b) / 2);
  const colMeans = [0, 1].map((j) => pairs.reduce((s, p) => s + p[j]!, 0) / n);
  const ssr = k * rowMeans.reduce((s, m) => s + (m - grand) ** 2, 0);
  const ssc = n * colMeans.reduce((s, m) => s + (m - grand) ** 2, 0);
  const sst = pairs.reduce((s, [a, b]) => s + (a - grand) ** 2 + (b - grand) ** 2, 0);
  const sse = sst - ssr - ssc;
  const msr = ssr / (n - 1);
  const msc = ssc / (k - 1);
  const mse = sse / ((n - 1) * (k - 1));
  const denom = msr + (k - 1) * mse + (k * (msc - mse)) / n;
  return denom === 0 ? null : (msr - mse) / denom;
}

export function kappaLabel(kappa: number): string {
  if (kappa >= 0.81) return "Hampir sempurna";
  if (kappa >= 0.61) return "Kuat";
  if (kappa >= 0.41) return "Sedang";
  if (kappa >= 0.21) return "Cukup";
  return "Lemah";
}

export function iccLabel(icc: number): string {
  if (icc >= 0.9) return "Sangat baik";
  if (icc >= 0.75) return "Baik";
  if (icc >= 0.5) return "Sedang";
  return "Rendah";
}

export const KAPPA_THRESHOLD = 0.61;
export const DOUBLE_SCORE_SHARE = 0.3;

export const GROUPS = ["eksperimen", "kontrol", "uji coba"] as const;
export type StudyGroup = (typeof GROUPS)[number];
