/** @format */

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  assignRaterAction,
  drawSampleAction,
  finalizeSessionAction,
  resolveItemAction,
} from "@/actions/research/scoring";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CT_TEST_ITEM_COUNT } from "@/content/instruments/critical-thinking-test";
import {
  GROUP_LABEL,
  PURPOSE_LABEL,
  SESSION_STATUS_LABEL,
  type AdminSessionView,
  type ScoringDetail,
  type ScoringPair,
} from "@/lib/research/instrument-types";
import {
  cohenKappa,
  icc21,
  iccLabel,
  kappaLabel,
  round,
} from "@/lib/research/statistics";

const selectClass =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const ITEMS = Array.from({ length: CT_TEST_ITEM_COUNT }, (_, index) => index + 1);

function formatNumber(value: number | null): string {
  return value === null ? "–" : value.toFixed(3).replace(".", ",");
}

function reliability(pairs: ScoringPair[]) {
  const complete = pairs.filter((pair) => pair.rater1 && pair.rater2);
  const itemPairs: [number, number][] = [];
  const perItem = ITEMS.map((item) => {
    const values: [number, number][] = complete.map((pair) => [
      Number(pair.rater1?.[String(item)] ?? 0),
      Number(pair.rater2?.[String(item)] ?? 0),
    ]);
    itemPairs.push(...values);
    const exact = values.filter(([a, b]) => a === b).length;
    return {
      item,
      kappa: round(cohenKappa(values)),
      agreement: values.length === 0 ? null : exact / values.length,
    };
  });
  const totals = complete
    .filter((pair) => pair.total1 !== null && pair.total2 !== null)
    .map((pair) => [Number(pair.total1), Number(pair.total2)]);

  return {
    count: complete.length,
    kappa: round(cohenKappa(itemPairs)),
    icc: round(icc21(totals)),
    perItem,
  };
}

/** Butir dengan selisih > 1 yang belum diselesaikan. */
function pendingConflicts(pairs: ScoringPair[]) {
  const result: {
    attemptId: string;
    sheetCode: string;
    item: number;
    one: number;
    two: number;
  }[] = [];
  for (const pair of pairs) {
    for (const item of ITEMS) {
      const one = Number(pair.rater1?.[String(item)] ?? 0);
      const two = Number(pair.rater2?.[String(item)] ?? 0);
      if (Math.abs(one - two) > 1 && !pair.resolutions?.[String(item)]) {
        result.push({
          attemptId: pair.attemptId,
          sheetCode: pair.sheetCode,
          item,
          one,
          two,
        });
      }
    }
  }
  return result;
}

export function ScoringAdminSession({
  session,
  lecturers,
  detail,
}: {
  session: AdminSessionView;
  lecturers: { id: string; name: string }[];
  detail: ScoringDetail | null;
}) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const [percent, setPercent] = useState("30");

  const rater = (slot: number) => session.raters.find((r) => r.slot === slot);
  const [choice, setChoice] = useState<Record<number, string>>({
    1: rater(1)?.raterId ?? "",
    2: rater(2)?.raterId ?? "",
  });

  function run(
    action: () => Promise<{ error?: string; data?: unknown }>,
    success?: (data: unknown) => string,
    confirmText?: string,
  ) {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        setError(result.error);
        return;
      }
      if (success) setNotice(success(result.data));
      router.refresh();
    });
  }

  const finalized = Boolean(session.finalizedAt);
  const closed = session.status === "closed";
  const stats = detail ? reliability(detail.pairs) : null;
  const conflicts = detail ? pendingConflicts(detail.pairs) : [];

  return (
    <li data-slot="admin-scoring-session" className="flex flex-col gap-4 py-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex flex-col">
          <span className="text-sm font-medium">
            {session.classCode} · {session.className}
          </span>
          <span className="text-xs text-muted-foreground">
            {PURPOSE_LABEL[session.purpose]} · Perangkat {session.form} ·{" "}
            {session.researchGroup
              ? GROUP_LABEL[session.researchGroup]
              : "Kelompok belum ditetapkan"}{" "}
            · {session.attempts} lembar
          </span>
        </span>
        <StatusBadge
          status={
            finalized ? "verified" : closed ? "in-progress" : "draft"
          }
        >
          {finalized ? "Final" : SESSION_STATUS_LABEL[session.status]}
        </StatusBadge>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {[1, 2].map((slot) => {
          const current = rater(slot);
          return (
            <div key={slot} className="flex flex-col gap-1.5">
              <span className="text-xs text-subtle">
                Penilai {slot}
                {slot === 1 ? " (semua lembar)" : " (lembar sampel)"}
                {current ? ` · ${current.submitted} terkirim` : ""}
              </span>
              <div className="flex gap-2">
                <select
                  aria-label={`Penilai ${slot}`}
                  className={`${selectClass} min-w-0 flex-1`}
                  value={choice[slot] ?? ""}
                  disabled={finalized || isPending}
                  onChange={(event) =>
                    setChoice((value) => ({
                      ...value,
                      [slot]: event.target.value,
                    }))
                  }
                >
                  <option value="">Pilih dosen</option>
                  {lecturers.map((lecturer) => (
                    <option key={lecturer.id} value={lecturer.id}>
                      {lecturer.name}
                    </option>
                  ))}
                </select>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={
                    finalized ||
                    isPending ||
                    !choice[slot] ||
                    choice[slot] === current?.raterId
                  }
                  onClick={() =>
                    run(() =>
                      assignRaterAction({
                        sessionId: session.id,
                        slot,
                        raterId: choice[slot],
                      }),
                    )
                  }
                >
                  Tetapkan
                </Button>
              </div>
            </div>
          );
        })}
      </div>

      {closed && !session.sampleDrawnAt && !finalized ? (
        <div className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1.5 text-xs text-subtle">
            Persentase sampel skor ganda
            <Input
              type="number"
              min={30}
              max={100}
              value={percent}
              onChange={(event) => setPercent(event.target.value)}
              className="h-9 w-24"
            />
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={isPending}
            onClick={() =>
              run(
                () => drawSampleAction({ sessionId: session.id, percent }),
                (data) => `${String(data)} lembar terundi untuk penilai 2.`,
                "Undian hanya dapat dilakukan sekali. Lanjutkan?",
              )
            }
          >
            Undi sampel
          </Button>
        </div>
      ) : null}

      {!closed ? (
        <p className="text-xs text-muted-foreground">
          Sampel dapat diundi setelah dosen pengampu menutup sesi.
        </p>
      ) : null}

      {session.sampleDrawnAt ? (
        <p className="font-mono text-xs text-subtle">
          Sampel {session.samplePercent}% · {session.sampled} lembar ·
          diundi {new Date(session.sampleDrawnAt).toLocaleString("id-ID")}
        </p>
      ) : null}

      {stats && stats.count > 0 ? (
        <details className="text-sm" open={!finalized}>
          <summary className="cursor-pointer">
            Reliabilitas antarpenilai ({stats.count} lembar berpasangan)
          </summary>
          <dl className="mt-3 grid grid-cols-2 gap-3 md:grid-cols-4">
            <div>
              <dt className="text-xs text-subtle">Kappa Cohen (semua butir)</dt>
              <dd className="font-mono">
                {formatNumber(stats.kappa)}
                {stats.kappa !== null ? ` · ${kappaLabel(stats.kappa)}` : ""}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-subtle">ICC(2,1) skor total</dt>
              <dd className="font-mono">
                {formatNumber(stats.icc)}
                {stats.icc !== null ? ` · ${iccLabel(stats.icc)}` : ""}
              </dd>
            </div>
          </dl>
          <table className="mt-3 w-full text-left text-xs">
            <thead className="text-subtle">
              <tr>
                <th className="py-1 font-normal">Butir</th>
                <th className="py-1 font-normal">Kappa</th>
                <th className="py-1 font-normal">Sepakat persis</th>
              </tr>
            </thead>
            <tbody className="font-mono">
              {stats.perItem.map((row) => (
                <tr key={row.item} className="border-t border-border">
                  <td className="py-1">{row.item}</td>
                  <td className="py-1">{formatNumber(row.kappa)}</td>
                  <td className="py-1">
                    {row.agreement === null
                      ? "–"
                      : `${Math.round(row.agreement * 100)}%`}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2 text-xs text-muted-foreground">
            Kappa ditafsirkan menurut Landis &amp; Koch (1977); ICC menurut Koo
            &amp; Li (2016). Dihitung dari skor butir setelah aturan kode K.
          </p>
        </details>
      ) : null}

      {conflicts.length > 0 && !finalized ? (
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium">
            Selisih butir lebih dari 1 ({conflicts.length})
          </p>
          <ul className="flex flex-col gap-2">
            {conflicts.map((conflict) => (
              <ConflictRow
                key={`${conflict.attemptId}-${conflict.item}`}
                conflict={conflict}
                disabled={isPending}
                onResolve={(score, method, reason) =>
                  run(() =>
                    resolveItemAction({
                      attemptId: conflict.attemptId,
                      item: conflict.item,
                      score,
                      method,
                      reason,
                    }),
                  )
                }
              />
            ))}
          </ul>
        </div>
      ) : null}

      {closed && !finalized ? (
        <div>
          <Button
            size="sm"
            disabled={isPending}
            onClick={() =>
              run(
                () => finalizeSessionAction(session.id),
                (data) => `${String(data)} skor mahasiswa difinalkan.`,
                "Finalkan skor sesi ini? Skor penilai 1 (atau hasil penyelesaian selisih) menjadi skor resmi dan sesi terkunci.",
              )
            }
          >
            Finalkan skor
          </Button>
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}
      {notice ? <p className="text-sm text-success">{notice}</p> : null}
    </li>
  );
}

function ConflictRow({
  conflict,
  disabled,
  onResolve,
}: {
  conflict: { sheetCode: string; item: number; one: number; two: number };
  disabled: boolean;
  onResolve: (
    score: number,
    method: "discussion" | "arbiter",
    reason: string,
  ) => void;
}) {
  const [score, setScore] = useState(String(conflict.one));
  const [method, setMethod] = useState<"discussion" | "arbiter">("discussion");
  const [reason, setReason] = useState("");

  return (
    <li className="flex flex-wrap items-center gap-2 text-sm">
      <span className="font-mono text-xs">
        {conflict.sheetCode} · butir {conflict.item} · P1={conflict.one} P2=
        {conflict.two}
      </span>
      <select
        aria-label="Skor kesepakatan"
        className={selectClass}
        value={score}
        onChange={(event) => setScore(event.target.value)}
      >
        {[0, 1, 2, 3, 4].map((value) => (
          <option key={value} value={value}>
            {value}
          </option>
        ))}
      </select>
      <select
        aria-label="Cara penyelesaian"
        className={selectClass}
        value={method}
        onChange={(event) =>
          setMethod(event.target.value as "discussion" | "arbiter")
        }
      >
        <option value="discussion">Diskusi</option>
        <option value="arbiter">Penilai ketiga</option>
      </select>
      <Input
        aria-label="Alasan"
        placeholder="Alasan singkat"
        className="h-9 min-w-48 flex-1"
        value={reason}
        onChange={(event) => setReason(event.target.value)}
      />
      <Button
        size="sm"
        variant="outline"
        disabled={disabled || reason.trim().length < 5}
        onClick={() => onResolve(Number(score), method, reason)}
      >
        Simpan
      </Button>
    </li>
  );
}
