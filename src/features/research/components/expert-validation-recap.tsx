/** @format */

import {
  AIKEN_THRESHOLD,
  aikenV,
  CONCLUSION_LABEL,
  formatNumber,
  GREGORY_THRESHOLD,
  gregory,
  meanScore,
  sheetItems,
  validityCategory,
  VALIDATION_SHEETS,
} from "@/lib/research/expert-validation";
import { DeleteValidationButton } from "@/features/research/components/expert-validation-form";
import type { ExpertValidation } from "@/server/repositories/expert-validation";

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2";

export function ExpertValidationRecap({
  validations,
}: {
  validations: ExpertValidation[];
}) {
  const means = validations
    .map((entry) => meanScore(entry.scores))
    .filter((value): value is number => value !== null);
  const overall =
    means.length === 0 ? null : means.reduce((total, value) => total + value, 0) / means.length;

  return (
    <div className="flex flex-col gap-12">
      <section aria-labelledby="rekap-validator" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="rekap-validator" className="font-heading text-h4 font-semibold">
            Rekapitulasi simpulan validator
          </h2>
          <p className="text-sm text-muted-foreground">
            Rerata keseluruhan{" "}
            <span className="font-mono text-foreground">{formatNumber(overall)}</span>
            {overall !== null ? ` · ${validityCategory(overall)}` : ""}
          </p>
        </div>
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[48rem] text-sm">
            <thead className="bg-surface-active/60">
              <tr>
                <th scope="col" className={TH}>Lembar</th>
                <th scope="col" className={TH}>Validator</th>
                <th scope="col" className={TH}>Bidang</th>
                <th scope="col" className={TH}>Tanggal</th>
                <th scope="col" className={TH}>Rerata</th>
                <th scope="col" className={TH}>Simpulan</th>
                <th scope="col" className={TH}><span className="sr-only">Tindakan</span></th>
              </tr>
            </thead>
            <tbody>
              {validations.map((entry) => {
                const mean = meanScore(entry.scores);
                return (
                  <tr key={entry.id} className="border-t border-border align-top">
                    <td className={`${TD} font-mono`}>{entry.sheet}</td>
                    <td className={TD}>
                      {entry.validatorName}
                      <span className="block text-xs text-muted-foreground">{entry.institution}</span>
                      {entry.suggestions ? (
                        <details className="mt-1 text-xs">
                          <summary className="cursor-pointer text-muted-foreground">Saran</summary>
                          <p className="mt-1 whitespace-pre-line">{entry.suggestions}</p>
                        </details>
                      ) : null}
                    </td>
                    <td className={TD}>{entry.expertise}</td>
                    <td className={`${TD} whitespace-nowrap`}>{entry.validatedOn}</td>
                    <td className={`${TD} whitespace-nowrap`}>
                      <span className="font-mono">{formatNumber(mean)}</span>
                      {mean !== null ? (
                        <span className="block text-xs text-muted-foreground">{validityCategory(mean)}</span>
                      ) : null}
                    </td>
                    <td className={TD}>{CONCLUSION_LABEL[entry.conclusion]}</td>
                    <td className={TD}><DeleteValidationButton id={entry.id} /></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {VALIDATION_SHEETS.map((sheet) => {
        const entries = validations.filter((entry) => entry.sheet === sheet.key);
        if (entries.length === 0) return null;
        const codes = sheetItems(sheet).map((item) => item.code);
        const pairs: { label: string; result: ReturnType<typeof gregory> }[] = [];
        for (let i = 0; i < entries.length; i++) {
          for (let j = i + 1; j < entries.length; j++) {
            pairs.push({
              label: `V${i + 1} × V${j + 1}`,
              result: gregory(entries[i]!.scores, entries[j]!.scores, codes),
            });
          }
        }

        return (
          <section key={sheet.key} aria-labelledby={`aiken-${sheet.key}`} className="flex flex-col gap-3">
            <h2 id={`aiken-${sheet.key}`} className="font-heading text-h4 font-semibold">
              Lembar {sheet.key} — {sheet.title}
            </h2>
            <p className="text-sm text-muted-foreground">
              Koefisien Aiken V = Σ(r − 1) / [n(c − 1)], c = 4, n = {entries.length}. Butir sahih bila V ≥{" "}
              {formatNumber(AIKEN_THRESHOLD)}.
            </p>
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full text-sm">
                <thead className="bg-surface-active/60">
                  <tr>
                    <th scope="col" className={TH}>Butir</th>
                    {entries.map((entry, index) => (
                      <th key={entry.id} scope="col" className={TH} title={entry.validatorName}>
                        V{index + 1}
                      </th>
                    ))}
                    <th scope="col" className={TH}>Σs</th>
                    <th scope="col" className={TH}>V</th>
                    <th scope="col" className={TH}>Simpulan</th>
                  </tr>
                </thead>
                <tbody>
                  {codes.map((code) => {
                    const ratings = entries
                      .map((entry) => entry.scores[code])
                      .filter((value): value is number => value !== undefined);
                    const v = aikenV(ratings);
                    const sum = ratings.reduce((total, rating) => total + rating - 1, 0);
                    const valid = v !== null && v >= AIKEN_THRESHOLD;
                    return (
                      <tr key={code} className="border-t border-border">
                        <td className={`${TD} font-mono`}>{code}</td>
                        {entries.map((entry) => (
                          <td key={entry.id} className={`${TD} font-mono`}>
                            {entry.scores[code] ?? "—"}
                          </td>
                        ))}
                        <td className={`${TD} font-mono`}>{sum}</td>
                        <td className={`${TD} font-mono`}>{formatNumber(v)}</td>
                        <td className={`${TD} ${valid ? "" : "text-destructive"}`}>
                          {v === null ? "—" : valid ? "Sahih" : "Revisi"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {pairs.length > 0 ? (
              <dl className="grid grid-cols-1 gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
                {pairs.map(({ label, result }) => (
                  <div key={label} className="flex justify-between gap-4 border-b border-border py-2">
                    <dt className="text-muted-foreground">
                      Gregory {label}{" "}
                      <span className="font-mono text-xs">
                        (A={result.a}, B={result.b}, C={result.c}, D={result.d})
                      </span>
                    </dt>
                    <dd
                      className={`font-mono ${
                        result.vi !== null && result.vi > GREGORY_THRESHOLD ? "" : "text-destructive"
                      }`}
                    >
                      VI = {formatNumber(result.vi)}
                    </dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-muted-foreground">
                Koefisien Gregory memerlukan sekurang-kurangnya dua validator pada lembar ini.
              </p>
            )}
          </section>
        );
      })}
    </div>
  );
}
