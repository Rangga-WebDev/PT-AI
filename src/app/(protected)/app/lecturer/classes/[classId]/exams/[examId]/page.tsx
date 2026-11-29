/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { ClassShell } from "@/features/classes/components/class-shell";
import {
  AddQuestionForm,
  CloseExpiredButton,
  DeleteQuestionButton,
  EssayGradeForm,
  ExamStatusButton,
  GenerateQuestionsForm,
} from "@/features/exams/components/exam-editor";
import { ExamSettingsForm, LocalDateTime } from "@/features/exams/components/exam-settings-form";
import { lecturerClassNav } from "@/lib/classes/navigation";
import { examPhase, PHASE_LABEL, QUESTION_KIND_LABEL, suggestDuration, VIOLATION_LABEL, type ViolationKind } from "@/lib/exams/exams";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { autoGradeExam } from "@/server/exams/auto-grade";
import { getClassDetail } from "@/server/repositories/classes";
import {
  countViolationsByKind,
  getExam,
  listExamAttempts,
  listExamQuestionsWithKeys,
  listExtractedMaterials,
} from "@/server/repositories/exams";

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2";

// Pembuatan soal AI dapat memakan waktu lebih lama dari batas bawaan.
export const maxDuration = 60;

export default async function LecturerExamDetailPage({
  params,
}: PageProps<"/app/lecturer/classes/[classId]/exams/[examId]">) {
  const { classId, examId } = await params;
  const user = await requireLecturerOfClass(classId);
  // Agen pemeriksa menilai lembar terkumpul yang belum dinilai (mis. dikumpulkan otomatis karena waktu habis).
  await autoGradeExam(examId, user.id);
  const [classItem, exam] = await Promise.all([getClassDetail(classId), getExam(examId)]);
  if (!classItem || !exam || exam.classId !== classId) notFound();

  const [questions, attempts, materials, events] = await Promise.all([
    listExamQuestionsWithKeys(examId),
    listExamAttempts(examId),
    listExtractedMaterials(classId),
    countViolationsByKind(examId),
  ]);

  const phase = examPhase(exam);
  const counts = {
    pilihan_ganda: questions.filter((q) => q.kind === "pilihan_ganda").length,
    uraian: questions.filter((q) => q.kind === "uraian").length,
  };
  const maxPoints = questions.reduce((s, q) => s + q.points, 0);
  const essays = questions.filter((q) => q.kind === "uraian");

  return (
    <ClassShell classItem={classItem} items={lecturerClassNav(classId)} overviewHref={`/app/lecturer/classes/${classId}`}>
      <div className="flex flex-col gap-10">
        <header className="flex flex-col gap-2">
          <Link href={`/app/lecturer/classes/${classId}/exams`} className="text-sm text-muted-foreground hover:underline">
            ← Tugas dan ujian
          </Link>
          <h2 className="font-heading text-h3 font-semibold">{exam.title}</h2>
          <p className="text-sm text-muted-foreground">
            {exam.kind === "ujian" ? "Ujian" : "Tugas"} · {PHASE_LABEL[phase]} · <LocalDateTime iso={exam.opensAt} /> –{" "}
            <LocalDateTime iso={exam.closesAt} /> · {exam.durationMinutes} menit · potongan {exam.penaltyMinutes} menit tiap
            keluar halaman · {questions.length} soal ({maxPoints} poin)
          </p>
          <div className="flex flex-wrap gap-2">
            {exam.status !== "published" ? (
              <ExamStatusButton examId={exam.id} status="published" label="Terbitkan ke mahasiswa" />
            ) : (
              <ExamStatusButton examId={exam.id} status="draft" label="Tarik ke draf" />
            )}
            {exam.status !== "archived" ? <ExamStatusButton examId={exam.id} status="archived" label="Arsipkan" /> : null}
            {attempts.some((a) => !a.submittedAt) ? <CloseExpiredButton examId={exam.id} /> : null}
          </div>
          {questions.length > 0 && suggestDuration(counts) !== exam.durationMinutes ? (
            <p className="text-xs text-muted-foreground">
              Usulan waktu untuk {counts.pilihan_ganda} pilihan ganda dan {counts.uraian} uraian: {suggestDuration(counts)}{" "}
              menit.
            </p>
          ) : null}
        </header>

        {questions.length === 0 && attempts.length === 0 ? (
          <section
            aria-labelledby="soal-ai-utama"
            className="flex flex-col gap-4 rounded-xl border border-border p-5"
          >
            <h3 id="soal-ai-utama" className="font-heading text-h4 font-semibold">
              Langkah berikutnya: buat soal otomatis dari modul
            </h3>
            <p className="text-sm text-muted-foreground">
              Pilih modul yang sudah Anda unggah di Materi (Word, PowerPoint, atau PDF berteks), tentukan jumlah soal, lalu
              tekan tombol di bawah. AI menyusun soal pilihan ganda dan uraian beserta kuncinya, dicampur acak. Periksa
              hasilnya, lalu terbitkan.
            </p>
            <GenerateQuestionsForm examId={exam.id} materials={materials} />
          </section>
        ) : null}

        <section aria-labelledby="hasil" className="flex flex-col gap-3">
          <h3 id="hasil" className="font-heading text-h4 font-semibold">
            Hasil pengerjaan ({attempts.length})
          </h3>
          {attempts.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada mahasiswa yang memulai.</p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-border">
              <table className="w-full min-w-[50rem] text-sm">
                <thead className="bg-surface-active/60">
                  <tr>
                    <th scope="col" className={TH}>Mahasiswa</th>
                    <th scope="col" className={TH}>Status</th>
                    <th scope="col" className={TH}>Pelanggaran</th>
                    <th scope="col" className={TH}>Pilihan ganda</th>
                    <th scope="col" className={TH}>Uraian</th>
                    <th scope="col" className={TH}>Total / nilai</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((a) => {
                    const essayTotal = Object.values(a.essayScores).reduce((s, v) => s + v, 0);
                    const essayDone = essays.every((q) => a.essayScores[q.id] !== undefined);
                    const total = (a.objectiveScore ?? 0) + essayTotal;
                    const ev = events.get(a.id) ?? {};
                    return (
                      <tr key={a.id} className="border-t border-border align-top">
                        <td className={TD}>
                          {a.studentName}
                          <span className="block font-mono text-xs text-muted-foreground">{a.studentIdentifier}</span>
                        </td>
                        <td className={TD}>
                          {a.submittedAt ? (a.autoSubmitted ? "Dikumpulkan otomatis" : "Dikumpulkan") : "Mengerjakan"}
                        </td>
                        <td className={`${TD} ${a.violations ? "text-destructive" : ""}`}>
                          {a.violations}
                          {Object.keys(ev).length ? (
                            <span className="block text-xs text-muted-foreground">
                              {Object.entries(ev)
                                .map(([k, n]) => `${VIOLATION_LABEL[k as ViolationKind] ?? k} ${n}×`)
                                .join(", ")}
                            </span>
                          ) : null}
                        </td>
                        <td className={`${TD} font-mono`}>{a.objectiveScore ?? "—"}</td>
                        <td className={TD}>
                          {essays.length === 0 ? (
                            "—"
                          ) : a.submittedAt ? (
                            <details>
                              <summary className="cursor-pointer">
                                <span className="font-mono">{essayTotal}</span>
                                {essayDone ? "" : " · belum dinilai lengkap"}
                                {a.gradedBy === "agen" ? " · dinilai agen" : a.gradedBy === "dosen" ? " · dinilai dosen" : ""}
                              </summary>
                              <div className="mt-3 w-[36rem] max-w-full">
                                <EssayGradeForm
                                  examId={exam.id}
                                  attemptId={a.id}
                                  essays={essays.map((q) => ({
                                    id: q.id,
                                    position: q.position,
                                    prompt: q.prompt,
                                    guidance: q.guidance,
                                    points: q.points,
                                    answer: a.answers[q.id] ?? "",
                                    score: a.essayScores[q.id] ?? null,
                                    feedback: a.essayFeedback[q.id] ?? "",
                                  }))}
                                />
                              </div>
                            </details>
                          ) : (
                            "—"
                          )}
                        </td>
                        <td className={`${TD} font-mono`}>
                          {a.submittedAt ? `${total} / ${maxPoints} · ${maxPoints ? ((total / maxPoints) * 100).toFixed(1) : "0"}` : "—"}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section aria-labelledby="soal" className="flex flex-col gap-3">
          <h3 id="soal" className="font-heading text-h4 font-semibold">
            Soal ({questions.length})
          </h3>
          {questions.length === 0 ? (
            <p className="text-sm text-muted-foreground">Belum ada soal. Buat dengan AI dari modul atau tambahkan manual.</p>
          ) : (
            <ol className="flex flex-col">
              {questions.map((q) => (
                <li key={q.id} className="flex flex-col gap-2 border-b border-border py-4 last:border-b-0">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-sm">
                      <span className="mr-2 font-mono text-muted-foreground">{q.position}.</span>
                      {q.prompt}
                      <span className="ml-2 text-xs text-muted-foreground">
                        {QUESTION_KIND_LABEL[q.kind]} · {q.points} poin
                      </span>
                    </p>
                    {attempts.length === 0 ? <DeleteQuestionButton examId={exam.id} questionId={q.id} /> : null}
                  </div>
                  {q.kind === "pilihan_ganda" ? (
                    <ul className="flex flex-col gap-1 pl-6 text-sm">
                      {q.options.map((o, i) => (
                        <li key={i} className={i === q.correctOption ? "font-medium text-foreground" : "text-muted-foreground"}>
                          {String.fromCharCode(65 + i)}. {o} {i === q.correctOption ? "✓" : ""}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  {q.guidance ? <p className="pl-6 text-xs text-muted-foreground">{q.kind === "uraian" ? "Pedoman" : "Penjelasan"}: {q.guidance}</p> : null}
                </li>
              ))}
            </ol>
          )}
          {attempts.length > 0 ? (
            <p className="text-xs text-muted-foreground">Soal tidak dapat dihapus setelah ada mahasiswa yang mulai mengerjakan.</p>
          ) : null}
        </section>

        {attempts.length === 0 ? (
          <>
            {questions.length > 0 ? (
              <section aria-labelledby="soal-ai" className="flex flex-col gap-4 border-t border-border pt-8">
                <h3 id="soal-ai" className="font-heading text-h4 font-semibold">
                  Tambah soal lagi dari modul dengan AI
                </h3>
                <GenerateQuestionsForm examId={exam.id} materials={materials} />
              </section>
            ) : null}

            <section aria-labelledby="soal-manual" className="flex flex-col gap-4 border-t border-border pt-8">
              <h3 id="soal-manual" className="font-heading text-h4 font-semibold">
                Tambah soal manual (opsional)
              </h3>
              <AddQuestionForm examId={exam.id} />
            </section>
          </>
        ) : null}

        <section aria-labelledby="pengaturan" className="flex flex-col gap-4 border-t border-border pt-8">
          <h3 id="pengaturan" className="font-heading text-h4 font-semibold">
            Pengaturan sesi
          </h3>
          <ExamSettingsForm
            classId={classId}
            values={{
              examId: exam.id,
              title: exam.title,
              kind: exam.kind,
              instructions: exam.instructions,
              opensAt: exam.opensAt,
              closesAt: exam.closesAt,
              durationMinutes: exam.durationMinutes,
              penaltyMinutes: exam.penaltyMinutes,
            }}
          />
        </section>
      </div>
    </ClassShell>
  );
}
