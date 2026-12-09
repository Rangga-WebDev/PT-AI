/** @format */
import { PROPOSAL_QUESTIONNAIRES, type ProposalQuestion } from "./proposal-questionnaires";
import { practicalityCategory, scoreProposalQuestionnaire } from "./questionnaire-scoring";
import { ratingMaximum } from "./questionnaire-source";
import { assertSubmittedResearchResponse } from "./student-forms-export";
import type { XlsxCell, XlsxSheet } from "./xlsx";
import type { StudentResearchResponse } from "@/server/repositories/student-research-forms";

export type DissertationPrivacy = "identified" | "analysis";

const SHORT_NAME: Record<string, string> = {
  "proposal-student-needs-v1": "Kebutuhan Mhs",
  "proposal-student-response-v1": "Respons Mhs",
  "proposal-lecturer-response-v1": "Respons Dosen",
};

const round = (value: number | null | undefined) => (value === null || value === undefined ? null : Math.round(value * 100) / 100);

function ratingValue(question: ProposalQuestion, value: unknown): number | null {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= ratingMaximum(question) ? value : null;
}

function identityColumns(privacy: DissertationPrivacy): string[] {
  return privacy === "identified" ? ["Kode kiriman", "Nama", "NIM/NIDN"] : ["Kode kiriman"];
}
function identityCells(row: StudentResearchResponse, privacy: DissertationPrivacy): XlsxCell[] {
  const code = `R-${row.id}`;
  return privacy === "identified" ? [code, row.identity_snapshot?.full_name, row.identity_snapshot?.identifier] : [code];
}

/** Tabulasi per responden: satu baris per kiriman, satu kolom per butir. */
function dataSheet(definition: (typeof PROPOSAL_QUESTIONNAIRES)[number], rows: StudentResearchResponse[], privacy: DissertationPrivacy): XlsxSheet {
  const indicators = [...new Set(definition.questions.flatMap((q) => (q.indicator ? [q.indicator] : [])))];
  const header = ["No", ...identityColumns(privacy), "Universitas", "Fakultas", "Program studi", "Tanggal kirim",
    ...definition.questions.map((q) => (q.type === "rating" ? `B${q.sourceItem ?? q.id}` : q.text)),
    ...indicators.map((label) => `% ${label}`),
    "Skor (X)", "Skor maks (Y)", "Persentase (%)", "Kategori", "Lengkap"];
  const body = rows.map((row, index) => {
    const score = scoreProposalQuestionnaire(row);
    return [index + 1, ...identityCells(row, privacy), row.affiliation.university, row.affiliation.faculty, row.affiliation.program, row.submitted_at,
      ...definition.questions.map((q) => (q.type === "rating" ? ratingValue(q, row.answers[q.id]) : String(row.answers[q.id] ?? ""))),
      ...indicators.map((label) => round(score?.dimensions.find((d) => d.label === label)?.percentage)),
      score?.total ?? null, score?.maximum ?? null, round(score?.percentage), score?.category ?? (score ? "Deskriptif" : "Tidak dapat diskor"),
      score ? (score.complete ? "Ya" : "Tidak") : "Tidak"];
  });
  return { name: `Data ${SHORT_NAME[definition.systemKey]}`, header: true, rows: [header, ...body] };
}

/** Rekap per butir, per indikator, dan total dengan rumus P = X/Y × 100%. */
function recapSheet(definition: (typeof PROPOSAL_QUESTIONNAIRES)[number], rows: StudentResearchResponse[]): XlsxSheet {
  const describesNeeds = definition.sourceMetadata.purpose === "student_needs";
  const rated = definition.questions.filter((q) => q.type === "rating");
  const maxScale = Math.max(...rated.map(ratingMaximum));
  const category = (p: number | null) => (p === null ? null : describesNeeds ? "Deskriptif" : practicalityCategory(p));
  const header = ["Butir", "Indikator", "Pernyataan", "N", ...Array.from({ length: maxScale }, (_, i) => `f(${i + 1})`),
    "Jumlah skor (X)", "Skor maks (Y)", "Persentase (%)", "Rata-rata", "Kategori"];
  const summarize = (questions: ProposalQuestion[]) => {
    let x = 0, y = 0, n = 0;
    const freq = Array.from({ length: maxScale }, () => 0);
    for (const row of rows) for (const q of questions) {
      const value = ratingValue(q, row.answers[q.id]);
      if (value === null) continue;
      x += value; y += ratingMaximum(q); n += 1; freq[value - 1]! += 1;
    }
    const p = y > 0 ? (x / y) * 100 : null;
    return { x, y, n, freq, p, mean: n > 0 ? x / n : null };
  };
  const line = (label: XlsxCell, indicator: XlsxCell, text: XlsxCell, s: ReturnType<typeof summarize>, showN = true): XlsxCell[] =>
    [label, indicator, text, showN ? s.n : null, ...s.freq, s.x, s.y, round(s.p), round(s.mean), category(s.p)];
  const out: XlsxCell[][] = [header, ...rated.map((q) => line(q.sourceItem ?? q.id, q.indicator ?? "", q.text, summarize([q])))];
  const indicators = [...new Set(rated.flatMap((q) => (q.indicator ? [q.indicator] : [])))];
  if (indicators.length) {
    out.push([], ["Rekap per indikator"]);
    for (const label of indicators) out.push(line("Indikator", label, "", summarize(rated.filter((q) => q.indicator === label)), false));
  }
  out.push([], line("TOTAL", "", `${rows.length} responden`, summarize(rated), false));
  out.push([], ["Rumus", "", "P = X / Y × 100%; X = jumlah skor diperoleh, Y = skor maksimum (N × skor tertinggi)."]);
  out.push(["Kategori", "", describesNeeds
    ? "Angket kebutuhan bersifat deskriptif; tidak diberi kategori kepraktisan."
    : "≥81 Sangat praktis; 61–<81 Praktis; 41–<61 Cukup praktis; 21–<41 Kurang praktis; <21 Tidak praktis. Kriteria tercapai bila ≥61%."]);
  return { name: `Rekap ${SHORT_NAME[definition.systemKey]}`, header: true, rows: out };
}

/** Semua jawaban dari semua angket (termasuk angket buatan admin), satu baris per butir. */
function allAnswersSheet(rows: StudentResearchResponse[], privacy: DissertationPrivacy): XlsxSheet {
  const header = [...identityColumns(privacy), "Angket", "Versi", "Sasaran", "Universitas", "Fakultas", "Program studi", "Tanggal kirim", "No", "Indikator", "Pertanyaan", "Jawaban"];
  const body = rows.flatMap((row) => row.form_snapshot.questions.map((q, index): XlsxCell[] => {
    const answer = row.answers[q.id];
    return [...identityCells(row, privacy), row.form_snapshot.title, row.form_snapshot.version, row.form_snapshot.audience === "lecturer" ? "Dosen" : "Mahasiswa",
      row.affiliation.university, row.affiliation.faculty, row.affiliation.program, row.submitted_at, index + 1, q.indicator ?? "", q.text,
      typeof answer === "number" ? answer : String(answer ?? "")];
  }));
  return { name: "Semua jawaban", header: true, rows: [header, ...body] };
}

export function dissertationWorkbook(rows: StudentResearchResponse[], privacy: DissertationPrivacy, capturedAt: string): XlsxSheet[] {
  rows.forEach(assertSubmittedResearchResponse);
  const sorted = [...rows].sort((a, b) => (a.submitted_at ?? "").localeCompare(b.submitted_at ?? ""));
  const groups = PROPOSAL_QUESTIONNAIRES.map((definition) => ({ definition, rows: sorted.filter((row) => row.form_snapshot.system_key === definition.systemKey) }));
  const others = sorted.filter((row) => !PROPOSAL_QUESTIONNAIRES.some((d) => d.systemKey === row.form_snapshot.system_key));
  const info: XlsxSheet = {
    name: "Keterangan",
    rows: [
      ["Data hasil angket PINTARA"],
      ["Waktu pengambilan data", capturedAt],
      ["Jenis berkas", privacy === "identified" ? "Beridentitas (nama dan NIM/NIDN)" : "Tersamar (kode kiriman, tanpa nama dan NIM)"],
      ["Cakupan", "Hanya kiriman final dengan persetujuan aktif. Draft dan kiriman yang persetujuannya ditarik tidak termasuk."],
      ["Sumber butir", "Lampiran 8, 9, dan 11 naskah proposal; skala 1–5."],
      ["Rumus", "P = X / Y × 100%"],
      [],
      ["Angket", "Jumlah kiriman"],
      ...groups.map((g) => [g.definition.title, g.rows.length]),
      ["Angket lain (buatan admin)", others.length],
      ["Total", sorted.length],
      [],
      ["Catatan", "Tersamar bukan berarti anonim: saran atau teks bebas dapat memuat nama. Kode kiriman bukan jumlah orang unik lintas-angket."],
      ["Catatan", "Angket respons menggambarkan kepraktisan menurut pengguna, bukan bukti efektivitas."],
    ],
  };
  return [info, ...groups.flatMap((g) => [dataSheet(g.definition, g.rows, privacy), recapSheet(g.definition, g.rows)]), allAnswersSheet(sorted, privacy)];
}
