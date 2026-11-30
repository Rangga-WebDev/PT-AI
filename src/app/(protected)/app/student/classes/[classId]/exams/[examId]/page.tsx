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
import { examGrade, formatGrade, gradePercent, GRADE_STATUS_LABEL } from "@/lib/grades/recap";
import { requireClassAccess } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { autoGradeExam } from "@/server/exams/auto-grade";
import { getExam, getOwnAttempt, listExamQuestions } from "@/server/repositories/exams";

export const dynamic = "force-dynamic";

function isPast(iso: string): boolean {
  return Date.parse(iso) <= Date.now();
}

function formatScore(n: number): string {
  return formatGrade(n);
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
  const grade = examGrade(questions, attempt);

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
            <Link href={`/app/student/classes/${classId}/grades`} className="text-sm underline underline-offset-4">Lihat rekap nilai semua tugas</Link>
            {grade.earned !== null ? (
              <div className="mt-4 flex flex-col gap-4">
                <p className="flex items-baseline gap-3">
                  <span className="font-heading text-h2 font-semibold tabular-nums">
                    {formatGrade(grade.score ?? grade.earned)}
                  </span>
                  <span className="text-muted-foreground">
                    dari {formatScore(maxScore)}
                    {grade.score !== null ? ` · nilai ${formatGrade(gradePercent(grade.score, maxScore))} / 100` : " · poin sementara"}
                  </span>
                </p>
                <p className="text-sm text-muted-foreground">
                  {user.fullName} memperoleh {formatGrade(grade.score ?? grade.earned)} poin pada {exam.kind === "ujian" ? "ujian" : "tugas"} “{exam.title}”.{" "}
                  {grade.score === null ? "Penilaian belum lengkap; ini bukan nilai akhir tugas. " : ""}
                  {grade.by === "agen" ? "Perkiraan agen; dosen dapat meninjau dan mengubahnya."
                    : grade.by === "dosen" ? "Dinilai dosen." : "Pilihan ganda dinilai otomatis."}
                </p>
                <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 border-t border-border pt-4 text-sm">
                  <dt className="text-muted-foreground">Pilihan ganda</dt>
                  <dd className="tabular-nums">{formatGrade(attempt.objectiveScore)}</dd>
                  {essays.map((q, i) => (
                    <Fragment key={q.id}>
                      <dt className="text-muted-foreground">Uraian {i + 1}</dt>
                      <dd className="flex flex-col gap-1">
                        <span className="tabular-nums">
                          {formatGrade(attempt.essayScores[q.id])} / {formatScore(q.points)}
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
              <p className="text-sm text-muted-foreground">{GRADE_STATUS_LABEL[grade.status]}</p>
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
