/** @format */

import "server-only";

import { AuthorizationError, toDatabaseError } from "@/lib/errors";
import { CONCLUSION_LABEL, meanScore, type Conclusion, type Scores } from "@/lib/research/expert-validation";
import { ITEMS, scoreSheet, type SheetMarks, type TestSet } from "@/lib/research/critical-thinking-test";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { readAllRows } from "./paginated";

export interface RaterRecap {
  id: string;
  score: number;
  grade: number;
  rater: string;
  account: string;
  accountId: string;
  note: string;
  marks: SheetMarks;
  itemScores: Record<number, number>;
  kCodes: number[];
}

export interface StudentTestRecap {
  id: string;
  studentId: string;
  studentName: string;
  identifier: string;
  accountUniversity: string | null;
  accountUniversityId: string | null;
  universitySource: "account";
  studyProgram: string | null;
  faculty: string | null;
  academicSource: "profile";
  className: string;
  group: string;
  testSet: TestSet;
  sheetCode: string;
  submittedAt: string | null;
  answers: Record<string, string>;
  rater1: RaterRecap | null;
  rater2: RaterRecap | null;
  finalGrade: number | null;
}

export interface ValidatorRecap {
  id: string;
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
  scores: Scores;
}

export interface ResearchRecap {
  openSet: "A" | "B" | "AB" | null;
  students: StudentTestRecap[];
  validators: ValidatorRecap[];
}

/**
 * Rekap Instrumen 1 dan 3 dengan identitas pengisi. Khusus admin: menggabungkan
 * kode lembar (yang buta bagi penilai) dengan data mahasiswa.
 */
export async function getResearchRecap(): Promise<ResearchRecap> {
  const admin = await requireRoleOrThrow("admin");
  if (!admin.organizationId || admin.mustChangePassword) throw new AuthorizationError();
  const organizationId = admin.organizationId;
  const supabase = await createClient();
  // Sesi pengguna + RLS, dengan tenant eksplisit pada SETIAP halaman query.
  // Ukuran 500 pada readAllRows berada di bawah max_rows PostgREST (1000).
  const [statusResult, respondents, scores, validations] = await Promise.all([
    supabase.from("ct_test_status").select("open_set").eq("organization_id", organizationId).maybeSingle(),
    readAllRows((from, to) => supabase
      .from("ct_respondents")
      .select("id, student_id, sheet_code, test_set, study_group, submitted_at, answers, profiles!ct_respondents_student_id_fkey(full_name, identifier, organization_id, organizations(id, name), study_programs(name, faculties(name, organization_id))), classes(name, code)")
      .eq("organization_id", organizationId)
      .not("submitted_at", "is", null)
      .order("test_set")
      .order("sheet_code")
      .order("id").range(from, to), "researchRecap.respondents"),
    readAllRows((from, to) => supabase.from("ct_test_scores")
      .select("id, test_set, sheet_code, rater_no, rater_name, marks, note, created_by, profiles!ct_test_scores_created_by_fkey(full_name, identifier)")
      .eq("organization_id", organizationId)
      .order("id").range(from, to), "researchRecap.scores"),
    readAllRows((from, to) => supabase
      .from("expert_validations")
      .select("id, sheet, validator_name, expertise, institution, validated_on, scores, suggestions, conclusion, created_by, profiles!expert_validations_created_by_fkey(full_name, identifier)")
      .eq("organization_id", organizationId)
      .order("sheet")
      .order("validated_on")
      .order("id").range(from, to), "researchRecap.validations"),
  ]);
  if (statusResult.error) throw toDatabaseError(statusResult.error, "researchRecap.status");
  const status = statusResult.data;

  const scoreKey = (set: string, code: string, no: number) => `${set}|${code.toUpperCase()}|${no}`;
  const byKey = new Map<string, RaterRecap>();
  for (const s of scores) {
    const marks = s.marks as unknown as SheetMarks;
    const r = scoreSheet(marks);
    const p = s.profiles;
    byKey.set(scoreKey(s.test_set, s.sheet_code, s.rater_no), {
      id: s.id,
      score: r.total,
      grade: r.grade,
      rater: s.rater_name,
      account: p ? `${p.full_name} (${p.identifier})` : "",
      accountId: s.created_by,
      note: s.note,
      marks,
      itemScores: r.items,
      kCodes: r.kCodes,
    });
  }

  const students: StudentTestRecap[] = respondents.map((r) => {
    if (r.test_set !== "A" && r.test_set !== "B") throw new Error("Perangkat tes tidak dikenal.");
    const p = r.profiles?.organization_id === organizationId ? r.profiles : null;
    const program = p?.study_programs?.faculties?.organization_id === organizationId ? p.study_programs : null;
    const c = r.classes;
    const rater1 = byKey.get(scoreKey(r.test_set, r.sheet_code, 1)) ?? null;
    const rater2 = byKey.get(scoreKey(r.test_set, r.sheet_code, 2)) ?? null;
    const answers = (r.answers ?? {}) as Record<string, string>;
    return {
      id: r.id,
      studentId: r.student_id,
      studentName: p?.full_name ?? "—",
      identifier: p?.identifier ?? "",
      accountUniversity: p?.organizations?.name ?? null,
      accountUniversityId: p?.organizations?.id ?? null,
      universitySource: "account",
      studyProgram: program?.name ?? null,
      faculty: program?.faculties?.name ?? null,
      academicSource: "profile",
      className: c ? `${c.name} (${c.code})` : "—",
      group: r.study_group ?? "—",
      testSet: r.test_set,
      sheetCode: r.sheet_code,
      submittedAt: r.submitted_at,
      answers: Object.fromEntries(ITEMS.map((item) => [String(item.no), answers[String(item.no)] ?? ""])),
      rater1,
      rater2,
      // Instrumen 1v2: penilai 1 primer; penilai 2 hanya untuk reliabilitas.
      // Tidak ada fallback, rerata otomatis, atau nilai adjudikasi rekaan.
      finalGrade: rater1?.grade ?? null,
    };
  });

  const validators: ValidatorRecap[] = validations.map((v) => {
    const p = v.profiles;
    const sc = v.scores as unknown as Scores;
    return {
      id: v.id,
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
      scores: sc,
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

/** Skor primer lembar milik mahasiswa yang sedang masuk; kosong bila belum dinilai. */
export async function getOwnCtScores(): Promise<{ sheetCode: string; testSet: TestSet; rater: string; total: number; grade: number; scoredAt: string }[]> {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("ct_own_scores");
  if (error) throw toDatabaseError(error, "researchRecap.ownScores");
  return (data ?? []).map((r) => {
    const scored = scoreSheet(r.marks as unknown as SheetMarks);
    return { sheetCode: r.sheet_code, testSet: r.test_set as TestSet, rater: r.rater_name, total: scored.total, grade: scored.grade, scoredAt: r.scored_at };
  });
}

/** Kode lembar terkumpul untuk penilai (tanpa identitas). */
export async function listSubmittedSheetCodes(): Promise<{ sheetCode: string; testSet: string }[]> {
  const supabase = await createClient();
  const { data } = await supabase.rpc("ct_sheet_codes");
  return (data ?? []).map((r) => ({ sheetCode: r.sheet_code, testSet: r.test_set }));
}
