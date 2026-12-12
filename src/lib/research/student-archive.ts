/** @format */
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

import { ITEMS, PASSAGES, TEST_SETS, type TestSet } from "./critical-thinking-test";
import { scoreProposalQuestionnaire } from "./questionnaire-scoring";
import { ratingLabels } from "./questionnaire-source";
import { assertSubmittedResearchResponse } from "./student-forms-export";
import { zip } from "./zip";
import type { StudentResearchResponse } from "@/server/repositories/student-research-forms";

export interface ArchiveCtSheet {
  sheetCode: string;
  testSet: TestSet;
  studyGroup: string | null;
  answers: Record<string, string>;
  submittedAt: string;
  studentId: string;
  fullName: string;
  identifier: string;
}

export const ARCHIVE_ROOT = "Hasil Validator Mahasiswa";
const NO_CAMPUS = "Kampus tidak diisi";
const CT_FILE: Record<TestSet, string> = { A: "Pretest (Perangkat A)", B: "Posttest (Perangkat B)" };

/** Nama folder/berkas aman untuk Windows, macOS, dan Linux. */
export function safeName(text: string, fallback: string): string {
  const cleaned = text.normalize("NFC").replace(/[\\/:*?"<>|\u0000-\u001f]/g, " ").replace(/\s+/g, " ").replace(/^[.\s]+|[.\s]+$/g, "").slice(0, 80);
  return cleaned || fallback;
}

/** Kunci pembanding kampus: huruf kecil saja, tanpa kata "universitas". */
export function campusKey(value: string): string {
  return value.toLowerCase().replace(/\buniv(ersitas|\.)?\b/g, "").replace(/[^a-z]/g, "");
}

function editDistance(a: string, b: string): number {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let prev = row[0]!;
    row[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = row[j]!;
      row[j] = Math.min(row[j]! + 1, row[j - 1]! + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return row[b.length]!;
}

/** Ejaan kampus yang hanya beda huruf besar, spasi, atau salah ketik kecil digabung ke ejaan yang paling sering dipakai. */
export function campusNames(values: string[]): Map<string, string> {
  const variants = new Map<string, number>();
  for (const value of values) {
    const display = value.trim().replace(/\s+/g, " ");
    if (display) variants.set(display, (variants.get(display) ?? 0) + 1);
  }
  const capitals = (s: string) => s.replace(/[^A-Z]/g, "").length;
  const ordered = [...variants.entries()].sort((a, b) => b[1] - a[1] || capitals(b[0]) - capitals(a[0]) || a[0].localeCompare(b[0]));
  const clusters: { key: string; display: string }[] = [];
  const result = new Map<string, string>();
  for (const [display] of ordered) {
    const key = campusKey(display);
    const match = clusters.find((c) => c.key === key || (key.length >= 8 && editDistance(c.key, key) <= Math.max(2, Math.floor(Math.max(c.key.length, key.length) * 0.15))));
    if (!match) clusters.push({ key, display });
    result.set(display.toLowerCase(), (match ?? clusters.at(-1)!).display);
  }
  return result;
}

const formatDate = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("id-ID", { timeZone: "Asia/Makassar", dateStyle: "long", timeStyle: "short" }) + " WITA" : "-";

class PdfWriter {
  private page!: PDFPage;
  private y = 0;
  private readonly margin = 56;
  private readonly width = 595.28;
  private readonly height = 841.89;
  private constructor(private doc: PDFDocument, private regular: PDFFont, private bold: PDFFont, private supported: Set<number>) {}

  static async create(title: string) {
    const doc = await PDFDocument.create();
    doc.setTitle(title);
    doc.setProducer("PINTARA");
    const regular = await doc.embedFont(StandardFonts.Helvetica);
    const bold = await doc.embedFont(StandardFonts.HelveticaBold);
    const writer = new PdfWriter(doc, regular, bold, new Set(regular.getCharacterSet()));
    writer.newPage();
    return writer;
  }

  private newPage() {
    this.page = this.doc.addPage([this.width, this.height]);
    this.y = this.height - this.margin;
  }

  /** Font standar PDF hanya memuat WinAnsi; karakter lain diganti agar tidak gagal. */
  private clean(text: string) {
    return [...text.replace(/\r\n?/g, "\n").replace(/\t/g, " ")].map((ch) => (ch === "\n" || this.supported.has(ch.codePointAt(0)!) ? ch : "?")).join("");
  }

  private wrap(text: string, font: PDFFont, size: number, maxWidth: number): string[] {
    const lines: string[] = [];
    for (const paragraph of this.clean(text).split("\n")) {
      let line = "";
      for (const word of paragraph.split(" ")) {
        const candidate = line ? `${line} ${word}` : word;
        if (font.widthOfTextAtSize(candidate, size) <= maxWidth) { line = candidate; continue; }
        if (line) lines.push(line);
        line = word;
        while (font.widthOfTextAtSize(line, size) > maxWidth && line.length > 1) {
          let cut = line.length - 1;
          while (cut > 1 && font.widthOfTextAtSize(line.slice(0, cut), size) > maxWidth) cut--;
          lines.push(line.slice(0, cut));
          line = line.slice(cut);
        }
      }
      lines.push(line);
    }
    return lines;
  }

  text(text: string, { size = 10, bold = false, muted = false, indent = 0, gap = 4 } = {}) {
    const font = bold ? this.bold : this.regular;
    const lineHeight = size * 1.4;
    for (const line of this.wrap(text, font, size, this.width - this.margin * 2 - indent)) {
      if (this.y - lineHeight < this.margin) this.newPage();
      this.y -= lineHeight;
      this.page.drawText(line, { x: this.margin + indent, y: this.y, size, font, color: muted ? rgb(0.4, 0.4, 0.4) : rgb(0.1, 0.1, 0.1) });
    }
    this.y -= gap;
  }

  rule() {
    if (this.y - 12 < this.margin) this.newPage();
    this.y -= 6;
    this.page.drawLine({ start: { x: this.margin, y: this.y }, end: { x: this.width - this.margin, y: this.y }, thickness: 0.5, color: rgb(0.8, 0.8, 0.8) });
    this.y -= 10;
  }

  async save(footer: string) {
    const pages = this.doc.getPages();
    pages.forEach((page, i) => page.drawText(this.clean(`${footer} · halaman ${i + 1} dari ${pages.length}`), { x: this.margin, y: 28, size: 8, font: this.regular, color: rgb(0.5, 0.5, 0.5) }));
    return this.doc.save();
  }
}

interface Identity { fullName: string; identifier: string; campus: string; faculty?: string; program?: string }

function header(pdf: PdfWriter, title: string, who: Identity, extra: [string, string][]) {
  pdf.text(title, { size: 15, bold: true, gap: 8 });
  const rows: [string, string][] = [["Nama", who.fullName], ["NIM", who.identifier], ["Kampus", who.campus]];
  if (who.faculty) rows.push(["Fakultas", who.faculty]);
  if (who.program) rows.push(["Program studi", who.program]);
  for (const [label, value] of [...rows, ...extra]) pdf.text(`${label}: ${value}`, { size: 10, gap: 1 });
  pdf.rule();
}

export async function questionnairePdf(row: StudentResearchResponse, campus: string): Promise<Uint8Array> {
  const form = row.form_snapshot;
  const pdf = await PdfWriter.create(form.title);
  header(pdf, form.title, {
    fullName: row.identity_snapshot?.full_name ?? "-", identifier: row.identity_snapshot?.identifier ?? "-",
    campus, faculty: row.affiliation.faculty, program: row.affiliation.program,
  }, [["Dikirim", formatDate(row.submitted_at)], ["Kode kiriman", `R-${row.id}`]]);
  let indicator: string | undefined;
  form.questions.forEach((q, index) => {
    if (q.indicator && q.indicator !== indicator) { indicator = q.indicator; pdf.text(q.indicator, { size: 11, bold: true, gap: 4 }); }
    const answer = row.answers[q.id];
    const shown = q.type === "rating"
      ? (typeof answer === "number" ? `${answer} · ${ratingLabels(q)[answer - 1] ?? ""}` : "Tidak dijawab")
      : (String(answer ?? "").trim() || "Tidak dijawab");
    pdf.text(`${index + 1}. ${q.text}`, { size: 10, bold: true, gap: 1 });
    pdf.text(`Jawaban: ${shown}`, { size: 10, indent: 14, gap: 8 });
  });
  const score = scoreProposalQuestionnaire(row);
  if (score) {
    pdf.rule();
    pdf.text(`Skor: ${score.total} dari ${score.maximum}${score.percentage !== null ? ` · ${score.percentage.toFixed(2)}%` : ""}${score.category ? ` · ${score.category}` : ""}`, { size: 10, bold: true, gap: 2 });
    for (const d of score.dimensions) pdf.text(`${d.label}: ${d.total}/${d.maximum}${d.percentage !== null ? ` (${d.percentage.toFixed(2)}%)` : ""}`, { size: 9, muted: true, gap: 1 });
    pdf.text("Rumus P = X/Y × 100%.", { size: 8, muted: true });
  }
  return pdf.save(`PINTARA · ${form.title} · ${row.identity_snapshot?.identifier ?? ""}`);
}

export async function ctSheetPdf(sheet: ArchiveCtSheet, campus: string): Promise<Uint8Array> {
  const title = `${CT_FILE[sheet.testSet]} · Tes Berpikir Kritis`;
  const pdf = await PdfWriter.create(title);
  header(pdf, title, { fullName: sheet.fullName, identifier: sheet.identifier, campus }, [
    ["Perangkat", TEST_SETS[sheet.testSet].label], ["Kode lembar", sheet.sheetCode],
    ["Kelompok", sheet.studyGroup ?? "-"], ["Dikumpulkan", formatDate(sheet.submittedAt)],
  ]);
  for (const passage of PASSAGES) {
    pdf.text(`Wacana ${passage.no} · ${passage.title[sheet.testSet]}`, { size: 11, bold: true, gap: 3 });
    pdf.text(passage.text[sheet.testSet], { size: 9, muted: true, gap: 8 });
    for (const item of ITEMS.filter((it) => it.passage === passage.no)) {
      pdf.text(`${item.no}. ${item.prompt[sheet.testSet]}`, { size: 10, bold: true, gap: 2 });
      pdf.text(sheet.answers[String(item.no)]?.trim() || "Tidak dijawab", { size: 10, indent: 14, gap: 10 });
    }
  }
  return pdf.save(`PINTARA · ${CT_FILE[sheet.testSet]} · ${sheet.identifier}`);
}

/** Satu arsip: folder per kampus, subfolder per mahasiswa (NIM - Nama), satu PDF per isian. */
export async function buildStudentArchive(responses: StudentResearchResponse[], sheets: ArchiveCtSheet[]): Promise<{ zip: Buffer; files: string[] }> {
  const students = responses.filter((row) => (row.form_snapshot.audience ?? "student") === "student");
  students.forEach(assertSubmittedResearchResponse);
  const names = campusNames(students.map((row) => row.affiliation.university));
  const campusOf = (value: string | undefined) => (value?.trim() ? names.get(value.trim().replace(/\s+/g, " ").toLowerCase()) ?? value.trim() : NO_CAMPUS);
  // Lembar tes tidak memuat kampus; diambil dari angket terakhir mahasiswa yang sama.
  const latestCampus = new Map<string, string>();
  for (const row of [...students].sort((a, b) => (a.submitted_at ?? "").localeCompare(b.submitted_at ?? ""))) {
    const id = row.identity_snapshot?.profile_id;
    if (id && row.affiliation.university.trim()) latestCampus.set(id, campusOf(row.affiliation.university));
  }
  const folder = (campus: string, identifier: string, fullName: string) =>
    `${ARCHIVE_ROOT}/${safeName(campus, NO_CAMPUS)}/${safeName(`${identifier} - ${fullName}`, "Tanpa NIM")}`;

  const files: { name: string; data: Uint8Array }[] = [];
  const used = new Set<string>();
  const add = (path: string, data: Uint8Array) => {
    let name = `${path}.pdf`;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${path} (${n}).pdf`;
    used.add(name.toLowerCase());
    files.push({ name, data });
  };
  for (const row of students) {
    const campus = campusOf(row.affiliation.university);
    add(`${folder(campus, row.identity_snapshot?.identifier ?? "", row.identity_snapshot?.full_name ?? "")}/${safeName(row.form_snapshot.title, "Angket")}`, await questionnairePdf(row, campus));
  }
  for (const sheet of sheets) {
    const campus = latestCampus.get(sheet.studentId) ?? NO_CAMPUS;
    add(`${folder(campus, sheet.identifier, sheet.fullName)}/${CT_FILE[sheet.testSet]}`, await ctSheetPdf(sheet, campus));
  }
  files.sort((a, b) => a.name.localeCompare(b.name));
  return { zip: zip(files), files: files.map((f) => f.name) };
}
