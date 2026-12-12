/** @format */

import { TEST_SETS, type TestSet } from "@/lib/research/critical-thinking-test";

export interface OwnCtScore {
  sheetCode: string;
  testSet: TestSet;
  rater: string;
  total: number;
  grade: number;
}

const fmt = (n: number) => n.toFixed(1).replace(".", ",");

/** Skor pretest/posttest mahasiswa sendiri, beserta sifat sementaranya. */
export function OwnCtScores({ scores }: { scores: OwnCtScore[] }) {
  if (scores.length === 0) return null;
  const provisional = scores.some((s) => /bantu|\bAI\b/i.test(s.rater));
  return (
    <div className="flex flex-col gap-2">
      <dl className="flex flex-wrap gap-x-10 gap-y-3">
        {scores.map((s) => (
          <div key={s.sheetCode}>
            <dt className="text-sm text-muted-foreground">{TEST_SETS[s.testSet].label}</dt>
            <dd className="font-heading text-h3 font-semibold tabular-nums">
              {fmt(s.grade)}
              <span className="ml-2 text-sm font-normal text-muted-foreground">skor {s.total}/48</span>
            </dd>
          </div>
        ))}
      </dl>
      {provisional ? (
        <p className="text-xs text-muted-foreground">
          Nilai sementara dari penilai bantu berbasis AI dengan rubrik Instrumen 1. Nilai dapat berubah setelah diperiksa penilai manusia.
        </p>
      ) : null}
    </div>
  );
}
