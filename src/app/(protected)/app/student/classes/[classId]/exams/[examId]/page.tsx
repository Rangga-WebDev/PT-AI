/** @format */

import Link from "next/link";
import { Fragment } from "react";
import { notFound } from "next/navigation";

import { saveExam } from "@/actions/learning/exams";
import { ClassShell } from "@/features/classes/components/class-shell";
import { ExamRunner, ExamStart } from "@/features/exams/components/exam-runner";
import { LocalDateTime } from "@/features/exams/components/exam-settings-form";
import { studentClassNav } from "@/lib/classes/navigation";
import { examPhase, PHASE_LABEL } from "@/lib/exams/exams";
import { requireClassAccess } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { autoGradeExam } from "@/server/exams/auto-grade";
import { attemptTotal, getExam, getOwnAttempt, listExamQuestions } from "@/server/repositories/exams";

export const dynamic = "force-dynamic";

function isPast(iso: string): boolean {
  return Date.parse(iso) <= Date.now();
}

function formatScore(n: number): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function nowIso(): string {
  return new Date().toISOString();
}

export default async function StudentExamPage({ params }: PageProps<"/app/student/classes/[classId]/exams/[examId]">) {
  const { classId, examId } = await params;
  const user = await requireClassAccess(classId);
  const [classItem, exam] = await Promise.all([getClassDetail(classId), getExam(examId)]);
  if (!classItem || !exam || exam.classId !== classId) notFound();

  let attempt = await getOwnAttempt(examId, user.id);
  // Lembar yang sudah lewat waktu dikumpulkan server saat diminta ulang.
  if (attempt && !attempt.submittedAt && isPast(attempt.deadlineAt)) {
    await saveExam(attempt.id, attempt.answers);
    attempt = await getOwnAttempt(examId, user.id);
  }
  // Agen pemeriksa menilai lembar yang sudah terkumpul tetapi belum dinilai.
  if (attempt?.submittedAt && !attempt.gradedBy) {
    await autoGradeExam(examId, user.id, attempt.id);
    attempt = await getOwnAttempt(examId, user.id);
  }
  const phase = examPhase(exam);
  const questions = attempt ? await listExamQuestions(examId) : [];
  const maxScore = questions.reduce((n, q) => n + q.points, 0);
  const essays = questions.filter((q) => q.kind === "uraian");

  return (
    <ClassShell classItem={classItem} items={studentClassNav(classId)} overviewHref={`/app/student/classes/${classId}`}>
      <div className="flex flex-col gap-6">
        <header className="flex flex-col gap-2">
          <Link href={`/app/student/classes/${classId}/exams`} className="text-sm text-muted-foreground hover:underline">
            ← Tugas dan ujian
          </Link>
          <h2 className="font-heading text-h3 font-semibold">{exam.title}</h2>
          <p className="text-sm text-muted-foreground">
            {exam.kind === "ujian" ? "Ujian" : "Tugas"} · {exam.questionCount} soal · {exam.durationMinutes} menit · Sesi{" "}
            <LocalDateTime iso={exam.opensAt} /> – <LocalDateTime iso={exam.closesAt} />
          </p>
          {exam.instructions ? <p className="whitespace-pre-wrap text-sm">{exam.instructions}</p> : null}
        </header>

        {attempt?.submittedAt ? (
          <div className="flex flex-col gap-2 border-t border-border pt-6">
            <p className="font-medium">
              {attempt.autoSubmitted ? "Jawaban dikumpulkan otomatis karena waktu habis." : "Jawaban sudah dikumpulkan."}
            </p>
            <p className="text-sm text-muted-foreground">
              Dikumpulkan <LocalDateTime iso={attempt.submittedAt} /> · pelanggaran tercatat: {attempt.violations}.
            </p>
            {attempt.gradedBy ? (
              <div className="mt-4 flex flex-col gap-4">
                <p className="flex items-baseline gap-3">
                  <span className="font-heading text-h2 font-semibold tabular-nums">
                    {formatScore(attemptTotal(attempt))}
                  </span>
                  <span className="text-muted-foreground">
                    dari {formatScore(maxScore)}
                    {maxScore ? ` · ${formatScore((attemptTotal(attempt) / maxScore) * 100)}` : ""}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {user.fullName ? `${user.fullName} mendapatkan nilai ` : "Nilai Anda "}
                  {formatScore(attemptTotal(attempt))} pada {exam.kind === "ujian" ? "ujian" : "tugas"} “{exam.title}”.{" "}
                  {attempt.gradedBy === "agen"
                    ? "Dinilai otomatis oleh agen pemeriksa; dosen dapat meninjau dan mengubahnya."
                    : "Nilai sudah ditinjau dosen."}
                </p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-border pt-4 text-sm">
                  <dt className="text-muted-foreground">Pilihan ganda</dt>
                  <dd className="tabular-nums">{formatScore(attempt.objectiveScore ?? 0)}</dd>
                  {essays.map((q, i) => (
                    <Fragment key={q.id}>
                      <dt className="text-muted-foreground">Uraian {i + 1}</dt>
                      <dd className="flex flex-col gap-1">
                        <span className="tabular-nums">
                          {formatScore(attempt.essayScores[q.id] ?? 0)} / {formatScore(q.points)}
                        </span>
                        {attempt.essayFeedback[q.id] ? (
                          <span className="text-muted-foreground">{attempt.essayFeedback[q.id]}</span>
                        ) : null}
                      </dd>
                    </Fragment>
                  ))}
                </dl>
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">Nilai sedang diproses.</p>
            )}
          </div>
        ) : attempt ? (
          <ExamRunner
            attemptId={attempt.id}
            initialState={{
              attemptId: attempt.id,
              deadlineAt: attempt.deadlineAt,
              submittedAt: null,
              autoSubmitted: false,
              violations: attempt.violations,
              serverNow: nowIso(),
            }}
            questions={questions}
            initialAnswers={attempt.answers}
            penaltyMinutes={exam.penaltyMinutes}
          />
        ) : phase === "berlangsung" ? (
          <ExamStart
            examId={exam.id}
            durationMinutes={exam.durationMinutes}
            penaltyMinutes={exam.penaltyMinutes}
            canStart
          />
        ) : (
          <p className="border-t border-border pt-6 text-sm text-muted-foreground">
            {phase === "belum_dibuka" ? "Sesi belum dibuka." : `Sesi ${PHASE_LABEL[phase].toLowerCase()}.`}
          </p>
        )}
      </div>
    </ClassShell>
  );
}
