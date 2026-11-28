/** @format */

/**
 * Instrumen 3 — Validasi Ahli. Lembar A–E dan kriteria penerimaannya
 * disalin dari naskah peneliti. Skala 1–4; Aiken V memakai l₀ = 1, c = 4.
 */

export type ValidationSheetKey = "A" | "B" | "C" | "D" | "E";

export const VALIDATION_SHEET_KEYS: readonly ValidationSheetKey[] = [
  "A",
  "B",
  "C",
  "D",
  "E",
];

export interface ValidationItem {
  code: string;
  text: string;
}

export interface ValidationAspect {
  title: string;
  items: ValidationItem[];
}

export interface ValidationSheet {
  key: ValidationSheetKey;
  title: string;
  validator: string;
  aspects: ValidationAspect[];
}

export const VALIDATION_SCALE: readonly { value: number; label: string }[] = [
  { value: 1, label: "Tidak sesuai" },
  { value: 2, label: "Kurang sesuai" },
  { value: 3, label: "Sesuai" },
  { value: 4, label: "Sangat sesuai" },
];

export type ValidationConclusion = "a" | "b" | "c" | "d";

export const VALIDATION_CONCLUSIONS: readonly {
  value: ValidationConclusion;
  label: string;
}[] = [
  { value: "a", label: "Dapat digunakan tanpa revisi" },
  { value: "b", label: "Dapat digunakan dengan revisi kecil" },
  { value: "c", label: "Dapat digunakan dengan revisi besar" },
  { value: "d", label: "Belum dapat digunakan" },
];

export const VALIDATION_INTRO =
  "Bapak/Ibu dimohon berkenan menilai kelayakan produk penelitian pengembangan ini. Penilaian dilaksanakan oleh enam validator, yakni dua ahli pengembangan model pembelajaran, dua ahli materi Pendidikan Kewarganegaraan, satu ahli teknologi pembelajaran dan kecerdasan artifisial, serta satu praktisi dosen pengampu. Objek yang divalidasi mencakup buku model, perangkat pembelajaran, dan seluruh instrumen penelitian.";

export const VALIDATION_INSTRUCTIONS: readonly string[] = [
  "Pilih skor yang sesuai dengan penilaian Bapak/Ibu untuk setiap butir: 1 = tidak sesuai, 2 = kurang sesuai, 3 = sesuai, 4 = sangat sesuai.",
  "Tuliskan saran perbaikan pada kolom yang disediakan.",
  "Pilih salah satu simpulan pada bagian akhir setiap lembar.",
  "Isian tersimpan sebagai draf sampai Bapak/Ibu menekan Kirim lembar. Lembar yang sudah dikirim tidak dapat diubah.",
];

export const VALIDATION_CRITERIA: readonly {
  aspect: string;
  technique: string;
  criterion: string;
}[] = [
  {
    aspect: "Validitas isi (kesepakatan antarvalidator)",
    technique: "Koefisien Gregory",
    criterion: "VI > 0,75",
  },
  {
    aspect: "Validitas isi butir",
    technique: "Koefisien Aiken (V)",
    criterion: "V ≥ 0,80",
  },
  {
    aspect: "Kevalidan produk secara keseluruhan",
    technique: "Rerata skor seluruh validator",
    criterion: "Sekurang-kurangnya berkategori valid (M ≥ 2,6)",
  },
];

export const VALIDATION_SHEETS: Readonly<
  Record<ValidationSheetKey, ValidationSheet>
> = {
  A: {
    key: "A",
    title: "Lembar A — Validasi Buku Model",
    validator: "Ahli pengembangan model pembelajaran (2 orang)",
    aspects: [
      {
        title: "Landasan dan Rasional",
        items: [
          {
            code: "A1",
            text: "Ketepatan landasan teoretis model, yakni teori kondisioning operan, konstruktivisme sosial, dan konektivisme",
          },
          { code: "A2", text: "Kejelasan rasional pengembangan model" },
          { code: "A3", text: "Kejelasan dan keterukuran tujuan model" },
          {
            code: "A4",
            text: "Ketaatasasan model terhadap prinsip pembelajaran terprogram",
          },
        ],
      },
      {
        title: "Sintaks Model",
        items: [
          { code: "A5", text: "Kejelasan rumusan setiap fase sintaks" },
          { code: "A6", text: "Keruntutan urutan delapan fase sintaks" },
          {
            code: "A7",
            text: "Kesesuaian setiap fase dengan kecakapan berpikir kritis yang dilatih",
          },
          {
            code: "A8",
            text: "Ketepatan penempatan fase uji argumen dan verifikasi keluaran sistem",
          },
          {
            code: "A9",
            text: "Kelayakan aturan adaptasi jalur belajar beserta ambang penguasaannya",
          },
        ],
      },
      {
        title: "Komponen Model Lainnya",
        items: [
          { code: "A10", text: "Kejelasan rumusan sistem sosial" },
          { code: "A11", text: "Kejelasan rumusan prinsip reaksi" },
          { code: "A12", text: "Kelengkapan sistem pendukung" },
          { code: "A13", text: "Ketepatan rumusan dampak instruksional" },
          { code: "A14", text: "Ketepatan rumusan dampak pengiring" },
        ],
      },
      {
        title: "Keterkaitan dan Penyajian",
        items: [
          { code: "A15", text: "Keterkaitan antarkomponen model" },
          {
            code: "A16",
            text: "Konsistensi antara sintaks dan aturan adaptasi jalur belajar",
          },
          {
            code: "A17",
            text: "Kejelasan bahasa dan keterbacaan buku model",
          },
          { code: "A18", text: "Kelengkapan sistematika buku model" },
        ],
      },
    ],
  },
  B: {
    key: "B",
    title: "Lembar B — Validasi Materi Pendidikan Kewarganegaraan",
    validator: "Ahli materi Pendidikan Kewarganegaraan (2 orang)",
    aspects: [
      {
        title: "Substansi",
        items: [
          {
            code: "B1",
            text: "Ketepatan substansi kewarganegaraan pada bahan ajar",
          },
          {
            code: "B2",
            text: "Kedalaman kajian isu kebangsaan yang disajikan",
          },
          {
            code: "B3",
            text: "Akurasi konsep dan istilah kewarganegaraan",
          },
          {
            code: "B4",
            text: "Ketepatan rujukan hukum atau kebijakan yang dipergunakan",
          },
          {
            code: "B5",
            text: "Keterpaduan nilai Pancasila dalam penyajian materi",
          },
        ],
      },
      {
        title: "Kesesuaian",
        items: [
          {
            code: "B6",
            text: "Kesesuaian materi dengan capaian pembelajaran mata kuliah",
          },
          {
            code: "B7",
            text: "Relevansi isu yang dipergunakan dengan realitas sosial dan kebangsaan Indonesia",
          },
          {
            code: "B8",
            text: "Kesesuaian tingkat kesulitan materi dengan karakteristik mahasiswa",
          },
          {
            code: "B9",
            text: "Kesesuaian tugas analitis dengan kecakapan yang hendak dilatih",
          },
          {
            code: "B10",
            text: "Kejenjangan frame materi dari yang sederhana menuju yang kompleks",
          },
        ],
      },
      {
        title: "Penyajian",
        items: [
          {
            code: "B11",
            text: "Keseimbangan sudut pandang dalam penyajian isu yang masih diperdebatkan",
          },
          {
            code: "B12",
            text: "Kebebasan materi dari muatan yang memihak golongan tertentu",
          },
          { code: "B13", text: "Ketepatan konteks kasus pada butir tes" },
          { code: "B14", text: "Kesesuaian bahasa dengan ragam ilmiah" },
        ],
      },
    ],
  },
  C: {
    key: "C",
    title: "Lembar C — Validasi Teknologi Pembelajaran dan Kecerdasan Artifisial",
    validator:
      "Ahli teknologi pembelajaran / kecerdasan artifisial dalam pendidikan (1 orang)",
    aspects: [
      {
        title: "Integrasi dan Mekanisme",
        items: [
          {
            code: "C1",
            text: "Kelayakan teknis integrasi kecerdasan artifisial pada sintaks model",
          },
          { code: "C2", text: "Ketepatan mekanisme pembelajaran adaptif" },
          {
            code: "C3",
            text: "Kesesuaian mesin aturan dengan aturan adaptasi yang ditetapkan",
          },
          {
            code: "C4",
            text: "Ketepatan rancangan umpan balik elaboratif atas struktur penalaran",
          },
        ],
      },
      {
        title: "Batas Kewenangan dan Keterlacakan",
        items: [
          {
            code: "C5",
            text: "Kejelasan batas kewenangan sistem terhadap penilaian mutu argumen",
          },
          {
            code: "C6",
            text: "Ketersediaan mekanisme verifikasi keluaran sistem oleh mahasiswa",
          },
          {
            code: "C7",
            text: "Keterlacakan keluaran sistem melalui catatan belajar",
          },
          {
            code: "C8",
            text: "Kesesuaian rancangan dengan prinsip kecerdasan artifisial yang dapat dijelaskan",
          },
        ],
      },
      {
        title: "Kebergunaan dan Kesiapan",
        items: [
          {
            code: "C9",
            text: "Kemudahan penggunaan perangkat bagi mahasiswa",
          },
          { code: "C10", text: "Kemudahan penggunaan perangkat bagi dosen" },
          {
            code: "C11",
            text: "Kesesuaian perangkat dengan ketersediaan perangkat keras mahasiswa",
          },
        ],
      },
      {
        title: "Keamanan dan Etika",
        items: [
          {
            code: "C12",
            text: "Keamanan dan pelindungan data pembelajaran",
          },
          {
            code: "C13",
            text: "Transparansi penggunaan kecerdasan artifisial kepada pengguna",
          },
          {
            code: "C14",
            text: "Kecukupan protokol etika pemanfaatan teknologi",
          },
        ],
      },
    ],
  },
  D: {
    key: "D",
    title: "Lembar D — Validasi Keterterapan Model",
    validator:
      "Praktisi, yaitu dosen pengampu Pendidikan Kewarganegaraan (1 orang)",
    aspects: [
      {
        title: "Kejelasan Panduan",
        items: [
          {
            code: "D1",
            text: "Kejelasan petunjuk pelaksanaan bagi dosen",
          },
          {
            code: "D2",
            text: "Kejelasan panduan penggunaan bagi mahasiswa",
          },
          {
            code: "D3",
            text: "Kesiapan perangkat pembelajaran yang disediakan",
          },
        ],
      },
      {
        title: "Keterlaksanaan",
        items: [
          {
            code: "D4",
            text: "Keterterapan model pada perkuliahan yang sesungguhnya",
          },
          {
            code: "D5",
            text: "Keterlaksanaan setiap fase sintaks dalam satu pertemuan",
          },
          {
            code: "D6",
            text: "Kecukupan alokasi waktu bagi pelaksanaan delapan fase",
          },
          {
            code: "D7",
            text: "Kesesuaian model dengan jumlah mahasiswa per kelas",
          },
          {
            code: "D8",
            text: "Kesesuaian beban tugas dengan waktu belajar mahasiswa",
          },
        ],
      },
      {
        title: "Kesiapan dan Kendala",
        items: [
          {
            code: "D9",
            text: "Kemudahan pelaksanaan oleh dosen yang tidak berlatar belakang teknologi",
          },
          {
            code: "D10",
            text: "Ketersediaan dukungan sarana di tempat pelaksanaan",
          },
          {
            code: "D11",
            text: "Kecilnya potensi kendala teknis dalam penerapan",
          },
          {
            code: "D12",
            text: "Kemanfaatan model bagi peningkatan mutu perkuliahan",
          },
        ],
      },
    ],
  },
  E: {
    key: "E",
    title: "Lembar E — Validasi Instrumen Tes",
    validator:
      "Seluruh validator, khususnya ahli materi dan ahli pengembangan model",
    aspects: [
      {
        title: "Kesesuaian Butir",
        items: [
          {
            code: "E1",
            text: "Kesesuaian butir dengan indikator kecakapan yang diukur",
          },
          { code: "E2", text: "Kesesuaian butir dengan kisi-kisi tes" },
          {
            code: "E3",
            text: "Kecukupan jumlah butir bagi setiap kecakapan",
          },
        ],
      },
      {
        title: "Rumusan dan Stimulus",
        items: [
          {
            code: "E4",
            text: "Kejelasan rumusan pertanyaan pada setiap butir",
          },
          {
            code: "E5",
            text: "Kejelasan dan kecukupan wacana sebagai stimulus",
          },
          {
            code: "E6",
            text: "Kesesuaian konteks kasus dengan ranah kewarganegaraan",
          },
          {
            code: "E7",
            text: "Ketepatan penggunaan kaidah bahasa Indonesia",
          },
          {
            code: "E8",
            text: "Kebebasan butir dari petunjuk jawaban yang tidak disengaja",
          },
        ],
      },
      {
        title: "Kesetaraan dan Rubrik",
        items: [
          {
            code: "E9",
            text: "Kesetaraan Perangkat A dan Perangkat B pada kisi-kisi dan bobot skor",
          },
          {
            code: "E10",
            text: "Ketepatan deskriptor rubrik bagi setiap kecakapan",
          },
          {
            code: "E11",
            text: "Keterbedaan yang jelas antartingkat skor pada rubrik",
          },
          {
            code: "E12",
            text: "Kesesuaian alokasi waktu pengerjaan dengan jumlah dan bobot butir",
          },
        ],
      },
    ],
  },
};

export function validationItemCodes(sheet: ValidationSheetKey): string[] {
  return VALIDATION_SHEETS[sheet].aspects.flatMap((aspect) =>
    aspect.items.map((item) => item.code),
  );
}

export const VALIDATOR_FIELDS: readonly { value: string; label: string }[] = [
  { value: "model", label: "Pengembangan model" },
  { value: "material", label: "Materi PKn" },
  { value: "technology", label: "Teknologi dan AI" },
  { value: "practitioner", label: "Praktisi" },
];
