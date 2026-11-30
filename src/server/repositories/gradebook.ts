/** @format */

import "server-only";

import { emptyGrade, examGrade, gradeSummary, preferMastery, validScore,
  type Gradebook, type GradebookColumn, type GradebookRow, type MasteryGrade } from "@/lib/grades/recap";
import { requireGradebookAccess } from "@/server/grades/access";
import { readAllRows } from "./paginated";

export type { GradebookColumn, GradebookRow } from "@/lib/grades/recap";

/** Daftar nilai satu kelas: mahasiswa × (tugas/ujian + aktivitas PINTARA). RLS: dosen kelas / admin. */
export async function getClassGradebook(
  classId: string,
  options: { allColumns?: boolean; studentId?: string } = {},
): Promise<Gradebook> {
  const { client: supabase, studentId } = await requireGradebookAccess(classId, options.studentId);
  const [enrollments, exams, activities] = await Promise.all([
    readAllRows((from, to) => {
      let query = supabase
      .from("enrollments")
      .select("student_id, profiles!student_id(full_name, identifier)")
      .eq("class_id", classId)
      .eq("status", "active");
      if (studentId) query = query.eq("student_id", studentId);
      return query.order("student_id").range(from, to);
    }, "gradebook.enrollments"),
    readAllRows((from, to) => supabase.from("exams").select("id, title, kind, status, opens_at")
      .eq("class_id", classId).order("opens_at").order("id").range(from, to), "gradebook.exams"),
    readAllRows((from, to) => supabase
      .from("activities")
      .select("id, title, status, sequence, learning_stages!inner(sequence, learning_units!inner(id, title, modules!inner(class_id)))")
      .eq("learning_stages.learning_units.modules.class_id", classId)
      .is("deleted_at", null).order("id").range(from, to), "gradebook.activities"),
  ]);

  // Semua query dibatasi kelas di server dan sesi pengguna, tanpa service role.
  const [questions, attempts, mastery, baselines] = await Promise.all([
    readAllRows((from, to) => supabase.from("exam_questions")
      .select("id, exam_id, kind, points, exams!inner(class_id)")
      .eq("exams.class_id", classId).order("id").range(from, to), "gradebook.questions"),
    readAllRows((from, to) => {
      let query = supabase.from("exam_attempts")
        .select("id, exam_id, student_id, objective_score, essay_scores, graded_by, graded_at, submitted_at, exams!inner(class_id)")
        .eq("exams.class_id", classId);
      if (studentId) query = query.eq("student_id", studentId);
      return query.order("id").range(from, to);
    }, "gradebook.examAttempts"),
    readAllRows((from, to) => {
      let query = supabase.from("mastery_results")
        .select("id, activity_id, student_id, score, evaluator_kind, decided_at, activities!inner(learning_stages!inner(learning_units!inner(modules!inner(class_id))))")
        .eq("is_final", true).eq("activities.learning_stages.learning_units.modules.class_id", classId);
      if (studentId) query = query.eq("student_id", studentId);
      return query.order("decided_at", { ascending: false }).order("id").range(from, to);
    }, "gradebook.mastery"),
    readAllRows((from, to) => {
      let query = supabase.from("attempts")
        .select("id, activity_id, student_id, submitted_at, activities!inner(learning_stages!inner(learning_units!inner(modules!inner(class_id))))")
        .eq("is_baseline", true).eq("activities.learning_stages.learning_units.modules.class_id", classId);
      if (studentId) query = query.eq("student_id", studentId);
      return query.order("id").range(from, to);
    }, "gradebook.baselines"),
  ]);

  const questionsByExam = new Map<string, typeof questions>();
  for (const q of questions) {
    const group = questionsByExam.get(q.exam_id) ?? [];
    group.push(q);
    questionsByExam.set(q.exam_id, group);
  }

  const columns: GradebookColumn[] = [
    ...exams.map((e) => ({
      key: `e:${e.id}`,
      title: e.title,
      kind: (e.kind === "ujian" ? "Ujian" : "Tugas") as GradebookColumn["kind"],
      // Mahasiswa belum bisa membaca soal sebelum mulai: maksimum tidak boleh dianggap nol.
      max: questionsByExam.has(e.id) ? questionsByExam.get(e.id)!.reduce((sum, q) => sum + Number(q.points), 0) : null,
      studentHref: `/app/student/classes/${classId}/exams/${e.id}`,
      lecturerHref: `/app/lecturer/classes/${classId}/exams/${e.id}`,
      archived: e.status === "archived",
    })),
    ...activities
      .map((a) => {
        const stage = a.learning_stages;
        return { a, stage };
      })
      .sort((x, y) => x.stage.learning_units.title.localeCompare(y.stage.learning_units.title) || x.stage.sequence - y.stage.sequence || x.a.sequence - y.a.sequence)
      .map(({ a, stage }) => ({
        key: `a:${a.id}`,
        title: `${stage.learning_units.title} · ${a.title}`,
        kind: "PINTARA" as const,
        max: 100,
        studentHref: `/app/student/learn/${stage.learning_units.id}`,
        lecturerHref: `/app/lecturer/classes/${classId}/builder/units/${stage.learning_units.id}`,
        archived: a.status === "archived",
      })),
  ];

  const cells = new Map<string, GradebookRow["cells"][string]>();
  for (const a of attempts) {
    cells.set(`${a.student_id}|e:${a.exam_id}`, examGrade(questionsByExam.get(a.exam_id) ?? [], {
      submittedAt: a.submitted_at, objectiveScore: a.objective_score,
      essayScores: a.essay_scores, gradedBy: a.graded_by, gradedAt: a.graded_at,
    }));
  }
  for (const b of baselines) {
    cells.set(`${b.student_id}|a:${b.activity_id}`, {
      ...emptyGrade("pending", b.submitted_at), reviewHref: `/app/lecturer/review/${b.id}`,
    });
  }
  const latest = new Map<string, MasteryGrade>();
  for (const m of mastery) {
    const key = `${m.student_id}|a:${m.activity_id}`;
    if (preferMastery(m, latest.get(key))) latest.set(key, m);
  }
  for (const [key, m] of latest) {
    const score = validScore(m.score, 100);
    cells.set(key, { ...(cells.get(key) ?? emptyGrade()), score, earned: score,
      by: m.evaluator_kind === "lecturer" ? "dosen" : "agen",
      status: score === null ? "pending" : "graded", gradedAt: m.decided_at });
  }

  const rows: GradebookRow[] = enrollments
    .map((e) => {
      const p = e.profiles as unknown as { full_name: string; identifier: string };
      const row: GradebookRow = { studentId: e.student_id, name: p.full_name, identifier: p.identifier, cells: {}, average: null };
      for (const c of columns) {
        row.cells[c.key] = cells.get(`${e.student_id}|${c.key}`) ?? emptyGrade();
      }
      row.average = gradeSummary(columns, row).average;
      return row;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  // Tugas tanpa nilai tetap tampil; mode ringkas hanya jika diminta secara eksplisit.
  if (options.allColumns !== false) return { columns, rows };
  const used = columns.filter((c) => rows.some((r) => r.cells[c.key]?.score != null));
  return { columns: used, rows };
}
