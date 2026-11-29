/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { LocalDateTime } from "@/features/exams/components/exam-settings-form";
import { examPhase, PHASE_LABEL, QUESTION_KIND_LABEL } from "@/lib/exams/exams";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { attemptTotal, getExam, listExamAttempts, listExamQuestionsWithKeys } from "@/server/repositories/exams";

export const dynamic = "force-dynamic";

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2 align-top";

function fmt(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

export default async function AdminExamDetailPage({ params }: PageProps<"/app/admin/exams/[examId]">) {
  await requireAdminAccess();
  const { examId } = await params;
  const exam = await getExam(examId);
  if (!exam) notFound();
  const [classItem, questions, attempts] = await Promise.all([
    getClassDetail(exam.classId),
    listExamQuestionsWithKeys(examId),
    listExamAttempts(examId),
  ]);
  const maxPoints = questions.reduce((s, q) => s + q.points, 0);
  const essays = questions.filter((q) => q.kind === "uraian");

  return (
    <PageContainer>
      <Link href="/app/admin/exams" className="text-sm text-muted-foreground hover:underline">
        ← Tugas & ujian
      </Link>
      <PageHeader
        eyebrow={classItem ? `${classItem.name}` : "Kelas"}
        title={exam.title}
        description={`${exam.kind === "ujian" ? "Ujian" : "Tugas"} · ${exam.status === "published" ? PHASE_LABEL[examPhase(exam)] : exam.status} · ${exam.durationMinutes} menit · ${questions.length} soal (${maxPoints} poin). Tampilan hanya baca.`}
      />

      <div className="flex flex-col gap-10">
        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-h4 font-semibold">Nilai mahasiswa ({attempts.length})</h2>
          {attempts.length === 0 ? (
            <EmptyState description="Belum ada mahasiswa yang mengerjakan." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-border text-muted-foreground">
                  <tr>
                    <th className={TH}>Mahasiswa</th>
                    <th className={TH}>Dikumpulkan</th>
                    <th className={TH}>Pilihan ganda</th>
                    <th className={TH}>Uraian</th>
                    <th className={TH}>Total</th>
                    <th className={TH}>Dinilai</th>
                    <th className={TH}>Pelanggaran</th>
                  </tr>
                </thead>
                <tbody>
                  {attempts.map((a) => {
                    const total = attemptTotal(a);
                    return (
                      <tr key={a.id} className="border-b border-border last:border-b-0">
                        <td className={TD}>
                          {a.studentName}
                          <span className="block text-xs text-muted-foreground">{a.studentIdentifier}</span>
                        </td>
                        <td className={`${TD} text-xs`}>
                          {a.submittedAt ? <LocalDateTime iso={a.submittedAt} /> : "Sedang mengerjakan"}
                          {a.autoSubmitted ? <span className="block">otomatis (waktu habis)</span> : null}
                        </td>
                        <td className={`${TD} tabular-nums`}>{a.objectiveScore ?? "—"}</td>
                        <td className={TD}>
                          {essays.length === 0 ? (
                            "—"
                          ) : (
                            <details>
                              <summary className="cursor-pointer tabular-nums">
                                {fmt(Object.values(a.essayScores).reduce((s, v) => s + Number(v || 0), 0))}
                              </summary>
                              <div className="mt-2 flex w-[32rem] max-w-full flex-col gap-3">
                                {essays.map((q, i) => (
                                  <div key={q.id} className="flex flex-col gap-1 border-l-2 border-border pl-3">
                                    <p className="text-xs text-muted-foreground">
                                      Uraian {i + 1}: {q.prompt}
                                    </p>
                                    <p className="whitespace-pre-wrap">{a.answers[q.id] || "Tidak dijawab."}</p>
                                    <p className="text-xs">
                                      Skor {fmt(a.essayScores[q.id] ?? 0)} / {fmt(q.points)}
                                      {a.essayFeedback[q.id] ? ` · ${a.essayFeedback[q.id]}` : ""}
                                    </p>
                                  </div>
                                ))}
                              </div>
                            </details>
                          )}
                        </td>
                        <td className={`${TD} tabular-nums`}>
                          {a.submittedAt ? `${fmt(total)} / ${fmt(maxPoints)}` : "—"}
                        </td>
                        <td className={TD}>{a.gradedBy === "agen" ? "Agen" : a.gradedBy === "dosen" ? "Dosen" : "—"}</td>
                        <td className={`${TD} tabular-nums`}>{a.violations}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="font-heading text-h4 font-semibold">Soal dan kunci ({questions.length})</h2>
          {questions.length === 0 ? (
            <EmptyState description="Belum ada soal." />
          ) : (
            <ol className="flex flex-col gap-4">
              {questions.map((q) => (
                <li key={q.id} className="flex flex-col gap-1 border-b border-border pb-4 last:border-b-0">
                  <p className="text-xs text-muted-foreground">
                    {q.position}. {QUESTION_KIND_LABEL[q.kind]} · {fmt(q.points)} poin
                  </p>
                  <p className="whitespace-pre-wrap">{q.prompt}</p>
                  {q.kind === "pilihan_ganda" ? (
                    <ol className="list-[upper-alpha] pl-6 text-sm">
                      {q.options.map((o, i) => (
                        <li key={i} className={i === q.correctOption ? "font-semibold" : undefined}>
                          {o}
                          {i === q.correctOption ? " (kunci)" : ""}
                        </li>
                      ))}
                    </ol>
                  ) : null}
                  {q.guidance ? <p className="text-xs text-muted-foreground">Pedoman: {q.guidance}</p> : null}
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
    </PageContainer>
  );
}
