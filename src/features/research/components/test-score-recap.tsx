/** @format */

import {
  cohenKappa,
  DOUBLE_SCORE_SHARE,
  icc21,
  iccLabel,
  ITEMS,
  KAPPA_THRESHOLD,
  kappaLabel,
  PASSAGES,
  scoreSheet,
  skillScores,
  SKILLS,
  STUDENT_INSTRUCTIONS,
  TEST_SETS,
  type TestSet,
} from "@/lib/research/critical-thinking-test";
import { DeleteTestScoreButton } from "@/features/research/components/test-score-form";
import type { TestScoreSheet } from "@/server/repositories/critical-thinking-test";

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2";
const fmt = (v: number | null, d = 2) => (v === null ? "—" : v.toFixed(d).replace(".", ","));

export function TestPaper({ set }: { set: TestSet }) {
  return (
    <details className="rounded-xl border border-border bg-card p-5">
      <summary className="cursor-pointer font-heading text-h4 font-semibold">
        {TEST_SETS[set].label}
        <span className="ml-2 text-sm font-normal text-muted-foreground">{TEST_SETS[set].use}</span>
      </summary>
      <div className="mt-4 flex flex-col gap-6 text-sm leading-relaxed">
        <div>
          <h3 className="mb-2 font-semibold">Petunjuk</h3>
          <ol className="list-decimal pl-5">
            {STUDENT_INSTRUCTIONS.map((s) => (
              <li key={s}>{s}</li>
            ))}
          </ol>
        </div>
        {PASSAGES.map((p) => (
          <section key={p.no} className="flex flex-col gap-2 border-t border-border pt-4">
            <h3 className="font-semibold">
              Wacana {p.no} <span className="font-normal text-muted-foreground">· {p.title[set]}</span>
            </h3>
            <p>{p.text[set]}</p>
            {p.glossary ? (
              <p className="text-muted-foreground">
                <span className="font-medium">Keterangan istilah.</span> {p.glossary[set]}
              </p>
            ) : null}
            <ol className="flex flex-col gap-2">
              {ITEMS.filter((it) => it.passage === p.no).map((it) => (
                <li key={it.no}>
                  <span className="font-mono">{it.no}.</span>{" "}
                  <span className="font-medium">({it.skill})</span> {it.prompt[set]}
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </details>
  );
}

export function TestScoreRecap({ sheets }: { sheets: TestScoreSheet[] }) {
  return (
    <div className="flex flex-col gap-12">
      {(["A", "B"] as const).map((set) => {
        const rows = sheets.filter((s) => s.testSet === set);
        if (rows.length === 0) return null;
        const codes = [...new Set(rows.map((r) => r.sheetCode))];
        const byCode = codes.map((code) => {
          const r1 = rows.find((r) => r.sheetCode === code && r.raterNo === 1);
          const r2 = rows.find((r) => r.sheetCode === code && r.raterNo === 2);
          return { code, r1, r2, s1: r1 ? scoreSheet(r1.marks) : null, s2: r2 ? scoreSheet(r2.marks) : null };
        });
        const doubles = byCode.filter((b) => b.s1 && b.s2);
        const itemPairs: Array<[number, number]> = doubles.flatMap((b) =>
          ITEMS.map((it) => [b.s1!.items[it.no]!, b.s2!.items[it.no]!] as [number, number]),
        );
        const totalPairs: Array<[number, number]> = doubles.map((b) => [b.s1!.total, b.s2!.total]);
        const kappa = cohenKappa(itemPairs);
        const icc = icc21(totalPairs);
        const share = byCode.length ? doubles.length / byCode.length : 0;
        const finals = byCode.filter((b) => b.s1).map((b) => ({ ...b, group: b.r1!.group }));

        return (
          <section key={set} aria-labelledby={`recap-${set}`} className="flex flex-col gap-4">
            <h2 id={`recap-${set}`} className="font-heading text-h4 font-semibold">
              Rekap {TEST_SETS[set].label}
            </h2>

            <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
              <Stat label="Lembar disekor" value={String(byCode.length)} />
              <Stat
                label="Disekor ganda"
                value={`${doubles.length} (${Math.round(share * 100)}%)`}
                warn={byCode.length > 0 && share < DOUBLE_SCORE_SHARE}
                hint={`Minimal ${DOUBLE_SCORE_SHARE * 100}% pada data utama`}
              />
              <Stat
                label="Kappa Cohen (skor butir)"
                value={kappa === null ? "—" : `${fmt(kappa)} · ${kappaLabel(kappa)}`}
                warn={kappa !== null && kappa < KAPPA_THRESHOLD}
                hint={`Kriteria kalibrasi ≥ ${fmt(KAPPA_THRESHOLD)}`}
              />
              <Stat
                label="ICC(2,1) skor total"
                value={icc === null ? "—" : `${fmt(icc)} · ${iccLabel(icc)}`}
                hint="Dua arah acak, kesepakatan absolut"
              />
            </dl>

            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[60rem] text-sm">
                <caption className="sr-only">Skor per lembar, perangkat {set}</caption>
                <thead className="bg-surface-active/60">
                  <tr>
                    <th scope="col" className={TH}>Kode</th>
                    <th scope="col" className={TH}>Kelompok</th>
                    {SKILLS.map((s) => (
                      <th key={s} scope="col" className={TH}>{s}</th>
                    ))}
                    <th scope="col" className={TH}>Total P1</th>
                    <th scope="col" className={TH}>Nilai</th>
                    <th scope="col" className={TH}>Total P2</th>
                    <th scope="col" className={TH}>Butir selisih &gt; 1</th>
                    <th scope="col" className={TH}><span className="sr-only">Tindakan</span></th>
                  </tr>
                </thead>
                <tbody>
                  {byCode.map((b) => {
                    const main = b.s1 ?? b.s2!;
                    const sk = skillScores(main.items);
                    const diff =
                      b.s1 && b.s2
                        ? ITEMS.filter((it) => Math.abs(b.s1!.items[it.no]! - b.s2!.items[it.no]!) > 1).map((it) => it.no)
                        : [];
                    return (
                      <tr key={b.code} className="border-t border-border">
                        <td className={`${TD} font-mono`}>{b.code}</td>
                        <td className={TD}>{(b.r1 ?? b.r2)!.group}</td>
                        {SKILLS.map((s) => (
                          <td key={s} className={`${TD} font-mono`}>{b.s1 ? sk[s] : "—"}</td>
                        ))}
                        <td className={`${TD} font-mono`}>
                          {b.s1 ? b.s1.total : "—"}
                          {b.s1?.kCodes.length ? <span className="ml-1 text-xs text-destructive">K{b.s1.kCodes.join(",")}</span> : null}
                        </td>
                        <td className={`${TD} font-mono`}>{b.s1 ? fmt(b.s1.grade, 1) : "—"}</td>
                        <td className={`${TD} font-mono`}>{b.s2 ? b.s2.total : "—"}</td>
                        <td className={`${TD} ${diff.length ? "text-destructive" : "text-muted-foreground"}`}>
                          {b.s1 && b.s2 ? (diff.length ? diff.join(", ") : "tidak ada") : "—"}
                        </td>
                        <td className={TD}>
                          <div className="flex gap-1">
                            {b.r1 ? <DeleteTestScoreButton id={b.r1.id} /> : null}
                            {b.r2 ? <DeleteTestScoreButton id={b.r2.id} /> : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <GroupSummary rows={finals.map((f) => ({ group: f.group, total: f.s1!.total }))} />
          </section>
        );
      })}
    </div>
  );
}

function GroupSummary({ rows }: { rows: { group: string; total: number }[] }) {
  const groups = [...new Set(rows.map((r) => r.group))];
  if (groups.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-3 text-sm">
      {groups.map((g) => {
        const vals = rows.filter((r) => r.group === g).map((r) => r.total);
        const mean = vals.reduce((a, b) => a + b, 0) / vals.length;
        const sd =
          vals.length > 1 ? Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (vals.length - 1)) : null;
        return (
          <div key={g} className="rounded-lg border border-border px-3 py-2">
            <span className="font-medium capitalize">{g}</span>: n = {vals.length}, rerata skor {fmt(mean)} (nilai{" "}
            {fmt((mean / 48) * 100, 1)}), SB {fmt(sd)}
          </div>
        );
      })}
      <p className="w-full text-xs text-muted-foreground">
        Rerata memakai skor penilai utama. Skor per kecakapan dilaporkan sebagai profil deskriptif, bukan ukuran yang
        berdiri sendiri.
      </p>
    </div>
  );
}

function Stat({ label, value, hint, warn }: { label: string; value: string; hint?: string; warn?: boolean }) {
  return (
    <div className="rounded-lg border border-border px-3 py-2">
      <dt className="text-xs text-muted-foreground">{label}</dt>
      <dd className={`font-mono ${warn ? "text-destructive" : ""}`}>{value}</dd>
      {hint ? <dd className="text-xs text-muted-foreground">{hint}</dd> : null}
    </div>
  );
}
