/** @format */

import "server-only";

import { createClient } from "@/lib/supabase/server";

export interface GradebookColumn {
  key: string;
  title: string;
  kind: "Tugas" | "Ujian" | "PINTARA";
  max: number;
}

export interface GradebookRow {
  studentId: string;
  name: string;
  identifier: string;
  cells: Record<string, { score: number; by: "agen" | "dosen" } | undefined>;
  /** Rata-rata persentase dari kolom yang sudah bernilai. */
  average: number | null;
}

/** Daftar nilai satu kelas: mahasiswa × (tugas/ujian + aktivitas PINTARA). RLS: dosen kelas / admin. */
export async function getClassGradebook(classId: string): Promise<{ columns: GradebookColumn[]; rows: GradebookRow[] }> {
  const supabase = await createClient();
  const [{ data: enrollments }, { data: exams }, { data: activities }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("student_id, profiles!student_id(full_name, identifier)")
      .eq("class_id", classId)
      .eq("status", "active"),
    supabase.from("exams").select("id, title, kind, opens_at").eq("class_id", classId).neq("status", "archived").order("opens_at"),
    supabase
      .from("activities")
      .select("id, title, sequence, learning_stages!inner(sequence, learning_units!inner(title, modules!inner(class_id)))")
      .eq("learning_stages.learning_units.modules.class_id", classId)
      .is("deleted_at", null),
  ]);

  const examIds = (exams ?? []).map((e) => e.id);
  const activityIds = (activities ?? []).map((a) => a.id);
  const [{ data: questions }, { data: attempts }, mastery] = await Promise.all([
    examIds.length
      ? supabase.from("exam_questions").select("exam_id, points").in("exam_id", examIds)
      : Promise.resolve({ data: [] as { exam_id: string; points: number }[] }),
    examIds.length
      ? supabase
          .from("exam_attempts")
          .select("exam_id, student_id, objective_score, essay_scores, graded_by, submitted_at")
          .in("exam_id", examIds)
      : Promise.resolve({ data: [] as never[] }),
    (async () => {
      const out: { activity_id: string; student_id: string; score: number | null; evaluator_kind: string }[] = [];
      for (let i = 0; i < activityIds.length; i += 80) {
        const { data } = await supabase
          .from("mastery_results")
          .select("activity_id, student_id, score, evaluator_kind, decided_at")
          .eq("is_final", true)
          .in("activity_id", activityIds.slice(i, i + 80))
          .order("decided_at", { ascending: false });
        out.push(...(data ?? []));
      }
      return out;
    })(),
  ]);

  const max = new Map<string, number>();
  for (const q of questions ?? []) max.set(q.exam_id, (max.get(q.exam_id) ?? 0) + Number(q.points));

  const columns: GradebookColumn[] = [
    ...(exams ?? []).map((e) => ({
      key: `e:${e.id}`,
      title: e.title,
      kind: (e.kind === "ujian" ? "Ujian" : "Tugas") as GradebookColumn["kind"],
      max: max.get(e.id) ?? 0,
    })),
    ...(activities ?? [])
      .map((a) => {
        const stage = a.learning_stages as unknown as { sequence: number; learning_units: { title: string } };
        return { a, stage };
      })
      .sort((x, y) => x.stage.learning_units.title.localeCompare(y.stage.learning_units.title) || x.stage.sequence - y.stage.sequence)
      .map(({ a, stage }) => ({
        key: `a:${a.id}`,
        title: `${stage.learning_units.title} · ${a.title}`,
        kind: "PINTARA" as const,
        max: 100,
      })),
  ];

  const cells = new Map<string, { score: number; by: "agen" | "dosen" }>();
  for (const a of attempts ?? []) {
    if (!a.submitted_at || !a.graded_by) continue;
    const essay = Object.values((a.essay_scores ?? {}) as Record<string, number>).reduce((n, v) => n + Number(v || 0), 0);
    cells.set(`${a.student_id}|e:${a.exam_id}`, {
      score: Number(a.objective_score ?? 0) + essay,
      by: a.graded_by === "dosen" ? "dosen" : "agen",
    });
  }
  for (const m of mastery) {
    const key = `${m.student_id}|a:${m.activity_id}`;
    if (cells.has(key) || m.score === null) continue;
    cells.set(key, { score: Number(m.score), by: m.evaluator_kind === "lecturer" ? "dosen" : "agen" });
  }

  const rows: GradebookRow[] = (enrollments ?? [])
    .map((e) => {
      const p = e.profiles as unknown as { full_name: string; identifier: string };
      const row: GradebookRow = { studentId: e.student_id, name: p.full_name, identifier: p.identifier, cells: {}, average: null };
      let sum = 0;
      let n = 0;
      for (const c of columns) {
        const cell = cells.get(`${e.student_id}|${c.key}`);
        row.cells[c.key] = cell;
        if (cell && c.max > 0) {
          sum += (cell.score / c.max) * 100;
          n++;
        }
      }
      row.average = n ? sum / n : null;
      return row;
    })
    .sort((a, b) => a.name.localeCompare(b.name));

  // Kolom tanpa nilai sama sekali disembunyikan agar tabel tetap ringkas.
  const used = columns.filter((c) => rows.some((r) => r.cells[c.key]));
  return { columns: used, rows };
}
