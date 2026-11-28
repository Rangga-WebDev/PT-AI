/** @format */

// Menerbitkan rundown lapangan ke PDF dari sumber tunggal
// src/content/instruments/field-rundown.ts, sehingga halaman Rundown di
// aplikasi dan berkas cetaknya tidak pernah berbeda isi.
//
// Menjalankan: npm run docs:rundown
// Prasyarat sekali saja: npx playwright install chromium

import { mkdir } from "node:fs/promises";
import path from "node:path";

import { chromium } from "@playwright/test";

import {
  PAPERLESS_CHANGES,
  RUNDOWN_AFTER,
  RUNDOWN_CHECKLIST,
  RUNDOWN_DAYS,
  RUNDOWN_NOTE,
  RUNDOWN_TITLE,
} from "../src/content/instruments/field-rundown.ts";

const OUTPUT = path.resolve("public/docs/rundown-lapangan-unismuh-bone.pdf");

/** Nama tujuan tautan pada kolom "Di PT-AI", sebagai penunjuk menu. */
const LINK_HINT = {
  class_instruments: "Kelas → Instrumen",
  scoring: "Penelitian → Penyekoran",
  admin_scoring: "Penelitian → Penyekoran & reliabilitas",
  admin_interviews: "Penelitian → Wawancara",
  admin_validation: "Penelitian → Validasi ahli",
};

function escape(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function cell(value) {
  const text = String(value ?? "").trim();
  if (!text || text === "—") return '<span class="muted">—</span>';
  return escape(text);
}

function renderDay(day) {
  const rows = day.slots
    .map((slot) => {
      const shared =
        slot.control === "Sama" || slot.control === "Bersama" || !slot.control;
      const control = shared
        ? `<span class="muted">${slot.control ? escape(slot.control) : "—"}</span>`
        : cell(slot.control);
      const hint = slot.link ? LINK_HINT[slot.link] : null;
      return `
        <tr>
          <td class="time">${escape(slot.time)}</td>
          <td>${cell(slot.experiment)}</td>
          <td>${control}</td>
          <td class="digital">
            ${slot.digital ? escape(slot.digital) : '<span class="muted">—</span>'}
            ${hint ? `<span class="hint">${escape(hint)}</span>` : ""}
          </td>
        </tr>`;
    })
    .join("");

  return `
    <section class="day">
      <header class="day-head">
        <span class="day-number">Hari ${day.day}</span>
        <h2>${escape(day.title)}</h2>
        <span class="day-date">Tanggal: ____________________</span>
      </header>
      <table>
        <colgroup>
          <col style="width: 11%" />
          <col style="width: 24%" />
          <col style="width: 20%" />
          <col style="width: 45%" />
        </colgroup>
        <thead>
          <tr>
            <th>Waktu</th>
            <th>Kelas eksperimen</th>
            <th>Kelas kontrol</th>
            <th>Di PT-AI</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    </section>`;
}

function renderHtml() {
  const list = (items) =>
    `<ul>${items.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>`;

  const overview = RUNDOWN_DAYS.map(
    (day) => `
      <li>
        <span class="overview-day">Hari ${day.day}</span>
        <span class="overview-title">${escape(day.title)}</span>
        <span class="overview-time">${escape(day.slots[0]?.time.split("–")[0] ?? "")}–${escape(
          day.slots.at(-1)?.time.split("–").at(-1) ?? "",
        )}</span>
      </li>`,
  ).join("");

  const paperless = PAPERLESS_CHANGES.map(
    (change) => `
      <tr>
        <td class="paper">${escape(change.paper)}</td>
        <td>${escape(change.digital)}</td>
      </tr>`,
  ).join("");

  return `<!doctype html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>${escape(RUNDOWN_TITLE)}</title>
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link
  rel="stylesheet"
  href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Source+Sans+3:wght@400;600&family=Space+Grotesk:wght@500;600&display=swap"
/>
<style>
  @page { size: A4 landscape; margin: 16mm 16mm 18mm; }
  :root {
    --ink: #09111f;
    --muted: #5b6a82;
    --rule: #d5dce6;
    --accent: #0e8a86;
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    color: var(--ink);
    font: 10pt/1.45 "Source Sans 3", "Source Sans Pro", system-ui, sans-serif;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  h1, h2, h3 { font-family: "Space Grotesk", system-ui, sans-serif; margin: 0; }
  .muted { color: var(--muted); }
  .mono, .time, .eyebrow, .day-number, .overview-day, .overview-time, .hint {
    font-family: "IBM Plex Mono", ui-monospace, monospace;
  }

  /* Halaman pembuka */
  .cover { break-after: page; display: grid; grid-template-columns: 1.15fr 1fr; gap: 14mm; }
  .eyebrow { font-size: 8pt; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent); }
  .cover h1 { font-size: 26pt; line-height: 1.1; margin: 4mm 0 3mm; font-weight: 600; }
  .lead { font-size: 11pt; color: var(--muted); max-width: 120mm; margin: 0 0 8mm; }
  .overview { list-style: none; padding: 0; margin: 0; border-top: 1.5pt solid var(--ink); }
  .overview li {
    display: grid; grid-template-columns: 18mm 1fr auto; gap: 4mm;
    padding: 3.2mm 0; border-bottom: 0.5pt solid var(--rule); align-items: baseline;
  }
  .overview-day { font-size: 8.5pt; color: var(--accent); }
  .overview-title { font-size: 11.5pt; font-weight: 600; }
  .overview-time { font-size: 8.5pt; color: var(--muted); }
  .note { margin-top: 8mm; padding-left: 4mm; border-left: 2pt solid var(--accent); color: var(--ink); }
  .aside h3 { font-size: 10.5pt; margin: 0 0 2mm; }
  .aside section + section { margin-top: 7mm; }
  .aside ul { margin: 0; padding-left: 4.5mm; }
  .aside li { margin-bottom: 1.4mm; }
  .boxes { list-style: none; padding-left: 0 !important; }
  .boxes li { padding-left: 6mm; position: relative; }
  .boxes li::before {
    content: ""; position: absolute; left: 0; top: 1.3mm;
    width: 3mm; height: 3mm; border: 0.75pt solid var(--ink); border-radius: 0.6mm;
  }

  /* Halaman per hari */
  .day { break-before: page; }
  .day-head {
    display: grid; grid-template-columns: auto 1fr auto; gap: 5mm; align-items: baseline;
    padding-bottom: 3mm; border-bottom: 1.5pt solid var(--ink); margin-bottom: 1mm;
  }
  .day-number { font-size: 9pt; color: var(--accent); letter-spacing: 0.04em; }
  .day-head h2 { font-size: 17pt; font-weight: 600; }
  .day-date { font-size: 8.5pt; color: var(--muted); }

  table { width: 100%; border-collapse: collapse; table-layout: fixed; }
  thead th {
    text-align: left; font-weight: 600; font-size: 8pt; color: var(--muted);
    text-transform: uppercase; letter-spacing: 0.05em;
    padding: 2.5mm 3mm 2mm 0; border-bottom: 0.5pt solid var(--rule);
  }
  tbody td {
    vertical-align: top; padding: 2.6mm 3mm 2.6mm 0;
    border-bottom: 0.5pt solid var(--rule);
  }
  tbody tr { break-inside: avoid; }
  td.time { font-size: 9pt; white-space: nowrap; font-weight: 500; }
  td.digital { color: #223047; }
  .hint { display: block; margin-top: 1.2mm; font-size: 7.5pt; color: var(--accent); }

  /* Halaman penutup */
  .closing { break-before: page; display: grid; grid-template-columns: 1.4fr 1fr; gap: 12mm; }
  .closing h2 { font-size: 14pt; font-weight: 600; padding-bottom: 2.5mm; border-bottom: 1.5pt solid var(--ink); margin-bottom: 1mm; }
  td.paper { color: var(--muted); width: 38%; }
  .closing ul { margin: 3mm 0 0; padding-left: 4.5mm; }
  .closing li { margin-bottom: 2mm; }
  .sign { margin-top: 14mm; display: grid; grid-template-columns: 1fr 1fr; gap: 8mm; font-size: 9pt; }
  .sign div { border-top: 0.5pt solid var(--ink); padding-top: 1.5mm; margin-top: 16mm; }
</style>
</head>
<body>
  <section class="cover">
    <div>
      <span class="eyebrow">PT-AI · Penelitian pengembangan · Tanpa kertas</span>
      <h1>${escape(RUNDOWN_TITLE)}</h1>
      <p class="lead">Jadwal lapangan kelas eksperimen dan kontrol. Tes, angket, wawancara, dan penyekoran dijalankan langsung di PT-AI.</p>
      <ol class="overview">${overview}</ol>
      <p class="note">${escape(RUNDOWN_NOTE)}</p>
    </div>
    <div class="aside">
      <section>
        <h3>Dibawa dan dipastikan sebelum Hari 1</h3>
        <ul class="boxes">${RUNDOWN_CHECKLIST.map((item) => `<li>${escape(item)}</li>`).join("")}</ul>
      </section>
      <section>
        <h3>Alur mahasiswa saat tes</h3>
        <ul>
          <li>Masuk ke PT-AI, buka kelas, lalu menu <strong>Tes &amp; angket</strong>.</li>
          <li>Tekan <strong>Kerjakan</strong>, lalu <strong>Mulai tes</strong>. Waktu 90 menit berjalan sejak itu.</li>
          <li>Jawaban tersimpan otomatis. Bila perangkat mati, masuk lagi dan tekan <strong>Lanjutkan</strong>.</li>
          <li>Kerjakan tanpa bantuan AI, mesin pencari, atau catatan lain.</li>
        </ul>
      </section>
      <section>
        <h3>Alur pengawas</h3>
        <ul>
          <li><strong>Kelas → Instrumen</strong>, tekan <strong>Buka sesi</strong> setelah pembukaan.</li>
          <li>Pantau progres: selesai · mengerjakan · belum mulai.</li>
          <li>Tekan <strong>Tutup sesi</strong> hanya setelah semua selesai atau waktu habis. Sesi tidak dapat dibuka lagi.</li>
        </ul>
      </section>
    </div>
  </section>

  ${RUNDOWN_DAYS.map(renderDay).join("")}

  <section class="closing">
    <div>
      <h2>Dari kertas ke PT-AI</h2>
      <table><tbody>${paperless}</tbody></table>
    </div>
    <div>
      <h2>Setelah kembali ke Makassar</h2>
      ${list(RUNDOWN_AFTER)}
      <div class="sign">
        <div>Peneliti</div>
        <div>Dosen pengampu</div>
      </div>
    </div>
  </section>
</body>
</html>`;
}

async function main() {
  await mkdir(path.dirname(OUTPUT), { recursive: true });
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(renderHtml(), { waitUntil: "networkidle" });
    await page.evaluate(() => document.fonts.ready);
    await page.pdf({
      path: OUTPUT,
      format: "A4",
      landscape: true,
      preferCSSPageSize: true,
      printBackground: true,
      displayHeaderFooter: true,
      headerTemplate: "<span></span>",
      footerTemplate: `
        <div style="width:100%;padding:0 16mm;font:7.5pt 'IBM Plex Mono',monospace;color:#5b6a82;display:flex;justify-content:space-between;">
          <span>${escape(RUNDOWN_TITLE)} · PT-AI</span>
          <span><span class="pageNumber"></span>/<span class="totalPages"></span></span>
        </div>`,
    });
  } finally {
    await browser.close();
  }
  console.log(`PDF tersimpan: ${path.relative(process.cwd(), OUTPUT)}`);
}

await main();
