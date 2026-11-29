/** @format */

import "server-only";

import { CONCLUSION_LABEL, meanScore, type Conclusion, type Scores } from "@/lib/research/expert-validation";
import { scoreSheet, type SheetMarks } from "@/lib/research/critical-thinking-test";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

export interface StudentTestRecap {
  studentName: string;
  identifier: string;
  className: string;
  group: string;
  testSet: string;
  sheetCode: string;
  submittedAt: string | null;
  rater1: { score: number; grade: number; rater: string; account: string } | null;
  rater2: { score: number; grade: number; rater: string; account: string } | null;
  finalGrade: number | null;
}

export interface ValidatorRecap {
  validatorName: string;
  position: string;
  institution: string;
  sheet: string;
  validatedOn: string;
  mean: number | null;
  conclusion: string;
  suggestions: string;
  enteredBy: string;
  enteredById: string;
}

/**
 * Rekap Instrumen 1 dan 3 dengan identitas pengisi. Khusus admin: menggabungkan
 * kode lembar (yang buta bagi penilai) dengan data mahasiswa.
 */
export async function getResearchRecap(): Promise<{
  openSet: "A" | "B" | "AB" | null;
  students: StudentTestRecap[];
  validators: ValidatorRecap[];
}> {
  await requireRoleOrThrow("admin");
  const supabase = await createClient();
  const [{ data: status }, { data: respondents }, { data: scores }, { data: validations }] = await Promise.all([
    supabase.from("ct_test_status").select("open_set").maybeSingle(),
    supabase
      .from("ct_respondents")
      .select("sheet_code, test_set, study_group, submitted_at, profiles!ct_respondents_student_id_fkey(full_name, identifier), classes(name, code)")
      .order("test_set")
      .order("sheet_code"),
    supabase.from("ct_test_scores").select("test_set, sheet_code, study_group, rater_no, rater_name, marks, created_by, profiles!ct_test_scores_created_by_fkey(full_name, identifier)"),
    supabase
      .from("expert_validations")
      .select("sheet, validator_name, expertise, institution, validated_on, scores, suggestions, conclusion, created_by, profiles!expert_validations_created_by_fkey(full_name, identifier)")
      .order("sheet")
      .order("validated_on"),
  ]);

  const scoreKey = (set: string, code: string, no: number) => `${set}|${code.toUpperCase()}|${no}`;
  const byKey = new Map<string, { score: number; grade: number; rater: string; account: string }>();
  for (const s of scores ?? []) {
    const r = scoreSheet(s.marks as unknown as SheetMarks);
    const p = s.profiles as unknown as { full_name: string; identifier: string } | null;
    byKey.set(scoreKey(s.test_set, s.sheet_code, s.rater_no), {
      score: r.total,
      grade: r.grade,
      rater: s.rater_name,
      account: p ? `${p.full_name} (${p.identifier})` : "",
    });
  }

  const students: StudentTestRecap[] = (respondents ?? []).map((r) => {
    const p = r.profiles as unknown as { full_name: string; identifier: string } | null;
    const c = r.classes as unknown as { name: string; code: string } | null;
    const rater1 = byKey.get(scoreKey(r.test_set, r.sheet_code, 1)) ?? null;
    const rater2 = byKey.get(scoreKey(r.test_set, r.sheet_code, 2)) ?? null;
    const graded = [rater1, rater2].filter(Boolean) as { grade: number }[];
    return {
      studentName: p?.full_name ?? "—",
      identifier: p?.identifier ?? "",
      className: c ? `${c.name} (${c.code})` : "—",
      group: r.study_group ?? "—",
      testSet: r.test_set,
      sheetCode: r.sheet_code,
      submittedAt: r.submitted_at,
      rater1,
      rater2,
      finalGrade: graded.length ? graded.reduce((n, g) => n + g.grade, 0) / graded.length : null,
    };
  });

  const validators: ValidatorRecap[] = (validations ?? []).map((v) => {
    const p = v.profiles as unknown as { full_name: string; identifier: string } | null;
    const sc = v.scores as unknown as Scores;
    return {
      validatorName: v.validator_name,
      position: v.expertise,
      institution: v.institution,
      sheet: v.sheet,
      validatedOn: v.validated_on,
      mean: meanScore(sc),
      conclusion: CONCLUSION_LABEL[v.conclusion as Conclusion] ?? v.conclusion,
      suggestions: v.suggestions,
      enteredBy: p ? `${p.full_name} (${p.identifier})` : "",
      enteredById: v.created_by,
    };
  });

  return { openSet: (status?.open_set as "A" | "B" | "AB" | null) ?? null, students, validators };
}

/** Lembar milik mahasiswa yang sedang masuk (identitasnya sendiri). */
export async function getOwnCtSheets(studentId: string) {
  const supabase = await createClient();
  const [{ data: status }, { data: sheets }] = await Promise.all([
    supabase.from("ct_test_status").select("open_set").maybeSingle(),
    supabase
      .from("ct_respondents")
      .select("id, sheet_code, test_set, answers, submitted_at")
      .eq("student_id", studentId)
      .order("created_at"),
  ]);
  return {
    openSet: (status?.open_set as "A" | "B" | "AB" | null) ?? null,
    sheets: (sheets ?? []).map((s) => ({
      id: s.id,
      sheetCode: s.sheet_code,
      testSet: s.test_set as "A" | "B",
      answers: (s.answers ?? {}) as Record<string, string>,
      submittedAt: s.submitted_at,
    })),
  };
}

/** Kode lembar terkumpul untuk penilai (tanpa identitas). */
export async function listSubmittedSheetCodes(): Promise<{ sheetCode: string; testSet: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("ct_sheet_codes");
  return (data ?? []).map((r) => ({ sheetCode: r.sheet_code, testSet: r.test_set }));
}
