/** @format */

import type { CtDimension } from "@/lib/constants/stages";

/**
 * Pedoman penskoran (Bagian G), rubrik per kecakapan (Bagian H), dan lembar
 * jangkar (Bagian M) Instrumen 1 versi 2. Penilai menandai unsur U1–U4 yang
 * terpenuhi; skor butir mengikuti tabel konversi.
 */

export type ScoringElementCode = "U1" | "U2" | "U3" | "U4";

export const SCORING_ELEMENT_CODES: readonly ScoringElementCode[] = [
  "U1",
  "U2",
  "U3",
  "U4",
];

export interface ScoringElement {
  code: ScoringElementCode;
  criterion: string;
  exampleA?: string;
  exampleB?: string;
}

export const SCORE_CONVERSION: readonly { score: number; condition: string }[] =
  [
    { score: 4, condition: "Keempat unsur terpenuhi" },
    { score: 3, condition: "Tiga unsur terpenuhi" },
    { score: 2, condition: "Dua unsur terpenuhi" },
    {
      score: 1,
      condition:
        "Jawaban berkaitan dengan wacana dan pertanyaan, tetapi paling banyak satu unsur terpenuhi",
    },
    {
      score: 0,
      condition:
        "Tidak menjawab, atau jawaban sama sekali tidak berkaitan dengan wacana dan pertanyaan",
    },
  ];

export const SCORING_NOTE =
  "Sebuah unsur dihitung terpenuhi apabila isinya tepat dan dinyatakan secara tersurat; unsur yang disebut tetapi keliru tidak dihitung. Contoh memuat isi yang dapat diterima, bukan satu-satunya jawaban yang benar.";

const OWN_WORDS =
  "Dirumuskan dengan kalimat sendiri: kalimat yang disalin utuh atau hampir utuh dari wacana tidak lebih dari satu";

export const SCORING_GUIDE: Readonly<Record<number, ScoringElement[]>> = {
  1: [
    {
      code: "U1",
      criterion:
        "Pokok persoalan dirumuskan sebagai benturan dua kepentingan, bukan sekadar mengulang isi kebijakan",
      exampleA:
        "Penataan pusat kota melalui pembatasan jam berjualan berbenturan dengan penghasilan pedagang yang bergantung pada jam pagi dan siang",
      exampleB:
        "Pelestarian kawasan cagar budaya melalui larangan reklame berbenturan dengan penghasilan usaha kecil pemasang reklame",
    },
    {
      code: "U2",
      criterion: "Kehendak pemerintah kota diuraikan tepat",
      exampleA:
        "Ketertiban, kebersihan, kelancaran lalu lintas; menawarkan lokasi binaan",
      exampleB:
        "Pelestarian wajah kawasan, keselamatan pejalan kaki; menawarkan kawasan alternatif",
    },
    {
      code: "U3",
      criterion: "Kehendak pihak lain diuraikan, bukan hanya disebut menolak",
      exampleA:
        "Pedagang ingin tetap berjualan pada jam dan lokasi yang dekat dengan pembeli",
      exampleB:
        "Pengusaha ingin tetap dapat memasang reklame di lokasi yang ramai",
    },
    { code: "U4", criterion: OWN_WORDS },
  ],
  2: [
    {
      code: "U1",
      criterion: "Sekurang-kurangnya dua fakta digolongkan tepat",
      exampleA:
        "Rancangan membatasi jam 17.00–22.00; lokasi binaan berjarak sekitar tiga kilometer; paguyuban menyatakan menolak",
      exampleB:
        "Rancangan melarang reklame di kawasan cagar budaya; kawasan alternatif jauh dari keramaian; perhimpunan menyatakan menolak",
    },
    {
      code: "U2",
      criterion: "Sekurang-kurangnya dua opini digolongkan tepat",
      exampleA:
        "Penolakan pedagang menunjukkan sikap tidak tertib; penataan adalah kewajiban pemerintah",
      exampleB:
        "Penolakan pengusaha menunjukkan sikap mementingkan diri sendiri; pelestarian adalah kewajiban bersama",
    },
    {
      code: "U3",
      criterion:
        "Sekurang-kurangnya dua asumsi (anggapan tersirat) digolongkan tepat",
      exampleA:
        "Pembatasan jam akan menghasilkan ketertiban; pedagang tetap memperoleh pembeli di lokasi binaan; menolak kebijakan berarti tidak tertib",
      exampleB:
        "Reklame merusak wajah kawasan; pengusaha tetap memperoleh nilai iklan di kawasan alternatif; menolak kebijakan berarti mementingkan diri",
    },
    {
      code: "U4",
      criterion:
        "Dasar penggolongan dijelaskan: fakta dapat diperiksa, opini adalah penilaian pihak tertentu, asumsi adalah anggapan tidak tertulis yang diperlukan agar argumen berlaku",
    },
  ],
  3: [
    {
      code: "U1",
      criterion:
        "Penilaian kesahihan dinyatakan tegas dan sejalan dengan keterangan wacana (klaim belum dapat dipercaya)",
    },
    {
      code: "U2",
      criterion:
        "Sekurang-kurangnya dua alasan berbeda yang tepat. Alasan yang sama dengan kata lain dihitung satu",
      exampleA:
        "Tanpa sumber dan lembaga penerbit; angka 2,5 juta tanpa dasar; keterangan kelurahan bertentangan; tangkapan layar dari situs tak dikenal",
      exampleB:
        "Tanpa sumber dan lembaga penerbit; angka 1,8 juta tanpa dasar; keterangan kecamatan bertentangan; tangkapan layar dari kanal tak dikenal",
    },
    {
      code: "U3",
      criterion:
        "Alasan ketiga yang tepat, termasuk mengenali bahwa banyaknya pembagian bukan bukti kebenaran",
    },
    {
      code: "U4",
      criterion:
        "Sekurang-kurangnya satu langkah pemeriksaan yang menuju sumber primer, yakni lembaga penerbit ketentuan atau dokumen resminya",
      exampleA:
        "Memeriksa kanal resmi kementerian atau dinas yang membidangi sosial; meminta dokumen ketentuannya",
      exampleB:
        "Memeriksa kanal resmi dinas kependudukan dan pencatatan sipil; meminta dokumen ketentuannya",
    },
  ],
  4: [
    {
      code: "U1",
      criterion:
        "Simpulan tidak melampaui bukti: keberadaan ketentuan belum dapat dipastikan. Simpulan \"pasti benar\" atau \"pasti hoaks\" tidak memenuhi unsur ini",
    },
    {
      code: "U2",
      criterion: "Syarat yang dapat mengubah simpulan dinyatakan",
      exampleA:
        "Simpulan berubah bila ada pengumuman resmi yang belum sampai ke kelurahan",
      exampleB:
        "Simpulan berubah bila ada pengumuman resmi yang belum sampai ke kecamatan",
    },
    {
      code: "U3",
      criterion: "Rantai penalaran dari bukti menuju simpulan tampak",
    },
    {
      code: "U4",
      criterion: "Bukti tambahan yang masih diperlukan disebut",
      exampleA:
        "Dokumen ketentuan dari lembaga berwenang; data resmi penerima yang dicoret",
      exampleB:
        "Dokumen ketentuan dari lembaga berwenang; data resmi warga yang ditolak layanan",
    },
  ],
  5: [
    {
      code: "U1",
      criterion:
        "Pendirian jelas atas dua hal: usulan yang dipilih dan cara mengambil keputusan. Pilihan apa pun dapat memperoleh skor penuh",
    },
    {
      code: "U2",
      criterion:
        "Sekurang-kurangnya dua alasan yang berkaitan dengan keterangan wacana",
    },
    {
      code: "U3",
      criterion:
        "Dasar nilai atau ketentuan disebut dan dikaitkan dengan pendirian. Menyebut sila Pancasila tanpa menunjukkan kaitannya tidak memenuhi unsur ini",
      exampleA:
        "Sila keempat dikaitkan dengan sifat dana desa sebagai milik bersama",
      exampleB:
        "Sila keempat dikaitkan dengan sifat dana organisasi sebagai milik bersama",
    },
    {
      code: "U4",
      criterion: "Susunan runtut: pendirian, alasan, dasar, simpulan",
    },
  ],
  6: [
    {
      code: "U1",
      criterion:
        "Kelemahan pertama yang menunjuk bagian tertentu dari argumen pada butir 5",
    },
    {
      code: "U2",
      criterion:
        "Kelemahan atau keberpihakan kedua yang juga menunjuk bagian tertentu",
    },
    { code: "U3", criterion: "Asumsi yang dipergunakan disebut" },
    {
      code: "U4",
      criterion: "Perbaikan ditulis isinya, bukan sekadar niat memperbaiki",
    },
  ],
  7: [
    {
      code: "U1",
      criterion: "Tujuan pengaturan dirumuskan",
      exampleA: "Menjaga kejujuran akademik dalam pemakaian kecerdasan artifisial",
      exampleB:
        "Mengatur pemasangan dan pemakaian kamera pengawas di ruang publik",
    },
    {
      code: "U2",
      criterion:
        "Sekurang-kurangnya dua hal yang diatur diuraikan dengan rumusan sendiri",
    },
    {
      code: "U3",
      criterion: "Sekurang-kurangnya satu hal yang belum diatur dikenali tepat",
      exampleA: "Sanksi; cara memeriksa; batas bantuan yang dibolehkan",
      exampleB:
        "Sanksi pelanggaran; pejabat yang berwenang memberi persetujuan akses; hak warga atas rekaman dirinya",
    },
    { code: "U4", criterion: OWN_WORDS },
  ],
  8: [
    { code: "U1", criterion: "Ketentuan pertama dinilai disertai alasan" },
    { code: "U2", criterion: "Ketentuan kedua dinilai disertai alasan" },
    {
      code: "U3",
      criterion:
        "Sekurang-kurangnya satu kelemahan atau celah dikenali, bukan hanya kekuatan",
    },
    {
      code: "U4",
      criterion: "Kriteria penilaian dinyatakan",
      exampleA: "Keterlacakan dan pertanggungjawaban kerja mahasiswa",
      exampleB:
        "Perlindungan kehidupan pribadi dan akuntabilitas pemakaian rekaman",
    },
  ],
  9: [
    { code: "U1", criterion: "Pendirian pembicara pertama beserta alasannya" },
    { code: "U2", criterion: "Pendirian pembicara kedua beserta alasannya" },
    { code: "U3", criterion: "Pendirian pembicara ketiga beserta alasannya" },
    {
      code: "U4",
      criterion: "Titik perbedaan dinyatakan",
      exampleA:
        "Pembicara 1 dan 2 berbeda tentang dapat tidaknya kewajiban menumbuhkan rasa kebangsaan; pembicara 3 menggeser persoalan ke ruang pemaknaan",
      exampleB:
        "Pembicara 1 dan 2 berbeda tentang dapat tidaknya kewajiban kurikuler melestarikan bahasa; pembicara 3 menggeser persoalan ke ruang pemakaian",
    },
  ],
  10: [
    { code: "U1", criterion: "Pendirian jelas" },
    {
      code: "U2",
      criterion: "Sekurang-kurangnya dua alasan dan dasar yang relevan",
    },
    {
      code: "U3",
      criterion:
        "Satu keberatan pihak lain dikemukakan secara adil, tidak dipelintir",
    },
    { code: "U4", criterion: "Tanggapan atas keberatan itu mengena pokoknya" },
  ],
  11: [
    {
      code: "U1",
      criterion:
        "Simpulan tidak melampaui bukti: kesiapan bersifat bersyarat dan beragam, tidak seluruhnya siap maupun menolak",
    },
    {
      code: "U2",
      criterion: "Syarat dinyatakan",
      exampleA: "Jaminan pekerjaan; jarak sekolah anak",
      exampleB: "Jarak titik jemput; tempat berteduh",
    },
    {
      code: "U3",
      criterion: "Rantai penalaran dari keterangan menuju simpulan tampak",
      exampleA:
        "Lama tinggal, bukti penguasaan yang tidak seragam, pekerjaan yang terikat lokasi",
      exampleB:
        "Lama pemakaian titik, izin usaha yang tidak seragam, penghasilan yang terikat lokasi",
    },
    {
      code: "U4",
      criterion: "Keterangan tambahan yang masih diperlukan disebut",
      exampleA:
        "Proporsi warga yang bersedia; status lahan; jarak rumah susun ke tempat kerja",
      exampleB:
        "Jumlah pengemudi yang bersedia; jarak titik resmi ke pusat keramaian",
    },
  ],
  12: [
    {
      code: "U1",
      criterion: "Asumsi yang dipergunakan tanpa disadari disebut spesifik",
    },
    { code: "U2", criterion: "Kemungkinan keberpihakan dikenali" },
    { code: "U3", criterion: "Letak kelemahan dalam simpulan butir 11 ditunjuk" },
    { code: "U4", criterion: "Koreksi ditulis isinya" },
  ],
};

export interface RubricLevel {
  score: number;
  category: string;
  descriptor: string;
}

export const SKILL_RUBRIC: Readonly<Record<CtDimension, RubricLevel[]>> = {
  interpretation: [
    {
      score: 4,
      category: "Sangat baik",
      descriptor:
        "Keempat unsur terpenuhi. Pokok persoalan dirumuskan sebagai benturan kepentingan, kedudukan kedua pihak diuraikan tepat, seluruhnya dengan rumusan sendiri.",
    },
    {
      score: 3,
      category: "Baik",
      descriptor:
        "Tiga unsur terpenuhi. Pola yang lazim: salah satu pihak hanya disebut menolak tanpa diuraikan kehendaknya, atau lebih dari satu kalimat disalin utuh dari wacana.",
    },
    {
      score: 2,
      category: "Cukup",
      descriptor:
        "Dua unsur terpenuhi. Jawaban mulai menjadi pengulangan isi wacana dan pokok persoalan belum dirumuskan.",
    },
    {
      score: 1,
      category: "Kurang",
      descriptor:
        "Berkaitan dengan wacana, tetapi paling banyak satu unsur terpenuhi; misalnya berisi pendapat pribadi tentang kasus, bukan penafsiran atasnya.",
    },
    {
      score: 0,
      category: "Tidak ada respons",
      descriptor: "Tidak menjawab, atau jawaban tidak berkaitan dengan wacana.",
    },
  ],
  analysis: [
    {
      score: 4,
      category: "Sangat baik",
      descriptor:
        "Keempat unsur terpenuhi. Unsur wacana dipilah atau dipetakan lengkap dan tepat, dasar penggolongan atau titik perbedaan dinyatakan.",
    },
    {
      score: 3,
      category: "Baik",
      descriptor:
        "Tiga unsur terpenuhi. Pola yang lazim: satu kelompok memuat contoh yang keliru, atau dasar penggolongan tidak dijelaskan.",
    },
    {
      score: 2,
      category: "Cukup",
      descriptor: "Dua unsur terpenuhi. Biasanya asumsi tidak dikenali sama sekali.",
    },
    {
      score: 1,
      category: "Kurang",
      descriptor:
        "Berkaitan dengan wacana, tetapi paling banyak satu unsur terpenuhi; misalnya hanya menyebut nama kelompok tanpa contoh yang tepat.",
    },
    {
      score: 0,
      category: "Tidak ada respons",
      descriptor: "Tidak menjawab, atau tidak melakukan pemilahan sama sekali.",
    },
  ],
  evaluation: [
    {
      score: 4,
      category: "Sangat baik",
      descriptor:
        "Keempat unsur terpenuhi. Penilaian tegas, alasan sebanyak yang diminta dan saling berbeda, serta langkah pemeriksaan yang menuju sumber primer.",
    },
    {
      score: 3,
      category: "Baik",
      descriptor:
        "Tiga unsur terpenuhi. Pola yang lazim: alasan lengkap tetapi langkah pemeriksaan tidak dikemukakan.",
    },
    {
      score: 2,
      category: "Cukup",
      descriptor: "Dua unsur terpenuhi. Biasanya alasan yang berbeda hanya dua.",
    },
    {
      score: 1,
      category: "Kurang",
      descriptor:
        "Berkaitan dengan wacana, tetapi paling banyak satu unsur terpenuhi; misalnya menerima klaim karena banyak dibagikan.",
    },
    {
      score: 0,
      category: "Tidak ada respons",
      descriptor: "Tidak menjawab, atau jawaban tidak relevan dengan yang ditanyakan.",
    },
  ],
  inference: [
    {
      score: 4,
      category: "Sangat baik",
      descriptor:
        "Keempat unsur terpenuhi. Simpulan tidak melampaui bukti, bersyarat, rantai penalarannya tampak, dan kebutuhan bukti tambahan disebut.",
    },
    {
      score: 3,
      category: "Baik",
      descriptor:
        "Tiga unsur terpenuhi. Pola yang lazim: syarat yang dapat mengubah simpulan tidak dinyatakan.",
    },
    { score: 2, category: "Cukup", descriptor: "Dua unsur terpenuhi." },
    {
      score: 1,
      category: "Kurang",
      descriptor:
        "Berkaitan dengan wacana, tetapi paling banyak satu unsur terpenuhi; termasuk simpulan pasti yang melampaui bukti.",
    },
    {
      score: 0,
      category: "Tidak ada respons",
      descriptor: "Tidak menjawab, atau tidak menyimpulkan apa pun.",
    },
  ],
  explanation: [
    {
      score: 4,
      category: "Sangat baik",
      descriptor:
        "Keempat unsur terpenuhi. Pendirian jelas, alasan memadai, dasar nilai atau ketentuan dikaitkan dengan pendirian, tersusun runtut.",
    },
    {
      score: 3,
      category: "Baik",
      descriptor:
        "Tiga unsur terpenuhi. Pola yang lazim: sila atau ketentuan disebut tetapi tidak dikaitkan dengan pendirian.",
    },
    {
      score: 2,
      category: "Cukup",
      descriptor:
        "Dua unsur terpenuhi. Biasanya pendirian dan alasan ada, dasar dan susunan belum.",
    },
    {
      score: 1,
      category: "Kurang",
      descriptor:
        "Berkaitan dengan wacana, tetapi paling banyak satu unsur terpenuhi; misalnya hanya menyebut sila tanpa menyatakan pendirian.",
    },
    {
      score: 0,
      category: "Tidak ada respons",
      descriptor: "Tidak menjawab, atau tidak menyatakan pendirian.",
    },
  ],
  self_regulation: [
    {
      score: 4,
      category: "Sangat baik",
      descriptor:
        "Keempat unsur terpenuhi. Dua kelemahan yang menunjuk bagian tertentu, asumsi disebut, dan perbaikan ditulis isinya.",
    },
    {
      score: 3,
      category: "Baik",
      descriptor: "Tiga unsur terpenuhi. Pola yang lazim: asumsi tidak disebut.",
    },
    {
      score: 2,
      category: "Cukup",
      descriptor:
        "Dua unsur terpenuhi. Biasanya kelemahan dikenali tetapi tidak diperbaiki.",
    },
    {
      score: 1,
      category: "Kurang",
      descriptor:
        "Berkaitan dengan pertanyaan, tetapi paling banyak satu unsur terpenuhi; termasuk menyatakan jawabannya sudah benar tanpa pemeriksaan ulang.",
    },
    {
      score: 0,
      category: "Tidak ada respons",
      descriptor: "Tidak menjawab, atau tidak melakukan pemeriksaan ulang.",
    },
  ],
};

export interface ScoringAnchor {
  score: number;
  answer: string;
  elements: string;
}

/** Lembar jangkar (Bagian M): Perangkat A butir 1–6. */
export const SCORING_ANCHORS: Readonly<Record<number, ScoringAnchor[]>> = {
  1: [
    {
      score: 4,
      answer:
        "Yang diperdebatkan adalah boleh tidaknya penataan kota dilakukan dengan membatasi jam berjualan, padahal pembatasan itu memotong waktu paling ramai bagi pedagang. Pemerintah kota ingin pusat kota tertib, bersih, dan lalu lintasnya lancar, lalu menawarkan lokasi binaan sebagai jalan keluar. Paguyuban ingin anggotanya tetap bisa berjualan pagi dan siang karena dari situ penghasilan mereka, dan lokasi yang jauh tidak menjawab kebutuhan itu.",
      elements: "U1, U2, U3, U4",
    },
    {
      score: 3,
      answer:
        "Persoalannya, pemerintah kota mau menata pusat kota, tetapi caranya membatasi jam jualan sehingga pedagang dirugikan. Pemerintah ingin kota tertib, bersih, dan tidak macet, dan sudah menyiapkan lokasi binaan. Pedagang menolak rencana itu.",
      elements: "U1, U2, U4. U3 tidak terpenuhi: pedagang hanya disebut menolak.",
    },
    {
      score: 2,
      answer:
        "Rancangan peraturan daerah membatasi jam berjualan pedagang kaki lima menjadi pukul 17.00 sampai 22.00 untuk menata ketertiban, kebersihan, dan kelancaran lalu lintas. Pedagang menolak karena sebagian besar menggantungkan penghasilan pada jam pagi dan siang.",
      elements:
        "U2, U3. U1 tidak terpenuhi karena pokok persoalan tidak dirumuskan; U4 tidak terpenuhi karena dua kalimat disalin hampir utuh.",
    },
    {
      score: 1,
      answer:
        "Pemerintah ingin kota lebih baik dan bersih. Pedagang kaki lima memang sering membuat kota kotor dan macet, jadi sebaiknya ditertibkan.",
      elements:
        "Berkaitan dengan wacana, tetapi tidak satu unsur pun terpenuhi. Jawaban berisi pendapat pribadi, bukan penafsiran.",
    },
  ],
  2: [
    {
      score: 4,
      answer:
        "Fakta: rancangan membatasi jam berjualan pukul 17.00–22.00; lokasi binaan berjarak sekitar tiga kilometer. Opini: anggota dewan menilai penolakan pedagang sebagai sikap tidak tertib; penataan adalah kewajiban pemerintah. Asumsi: pembatasan jam akan membuat kota tertib; pedagang tetap mendapat pembeli di lokasi binaan. Fakta saya golongkan karena bisa dicek pada naskah rancangan atau peta; opini karena merupakan penilaian seseorang; asumsi karena tidak tertulis tetapi harus dianggap benar supaya alasan pemerintah masuk akal.",
      elements: "U1, U2, U3, U4",
    },
    {
      score: 3,
      answer:
        "Fakta: jam berjualan dibatasi pukul 17.00–22.00; lokasi binaan berjarak tiga kilometer. Opini: penolakan pedagang menunjukkan sikap tidak tertib; penataan adalah kewajiban pemerintah. Asumsi: pembatasan jam akan membuat kota tertib; pedagang menggantungkan penghasilan pada jam pagi. Fakta bisa dibuktikan, opini adalah pendapat, asumsi adalah dugaan.",
      elements:
        "U1, U2, U4. U3 tidak terpenuhi: contoh asumsi kedua sebenarnya pernyataan paguyuban, bukan anggapan tersirat.",
    },
    {
      score: 2,
      answer:
        "Fakta: ada rancangan peraturan daerah dan pedagang menolak. Opini: anggota dewan bilang pedagang tidak tertib, dan penataan itu kewajiban pemerintah.",
      elements:
        "U1, U2. Asumsi tidak dikenali dan dasar penggolongan tidak dijelaskan.",
    },
    {
      score: 1,
      answer:
        "Fakta: pedagang menolak. Opini: pemerintah kota. Asumsi: lokasi binaan.",
      elements:
        "Berkaitan dengan wacana, tetapi tidak satu kelompok pun memuat dua contoh yang tepat.",
    },
  ],
  3: [
    {
      score: 4,
      answer:
        "Klaim itu belum dapat dipercaya. Pertama, unggahan tidak menyebut sumber maupun lembaga yang mengeluarkan aturan, padahal aturan bantuan sosial pasti diterbitkan lembaga tertentu. Kedua, angka 2,5 juta keluarga tidak disertai dasar perhitungan apa pun. Ketiga, banyaknya unggahan dibagikan tidak membuktikan isinya benar, dan warga yang bertanya ke kelurahan justru tidak mendapat pemberitahuan. Untuk memastikan, saya akan memeriksa kanal resmi kementerian atau dinas yang membidangi sosial dan meminta dokumen ketentuannya.",
      elements: "U1, U2, U3, U4",
    },
    {
      score: 3,
      answer:
        "Klaim itu meragukan. Tidak ada sumbernya, angka 2,5 juta tidak jelas asalnya, dan kelurahan juga tidak tahu apa-apa soal aturan itu.",
      elements:
        "U1, U2, U3. U4 tidak terpenuhi: langkah pemeriksaan tidak dikemukakan.",
    },
    {
      score: 2,
      answer:
        "Menurut saya klaim ini hoaks karena tidak ada sumbernya, dan warga yang bertanya ke kelurahan juga tidak diberi tahu. Lebih baik dicek dulu ke kelurahan.",
      elements:
        "U1, U2. Hanya dua alasan; kelurahan bukan lembaga penerbit ketentuan, sehingga U4 tidak terpenuhi.",
    },
    {
      score: 1,
      answer:
        "Saya rasa benar, karena banyak yang membagikan dan ada tangkapan layar beritanya.",
      elements: "Berkaitan dengan wacana, tetapi tidak satu unsur pun terpenuhi.",
    },
  ],
  4: [
    {
      score: 4,
      answer:
        "Dari keterangan yang ada, belum dapat disimpulkan bahwa ketentuan itu benar-benar ada. Satu-satunya dasar klaim adalah unggahan tanpa sumber, sementara kelurahan tidak menerima pemberitahuan apa pun. Simpulan ini bisa berubah kalau ternyata ada pengumuman resmi yang belum sampai ke kelurahan. Saya masih memerlukan dokumen ketentuan dari lembaga yang berwenang dan data resmi penerima yang dicoret.",
      elements: "U1, U2, U3, U4",
    },
    {
      score: 3,
      answer:
        "Ketentuan itu belum bisa dipastikan benar, karena tidak ada sumbernya dan kelurahan tidak tahu. Bukti tambahan yang diperlukan adalah surat resmi dari lembaga yang mengurus bantuan sosial.",
      elements:
        "U1, U3, U4. U2 tidak terpenuhi: tidak ada syarat yang dapat mengubah simpulan.",
    },
    {
      score: 2,
      answer: "Belum bisa dipastikan. Perlu dicari dokumen resminya dulu.",
      elements: "U1, U4. Rantai penalaran dan syarat tidak tampak.",
    },
    {
      score: 1,
      answer:
        "Ketentuan itu pasti hoaks karena tidak ada sumber dan kelurahan tidak tahu.",
      elements:
        "U3 terpenuhi, tetapi simpulan pasti melampaui bukti sehingga U1 tidak terpenuhi. Hanya satu unsur.",
    },
  ],
  5: [
    {
      score: 4,
      answer:
        "Saya memilih pengerasan jalan usaha tani, dan keputusannya sebaiknya diambil lewat musyawarah lebih dulu. Jalan usaha tani langsung menyangkut penghasilan petani, sedangkan manfaat gedung serbaguna lebih terasa dalam jangka panjang dan dapat dianggarkan tahun berikutnya. Musyawarah sejalan dengan sila keempat karena dana desa milik bersama, sehingga keputusannya perlu dipahami dan diterima sebanyak mungkin warga, bukan sekadar menang suara. Bila mufakat tidak tercapai, pemungutan suara dipakai agar keputusan tidak tertunda. Jadi jalan usaha tani didahulukan, diputuskan melalui musyawarah.",
      elements: "U1, U2, U3, U4",
    },
    {
      score: 3,
      answer:
        "Saya memilih jalan usaha tani dengan cara musyawarah. Jalan itu membantu penghasilan petani, dan dana desa tidak cukup untuk dua usulan, jadi harus ada yang didahulukan. Ini sesuai sila keempat Pancasila. Kesimpulannya jalan usaha tani.",
      elements:
        "U1, U2, U4. U3 tidak terpenuhi: sila keempat disebut tetapi tidak dikaitkan dengan pendirian.",
    },
    {
      score: 2,
      answer:
        "Saya memilih gedung serbaguna karena desa belum punya tempat pertemuan yang memadai, dan gedung itu bisa juga dipakai untuk kegiatan petani. Keputusannya sebaiknya dengan pemungutan suara.",
      elements:
        "U1, U2. Tidak ada dasar nilai atau ketentuan dan tidak ada simpulan.",
    },
    {
      score: 1,
      answer: "Musyawarah mufakat sesuai sila keempat Pancasila.",
      elements:
        "Tidak menyatakan usulan yang dipilih, dan sila hanya disebut. Tidak satu unsur pun terpenuhi.",
    },
  ],
  6: [
    {
      score: 4,
      answer:
        "Setelah saya baca lagi, ada dua kelemahan. Pertama, saya menganggap sebagian besar warga adalah petani, padahal wacana tidak menyebut jumlahnya. Kedua, saya condong ke kelompok pertama karena keluarga saya petani, sehingga kepentingan kelompok kedua kurang saya timbang. Asumsi yang saya pakai: jalan usaha tani pasti menaikkan penghasilan. Perbaikannya, pilihan saya tetap jalan usaha tani, tetapi dengan syarat data jumlah petani dan perkiraan manfaatnya dipaparkan dulu dalam musyawarah, dan usulan gedung dijadwalkan pada anggaran berikutnya.",
      elements: "U1, U2, U3, U4",
    },
    {
      score: 3,
      answer:
        "Kelemahan pertama, saya tidak menjelaskan mengapa gedung serbaguna kurang mendesak. Kelemahan kedua, saya tidak menyebut berapa petani yang terbantu. Perbaikannya, saya tambahkan bahwa gedung masih bisa menunggu anggaran tahun depan, sedangkan jalan usaha tani dipakai petani setiap hari.",
      elements: "U1, U2, U4. U3 tidak terpenuhi: asumsi tidak disebut.",
    },
    {
      score: 2,
      answer:
        "Kelemahan pertama, saya tidak menjelaskan mengapa gedung serbaguna kurang penting. Kelemahan kedua, saya tidak menyebut berapa petani yang terbantu. Selebihnya saya rasa sudah benar.",
      elements: "U1, U2. Asumsi tidak disebut dan perbaikan tidak ditulis.",
    },
    {
      score: 1,
      answer: "Jawaban saya sudah benar karena sesuai Pancasila.",
      elements: "Menyatakan sudah benar tanpa pemeriksaan ulang.",
    },
  ],
};

export const DEPENDENT_ITEM_RULE =
  "Apabila butir 5 atau butir 11 kosong atau berskor 0, butir pasangannya (6 atau 12) diberi skor 0 dan ditandai kode K. Apabila dijawab, butir pasangannya disekor menurut pedomannya sendiri, terlepas dari mutu jawaban butir yang diperiksanya.";
