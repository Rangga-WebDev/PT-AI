/** @format */

/** Original synthetic content, never a validator's real document or research data. */
export const E2E_MATERIAL = `E2E SYNTHETIC ONLY - bukan data penelitian nyata.

Demokrasi adalah tata kelola yang menempatkan partisipasi warga sebagai dasar pengambilan keputusan publik. Demokrasi memerlukan kesempatan yang setara bagi setiap warga untuk menyampaikan pendapat dengan alasan yang dapat diperiksa.
Konstitusi merupakan aturan dasar yang membatasi kekuasaan dan melindungi hak warga negara. Konstitusi memberi kerangka bagi lembaga publik untuk menjelaskan dasar hukum setiap keputusan kepada masyarakat.
Partisipasi adalah keterlibatan warga dalam pembahasan, pelaksanaan, dan evaluasi kebijakan publik. Partisipasi bermakna memerlukan akses informasi dan kesempatan memberikan tanggapan sebelum keputusan ditetapkan.
Transparansi adalah keterbukaan informasi mengenai proses dan alasan pengambilan keputusan publik. Transparansi memungkinkan warga membandingkan janji program dengan bukti pelaksanaan yang tersedia.
Akuntabilitas merupakan kewajiban pejabat untuk menjelaskan keputusan dan menerima pemeriksaan atas penggunaan sumber daya. Akuntabilitas membutuhkan catatan yang dapat ditelusuri serta mekanisme koreksi ketika ditemukan kesalahan.
Musyawarah adalah proses membahas kepentingan bersama melalui pertukaran alasan dan pertimbangan bukti. Musyawarah bukan sekadar menghitung jumlah pendukung, melainkan mempertimbangkan dampak kebijakan bagi kelompok yang berbeda.
Bukti merupakan informasi yang dapat diperiksa untuk mendukung atau menolak sebuah klaim. Bukti harus dibedakan dari pendapat pribadi karena kekuatan kesimpulan bergantung pada mutu sumber dan cara pengumpulan informasi.
Keadilan adalah perlakuan yang memperhatikan kesetaraan hak serta kebutuhan warga yang berbeda. Keadilan kebijakan perlu dinilai dari pembagian manfaat dan beban, bukan hanya dari pernyataan tujuan program.
Dalam contoh E2E ini, warga membahas jadwal layanan perpustakaan. Kelompok pertama meminta jam layanan sore karena kegiatan belajar berlangsung pada pagi hari. Kelompok kedua meminta akses akhir pekan karena memiliki tanggung jawab keluarga.
Transparansi jadwal dan data kunjungan membantu musyawarah mengevaluasi kedua usulan. Akuntabilitas pengelola memerlukan laporan penggunaan layanan setelah perubahan diterapkan. Partisipasi warga memungkinkan pengelola menemukan keterbatasan bukti dan memperbaiki keputusan.
Kesimpulan harus menyebutkan alasan, bukti pendukung, kemungkinan penjelasan lain, dan keterbatasan data. Jika catatan kunjungan belum mewakili semua kelompok, keputusan perlu diuji melalui masa percobaan sebelum diberlakukan secara tetap.`;

export const E2E_ESSAY = "Dalam contoh E2E, partisipasi warga dan transparansi informasi diperlukan agar keputusan dapat diperiksa. Bukti berupa catatan kunjungan perlu dibandingkan dengan kebutuhan kelompok yang berbeda. Akuntabilitas berarti pengelola menjelaskan alasan serta hasil kebijakan, sedangkan konstitusi membatasi kekuasaan dan melindungi hak. Musyawarah mempertimbangkan keadilan, bukan sekadar jumlah pendukung. Namun data kunjungan belum tentu mewakili warga yang tidak dapat hadir. Karena itu saya menyimpulkan bahwa masa percobaan, evaluasi bukti, dan kesempatan memberikan tanggapan merupakan langkah yang lebih dapat dipertanggungjawabkan.";

/** A real one-page PDF with calculated stream length, xref offsets and trailer.
 * No binary artifact or third-party/copyrighted fixture needs to enter git.
 */
export function tinyValidatorPdf(): Buffer {
  const stream = "BT /F1 14 Tf 40 100 Td (E2E SYNTHETIC - NOT REAL VALIDATION) Tj ET\n";
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 420 180] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(stream)} >>\nstream\n${stream}endstream`,
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  for (const [index, object] of objects.entries()) {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  }
  const xref = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  pdf += offsets.slice(1).map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("");
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(pdf);
}