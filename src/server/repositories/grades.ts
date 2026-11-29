/** @format */

import "server-only";

import { createClient } from "@/lib/supabase/server";

export interface StudentGrade {
  key: string;
  title: string;
  context: string;
  kind: "Tugas" | "Ujian" | "PINTARA";
  score: number;
  max: number;
  gradedBy: "agen" | "dosen";
  at: string;
  href: string;
}

/** Nilai terbaru mahasiswa dari tugas/ujian dan aktivitas PINTARA (RLS: milik sendiri). */
export async function listStudentGrades(studentId: string, limit = 12): Promise<StudentGrade[]> {
  const supabase = await createClient();
  const [{ data: attempts }, { data: mastery }] = await Promise.all([
    supabase
      .from("exam_attempts")
      .select("id, exam_id, objective_score, essay_scores, graded_by, graded_at, submitted_at, exams(title, kind, class_id, classes(name))")
      .eq("student_id", studentId)
      .not("graded_by", "is", null)
      .order("submitted_at", { ascending: false })
      .limit(limit),
    supabase
      .from("mastery_results")
      .select(
        "activity_id, score, evaluator_kind, decided_at, activities(title, learning_stages(learning_units(id, title)))",
      )
      .eq("student_id", studentId)
      .eq("is_final", true)
      .not("score", "is", null)
      .order("decided_at", { ascending: false })
      .limit(limit * 3),
  ]);

  const examIds = [...new Set((attempts ?? []).map((a) => a.exam_id))];
  const max = new Map<string, number>();
  if (examIds.length) {
    const { data: questions } = await supabase.from("exam_questions").select("exam_id, points").in("exam_id", examIds);
    for (const q of questions ?? []) max.set(q.exam_id, (max.get(q.exam_id) ?? 0) + Number(q.points));
  }

  const grades: StudentGrade[] = [];
  for (const a of attempts ?? []) {
    const exam = a.exams as unknown as { title: string; kind: string; class_id: string; classes: { name: string } | null } | null;
    if (!exam) continue;
    const essay = Object.values((a.essay_scores ?? {}) as Record<string, number>).reduce((n, v) => n + Number(v || 0), 0);
    grades.push({
      key: `e:${a.id}`,
      title: exam.title,
      context: exam.classes?.name ?? "",
      kind: exam.kind === "ujian" ? "Ujian" : "Tugas",
      score: Number(a.objective_score ?? 0) + essay,
      max: max.get(a.exam_id) ?? 0,
      gradedBy: a.graded_by === "dosen" ? "dosen" : "agen",
      at: a.graded_at ?? a.submitted_at ?? "",
      href: `/app/student/classes/${exam.class_id}/exams/${a.exam_id}`,
    });
  }

  const seen = new Set<string>();
  for (const m of mastery ?? []) {
    if (seen.has(m.activity_id)) continue;
    seen.add(m.activity_id);
    const act = m.activities as unknown as {
      title: string;
      learning_stages: { learning_units: { id: string; title: string } | null } | null;
    } | null;
    const unit = act?.learning_stages?.learning_units;
    grades.push({
      key: `m:${m.activity_id}`,
      title: act?.title ?? "Aktivitas",
      context: unit?.title ?? "",
      kind: "PINTARA",
      score: Number(m.score),
      max: 100,
      gradedBy: m.evaluator_kind === "lecturer" ? "dosen" : "agen",
      at: m.decided_at,
      href: unit ? `/app/student/learn/${unit.id}` : "/app/student/progress",
    });
  }

  return grades.sort((x, y) => y.at.localeCompare(x.at)).slice(0, limit);
}
