/** @format */

// Instrumen 3 — Validasi Ahli. Isi butir disalin dari naskah instrumen
// peneliti; jangan diubah tanpa memperbarui naskah tersebut.

export type SheetKey = "A" | "B" | "C" | "D" | "E";

export interface ValidationItem {
  code: string;
  text: string;
}

export interface ValidationAspect {
  title: string;
  items: ValidationItem[];
}

export interface ValidationSheet {
  key: SheetKey;
  title: string;
  validator: string;
  aspects: ValidationAspect[];
}

function aspect(title: string, prefix: string, start: number, texts: string[]): ValidationAspect {
  return {
    title,
    items: texts.map((text, index) => ({ code: `${prefix}${start + index}`, text })),
  };
}

export const VALIDATION_SHEETS: ValidationSheet[] = [
  {
    key: "A",
    title: "Validasi Buku Model",
    validator: "Ahli pengembangan model pembelajaran (2 orang)",
    aspects: [
      aspect("Landasan dan Rasional", "A", 1, [
        "Ketepatan landasan teoretis model, yakni teori kondisioning operan, konstruktivisme sosial, dan konektivisme",
        "Kejelasan rasional pengembangan model",
        "Kejelasan dan keterukuran tujuan model",
        "Ketaatasasan model terhadap prinsip pembelajaran terprogram",
      ]),
      aspect("Sintaks Model", "A", 5, [
        "Kejelasan rumusan setiap fase sintaks",
        "Keruntutan urutan delapan fase sintaks",
        "Kesesuaian setiap fase dengan kecakapan berpikir kritis yang dilatih",
        "Ketepatan penempatan fase uji argumen dan verifikasi keluaran sistem",
        "Kelayakan aturan adaptasi jalur belajar beserta ambang penguasaannya",
      ]),
      aspect("Komponen Model Lainnya", "A", 10, [
        "Kejelasan rumusan sistem sosial",
        "Kejelasan rumusan prinsip reaksi",
        "Kelengkapan sistem pendukung",
        "Ketepatan rumusan dampak instruksional",
        "Ketepatan rumusan dampak pengiring",
      ]),
      aspect("Keterkaitan dan Penyajian", "A", 15, [
        "Keterkaitan antarkomponen model",
        "Konsistensi antara sintaks dan aturan adaptasi jalur belajar",
        "Kejelasan bahasa dan keterbacaan buku model",
        "Kelengkapan sistematika buku model",
      ]),
    ],
  },
  {
    key: "B",
    title: "Validasi Materi Pendidikan Kewarganegaraan",
    validator: "Ahli materi Pendidikan Kewarganegaraan (2 orang)",
    aspects: [
      aspect("Substansi", "B", 1, [
        "Ketepatan substansi kewarganegaraan pada bahan ajar",
        "Kedalaman kajian isu kebangsaan yang disajikan",
        "Akurasi konsep dan istilah kewarganegaraan",
        "Ketepatan rujukan hukum atau kebijakan yang dipergunakan",
        "Keterpaduan nilai Pancasila dalam penyajian materi",
      ]),
      aspect("Kesesuaian", "B", 6, [
        "Kesesuaian materi dengan capaian pembelajaran mata kuliah",
        "Relevansi isu yang dipergunakan dengan realitas sosial dan kebangsaan Indonesia",
        "Kesesuaian tingkat kesulitan materi dengan karakteristik mahasiswa",
        "Kesesuaian tugas analitis dengan kecakapan yang hendak dilatih",
        "Kejenjangan frame materi dari yang sederhana menuju yang kompleks",
      ]),
      aspect("Penyajian", "B", 11, [
        "Keseimbangan sudut pandang dalam penyajian isu yang masih diperdebatkan",
        "Kebebasan materi dari muatan yang memihak golongan tertentu",
        "Ketepatan konteks kasus pada butir tes",
        "Kesesuaian bahasa dengan ragam ilmiah",
      ]),
    ],
  },
  {
    key: "C",
    title: "Validasi Teknologi Pembelajaran dan Kecerdasan Artifisial",
    validator: "Ahli teknologi pembelajaran / kecerdasan artifisial dalam pendidikan (1 orang)",
    aspects: [
      aspect("Integrasi dan Mekanisme", "C", 1, [
        "Kelayakan teknis integrasi kecerdasan artifisial pada sintaks model",
        "Ketepatan mekanisme pembelajaran adaptif",
        "Kesesuaian mesin aturan dengan aturan adaptasi yang ditetapkan",
        "Ketepatan rancangan umpan balik elaboratif atas struktur penalaran",
      ]),
      aspect("Batas Kewenangan dan Keterlacakan", "C", 5, [
        "Kejelasan batas kewenangan sistem terhadap penilaian mutu argumen",
        "Ketersediaan mekanisme verifikasi keluaran sistem oleh mahasiswa",
        "Keterlacakan keluaran sistem melalui catatan belajar",
        "Kesesuaian rancangan dengan prinsip kecerdasan artifisial yang dapat dijelaskan",
      ]),
      aspect("Kebergunaan dan Kesiapan", "C", 9, [
        "Kemudahan penggunaan perangkat bagi mahasiswa",
        "Kemudahan penggunaan perangkat bagi dosen",
        "Kesesuaian perangkat dengan ketersediaan perangkat keras mahasiswa",
      ]),
      aspect("Keamanan dan Etika", "C", 12, [
        "Keamanan dan pelindungan data pembelajaran",
        "Transparansi penggunaan kecerdasan artifisial kepada pengguna",
        "Kecukupan protokol etika pemanfaatan teknologi",
      ]),
    ],
  },
  {
    key: "D",
    title: "Validasi Keterterapan Model",
    validator: "Praktisi, yaitu dosen pengampu Pendidikan Kewarganegaraan (1 orang)",
    aspects: [
      aspect("Kejelasan Panduan", "D", 1, [
        "Kejelasan petunjuk pelaksanaan bagi dosen",
        "Kejelasan panduan penggunaan bagi mahasiswa",
        "Kesiapan perangkat pembelajaran yang disediakan",
      ]),
      aspect("Keterlaksanaan", "D", 4, [
        "Keterterapan model pada perkuliahan yang sesungguhnya",
        "Keterlaksanaan setiap fase sintaks dalam satu pertemuan",
        "Kecukupan alokasi waktu bagi pelaksanaan delapan fase",
        "Kesesuaian model dengan jumlah mahasiswa per kelas",
        "Kesesuaian beban tugas dengan waktu belajar mahasiswa",
      ]),
      aspect("Kesiapan dan Kendala", "D", 9, [
        "Kemudahan pelaksanaan oleh dosen yang tidak berlatar belakang teknologi",
        "Ketersediaan dukungan sarana di tempat pelaksanaan",
        "Kecilnya potensi kendala teknis dalam penerapan",
        "Kemanfaatan model bagi peningkatan mutu perkuliahan",
      ]),
    ],
  },
  {
    key: "E",
    title: "Validasi Instrumen Tes",
    validator: "Seluruh validator, khususnya ahli materi dan ahli pengembangan model",
    aspects: [
      aspect("Kesesuaian Butir", "E", 1, [
        "Kesesuaian butir dengan indikator kecakapan yang diukur",
        "Kesesuaian butir dengan kisi-kisi tes",
        "Kecukupan jumlah butir bagi setiap kecakapan",
      ]),
      aspect("Rumusan dan Stimulus", "E", 4, [
        "Kejelasan rumusan pertanyaan pada setiap butir",
        "Kejelasan dan kecukupan wacana sebagai stimulus",
        "Kesesuaian konteks kasus dengan ranah kewarganegaraan",
        "Ketepatan penggunaan kaidah bahasa Indonesia",
        "Kebebasan butir dari petunjuk jawaban yang tidak disengaja",
      ]),
      aspect("Kesetaraan dan Rubrik", "E", 9, [
        "Kesetaraan Perangkat A dan Perangkat B pada kisi-kisi dan bobot skor",
        "Ketepatan deskriptor rubrik bagi setiap kecakapan",
        "Keterbedaan yang jelas antartingkat skor pada rubrik",
        "Kesesuaian alokasi waktu pengerjaan dengan jumlah dan bobot butir",
      ]),
    ],
  },
];

export const SHEET_KEYS = VALIDATION_SHEETS.map((sheet) => sheet.key);

export function getSheet(key: string): ValidationSheet | undefined {
  return VALIDATION_SHEETS.find((sheet) => sheet.key === key);
}

export function sheetItems(sheet: ValidationSheet): ValidationItem[] {
  return sheet.aspects.flatMap((group) => group.items);
}

export const SCALE_LABEL: Record<number, string> = {
  1: "Tidak sesuai",
  2: "Kurang sesuai",
  3: "Sesuai",
  4: "Sangat sesuai",
};

export const CONCLUSIONS = [
  "no_revision",
  "minor_revision",
  "major_revision",
  "not_usable",
] as const;

export type Conclusion = (typeof CONCLUSIONS)[number];

export const CONCLUSION_LABEL: Record<Conclusion, string> = {
  no_revision: "Dapat digunakan tanpa revisi",
  minor_revision: "Dapat digunakan dengan revisi kecil",
  major_revision: "Dapat digunakan dengan revisi besar",
  not_usable: "Belum dapat digunakan",
};

export type Scores = Record<string, number>;

/** Kriteria penerimaan dari naskah instrumen. */
export const AIKEN_THRESHOLD = 0.8;
export const GREGORY_THRESHOLD = 0.75;

/** V = Σ(r − 1) / [n (c − 1)], c = 4. Null bila belum ada skor. */
export function aikenV(ratings: number[]): number | null {
  if (ratings.length === 0) return null;
  const sum = ratings.reduce((total, rating) => total + (rating - 1), 0);
  return sum / (ratings.length * 3);
}

export interface GregoryResult {
  a: number;
  b: number;
  c: number;
  d: number;
  vi: number | null;
}

/** Relevansi lemah = 1–2, kuat = 3–4. VI = D / (A + B + C + D). */
export function gregory(first: Scores, second: Scores, codes: string[]): GregoryResult {
  const result = { a: 0, b: 0, c: 0, d: 0 };
  for (const code of codes) {
    const r1 = first[code];
    const r2 = second[code];
    if (r1 === undefined || r2 === undefined) continue;
    const strong1 = r1 >= 3;
    const strong2 = r2 >= 3;
    if (!strong1 && !strong2) result.a += 1;
    else if (!strong1 && strong2) result.b += 1;
    else if (strong1 && !strong2) result.c += 1;
    else result.d += 1;
  }
  const total = result.a + result.b + result.c + result.d;
  return { ...result, vi: total === 0 ? null : result.d / total };
}

export function meanScore(scores: Scores): number | null {
  const values = Object.values(scores);
  if (values.length === 0) return null;
  return values.reduce((total, value) => total + value, 0) / values.length;
}

export function validityCategory(mean: number): string {
  if (mean >= 3.6) return "Sangat valid";
  if (mean >= 2.6) return "Valid";
  if (mean >= 1.6) return "Cukup valid";
  return "Tidak valid";
}

export function formatNumber(value: number | null, digits = 2): string {
  return value === null ? "—" : value.toFixed(digits).replace(".", ",");
}
