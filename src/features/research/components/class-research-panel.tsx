/** @format */

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  createSessionAction,
  setClassGroupAction,
  setSessionStatusAction,
} from "@/actions/research/sessions";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import {
  CT_TEST_FORMS,
  CT_TEST_TITLE,
} from "@/content/instruments/critical-thinking-test";
import {
  QUESTIONNAIRES,
  type QuestionnaireKey,
} from "@/content/instruments/questionnaires";
import {
  GROUP_LABEL,
  PURPOSE_LABEL,
  SESSION_STATUS_LABEL,
  type ClassOverview,
  type ClassSessionView,
  type ProgressStatus,
  type ResearchGroup,
} from "@/lib/research/instrument-types";

const selectClass =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const PROGRESS_LABEL: Record<ProgressStatus, string> = {
  not_started: "Belum mulai",
  in_progress: "Mengerjakan",
  submitted: "Selesai",
};

const STATUS_BADGE = {
  scheduled: "draft",
  open: "in-progress",
  closed: "verified",
} as const;

function useAction() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function run(action: () => Promise<{ error?: string }>, confirmText?: string) {
    if (confirmText && !window.confirm(confirmText)) return;
    setError(null);
    startTransition(async () => {
      const result = await action();
      if (result.error) {
        setError(result.error);
        return;
      }
      router.refresh();
    });
  }

  return { error, isPending, run };
}

function sessionTitle(session: ClassSessionView): string {
  if (session.kind === "ct_test") {
    const purpose = session.purpose ? PURPOSE_LABEL[session.purpose] : "Tes";
    return `${purpose} · ${CT_TEST_TITLE} (Perangkat ${session.form})`;
  }
  return session.instrumentKey
    ? QUESTIONNAIRES[session.instrumentKey].title
    : "Angket";
}

export function ClassResearchPanel({
  classId,
  overview,
}: {
  classId: string;
  overview: ClassOverview;
}) {
  const { error, isPending, run } = useAction();
  const [group, setGroup] = useState<ResearchGroup | "">(
    overview.researchGroup ?? "",
  );

  const hasSession = (predicate: (s: ClassSessionView) => boolean) =>
    overview.sessions.some(predicate);
  const groupLocked = overview.sessions.some((s) => s.status !== "scheduled");

  const creatable: { label: string; input: Record<string, string> }[] = [];
  for (const purpose of ["pretest", "posttest"] as const) {
    if (!hasSession((s) => s.kind === "ct_test" && s.purpose === purpose)) {
      const form = purpose === "pretest" ? "A" : "B";
      creatable.push({
        label: `${PURPOSE_LABEL[purpose]} (Perangkat ${form})`,
        input: { kind: "ct_test", purpose },
      });
    }
  }
  for (const key of Object.keys(QUESTIONNAIRES) as QuestionnaireKey[]) {
    const questionnaire = QUESTIONNAIRES[key];
    if (
      questionnaire.audience === "experiment" &&
      overview.researchGroup === "control"
    ) {
      continue;
    }
    if (!hasSession((s) => s.instrumentKey === key)) {
      creatable.push({
        label: questionnaire.shortTitle,
        input: { kind: "questionnaire", instrumentKey: key },
      });
    }
  }

  return (
    <div data-slot="class-research-panel" className="flex flex-col gap-8">
      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Kelompok penelitian</h2>
        <p className="max-w-prose text-sm text-muted-foreground">
          Kelompok wajib ditetapkan sebelum sesi pertama dibuka dan terkunci
          sesudahnya. Penilai tidak pernah melihat kelompok ini.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Kelompok penelitian"
            className={selectClass}
            value={group}
            disabled={groupLocked || isPending}
            onChange={(event) =>
              setGroup(event.target.value as ResearchGroup | "")
            }
          >
            <option value="">Belum ditetapkan</option>
            <option value="experiment">{GROUP_LABEL.experiment}</option>
            <option value="control">{GROUP_LABEL.control}</option>
          </select>
          <Button
            variant="outline"
            disabled={
              groupLocked ||
              isPending ||
              group === "" ||
              group === overview.researchGroup
            }
            onClick={() =>
              run(() => setClassGroupAction({ classId, group }))
            }
          >
            Simpan kelompok
          </Button>
          {groupLocked ? (
            <span className="text-xs text-subtle">
              Terkunci karena sesi sudah dibuka.
            </span>
          ) : null}
        </div>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Siapkan sesi</h2>
        {creatable.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            Semua sesi untuk kelas ini sudah dibuat.
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {creatable.map((item) => (
              <Button
                key={item.label}
                variant="outline"
                disabled={isPending}
                onClick={() =>
                  run(() => createSessionAction({ classId, ...item.input }))
                }
              >
                + {item.label}
              </Button>
            ))}
          </div>
        )}
      </section>

      {error ? (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <section className="flex flex-col gap-3">
        <h2 className="text-sm font-medium">Sesi kelas ini</h2>
        {overview.sessions.length === 0 ? (
          <p className="text-sm text-muted-foreground">Belum ada sesi.</p>
        ) : (
          <ul className="flex flex-col divide-y divide-border border-y border-border">
            {overview.sessions.map((session) => (
              <SessionRow
                key={session.id}
                classId={classId}
                session={session}
                disabled={isPending}
                run={run}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

function SessionRow({
  classId,
  session,
  disabled,
  run,
}: {
  classId: string;
  session: ClassSessionView;
  disabled: boolean;
  run: (action: () => Promise<{ error?: string }>, confirmText?: string) => void;
}) {
  const counts = { not_started: 0, in_progress: 0, submitted: 0 };
  for (const student of session.students) counts[student.status] += 1;

  return (
    <li data-slot="research-session" className="flex flex-col gap-3 py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-sm font-medium">{sessionTitle(session)}</span>
        <StatusBadge status={STATUS_BADGE[session.status]}>
          {SESSION_STATUS_LABEL[session.status]}
        </StatusBadge>
      </div>

      {session.kind === "ct_test" && session.form ? (
        <p className="text-xs text-muted-foreground">
          {CT_TEST_FORMS[session.form].usage} · {session.durationMinutes} menit
          per mahasiswa sejak menekan Mulai.
          {session.finalizedAt ? " Skor sudah difinalkan." : ""}
        </p>
      ) : null}

      <p className="font-mono text-xs text-subtle">
        {counts.submitted} selesai · {counts.in_progress} mengerjakan ·{" "}
        {counts.not_started} belum mulai
      </p>

      <div className="flex flex-wrap gap-2">
        {session.status === "scheduled" ? (
          <Button
            disabled={disabled}
            onClick={() =>
              run(
                () =>
                  setSessionStatusAction({
                    classId,
                    sessionId: session.id,
                    status: "open",
                  }),
                "Buka sesi sekarang? Mahasiswa dapat langsung mulai, dan kelompok kelas akan terkunci.",
              )
            }
          >
            Buka sesi
          </Button>
        ) : null}
        {session.status === "open" ? (
          <Button
            variant="outline"
            disabled={disabled}
            onClick={() =>
              run(
                () =>
                  setSessionStatusAction({
                    classId,
                    sessionId: session.id,
                    status: "closed",
                  }),
                "Tutup sesi? Jawaban yang belum dikumpulkan ikut terkunci dan sesi tidak dapat dibuka lagi.",
              )
            }
          >
            Tutup sesi
          </Button>
        ) : null}
      </div>

      {session.students.length > 0 ? (
        <details className="text-sm">
          <summary className="cursor-pointer text-muted-foreground">
            Progres per mahasiswa
          </summary>
          <ul className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2">
            {session.students.map((student, index) => (
              <li
                key={`${student.name}-${index}`}
                className="flex justify-between gap-3"
              >
                <span>{student.name}</span>
                <span
                  className={
                    student.status === "submitted"
                      ? "text-success"
                      : student.status === "in_progress"
                        ? "text-info"
                        : "text-subtle"
                  }
                >
                  {PROGRESS_LABEL[student.status]}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      {session.kind === "questionnaire" && session.instrumentKey ? (
        <QuestionnaireSummary
          instrumentKey={session.instrumentKey}
          averages={session.itemAverages ?? {}}
          responseCount={session.responseCount}
        />
      ) : null}
    </li>
  );
}

function QuestionnaireSummary({
  instrumentKey,
  averages,
  responseCount,
}: {
  instrumentKey: QuestionnaireKey;
  averages: Record<string, number>;
  responseCount: number;
}) {
  if (responseCount === 0) return null;
  const questionnaire = QUESTIONNAIRES[instrumentKey];

  // Butir negatif dibalik (5 − rerata) agar semua rerata searah.
  const rows = questionnaire.aspects.flatMap((aspect) =>
    aspect.items.map((item) => {
      const raw = averages[item.code];
      const value =
        raw === undefined ? null : item.reversed ? 5 - Number(raw) : Number(raw);
      return { ...item, value };
    }),
  );
  const values = rows
    .map((row) => row.value)
    .filter((value): value is number => value !== null);
  const overall =
    values.length > 0
      ? values.reduce((sum, value) => sum + value, 0) / values.length
      : null;

  return (
    <details className="text-sm">
      <summary className="cursor-pointer text-muted-foreground">
        Rerata per butir ({responseCount} responden
        {overall !== null ? ` · rerata keseluruhan ${overall.toFixed(2)}` : ""})
      </summary>
      <table className="mt-2 w-full text-left text-sm">
        <thead className="text-xs text-subtle">
          <tr>
            <th className="py-1 pr-3 font-normal">Kode</th>
            <th className="py-1 pr-3 font-normal">Pernyataan</th>
            <th className="py-1 font-normal">Rerata</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.code} className="border-t border-border align-top">
              <td className="py-1 pr-3 font-mono text-xs">{row.code}</td>
              <td className="py-1 pr-3">
                {row.text}
                {row.reversed ? (
                  <span className="ml-1 text-xs text-subtle">(dibalik)</span>
                ) : null}
              </td>
              <td className="py-1 font-mono text-xs">
                {row.value === null ? "–" : row.value.toFixed(2)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
