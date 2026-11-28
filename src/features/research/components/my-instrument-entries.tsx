/** @format */

import { CONCLUSION_LABEL, formatNumber, meanScore, validityCategory } from "@/lib/research/expert-validation";
import { scoreSheet } from "@/lib/research/critical-thinking-test";
import { DeleteValidationButton } from "@/features/research/components/expert-validation-form";
import { DeleteTestScoreButton } from "@/features/research/components/test-score-form";
import type { ExpertValidation } from "@/server/repositories/expert-validation";
import type { TestScoreSheet } from "@/server/repositories/critical-thinking-test";

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2";

/** Daftar lembar validasi milik dosen yang sedang masuk (tanpa rekap antarvalidator). */
export function MyValidations({ validations }: { validations: ExpertValidation[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[40rem] text-sm">
        <caption className="sr-only">Lembar validasi yang sudah Anda isi</caption>
        <thead className="bg-surface-active/60">
          <tr>
            <th scope="col" className={TH}>Lembar</th>
            <th scope="col" className={TH}>Tanggal</th>
            <th scope="col" className={TH}>Rerata skor</th>
            <th scope="col" className={TH}>Simpulan</th>
            <th scope="col" className={TH}><span className="sr-only">Tindakan</span></th>
          </tr>
        </thead>
        <tbody>
          {validations.map((v) => {
            const mean = meanScore(v.scores);
            return (
              <tr key={v.id} className="border-t border-border">
                <td className={`${TD} font-mono`}>{v.sheet}</td>
                <td className={TD}>{v.validatedOn}</td>
                <td className={TD}>
                  <span className="font-mono">{formatNumber(mean)}</span>
                  {mean !== null ? <span className="ml-2 text-xs text-muted-foreground">{validityCategory(mean)}</span> : null}
                </td>
                <td className={TD}>{CONCLUSION_LABEL[v.conclusion]}</td>
                <td className={TD}><DeleteValidationButton id={v.id} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** Daftar lembar jawaban yang sudah disekor dosen ini (tanpa skor penilai lain). */
export function MyTestScores({ sheets }: { sheets: TestScoreSheet[] }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full min-w-[40rem] text-sm">
        <caption className="sr-only">Lembar jawaban yang sudah Anda sekor</caption>
        <thead className="bg-surface-active/60">
          <tr>
            <th scope="col" className={TH}>Perangkat</th>
            <th scope="col" className={TH}>Kode lembar</th>
            <th scope="col" className={TH}>Penilai ke-</th>
            <th scope="col" className={TH}>Skor total</th>
            <th scope="col" className={TH}>Nilai</th>
            <th scope="col" className={TH}><span className="sr-only">Tindakan</span></th>
          </tr>
        </thead>
        <tbody>
          {sheets.map((s) => {
            const r = scoreSheet(s.marks);
            return (
              <tr key={s.id} className="border-t border-border">
                <td className={`${TD} font-mono`}>{s.testSet}</td>
                <td className={`${TD} font-mono`}>{s.sheetCode}</td>
                <td className={TD}>{s.raterNo}</td>
                <td className={`${TD} font-mono`}>
                  {r.total}
                  {r.kCodes.length ? <span className="ml-1 text-xs text-destructive">K{r.kCodes.join(",")}</span> : null}
                </td>
                <td className={`${TD} font-mono`}>{r.grade.toFixed(1).replace(".", ",")}</td>
                <td className={TD}><DeleteTestScoreButton id={s.id} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
