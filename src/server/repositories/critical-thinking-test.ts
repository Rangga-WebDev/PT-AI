/** @format */

import "server-only";

import { z } from "zod";

import type { SheetMarks, StudyGroup, TestSet } from "@/lib/research/critical-thinking-test";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { unwrap } from "@/server/repositories/shared";

export interface TestScoreSheet {
  id: string;
  testSet: TestSet;
  group: StudyGroup;
  sheetCode: string;
  raterNo: 1 | 2;
  raterName: string;
  marks: SheetMarks;
  note: string;
  updatedAt: string;
}

const markSchema = z.object({
  u: z.tuple([z.boolean(), z.boolean(), z.boolean(), z.boolean()]),
  blank: z.boolean(),
});
const marksSchema = z.record(z.string(), markSchema);

/** Seluruh lembar berkode yang sudah disekor di organisasi ini. Khusus admin. */
export async function listTestScoreSheets(): Promise<TestScoreSheet[]> {
  await requireRoleOrThrow("admin", "lecturer");
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("ct_test_scores")
      .select("id, test_set, study_group, sheet_code, rater_no, rater_name, marks, note, updated_at")
      .order("test_set")
      .order("sheet_code")
      .order("rater_no"),
    "listTestScoreSheets",
  );
  return rows.map((row) => ({
    id: row.id,
    testSet: row.test_set as TestSet,
    group: row.study_group as StudyGroup,
    sheetCode: row.sheet_code,
    raterNo: row.rater_no as 1 | 2,
    raterName: row.rater_name,
    marks: marksSchema.parse(row.marks) as SheetMarks,
    note: row.note,
    updatedAt: row.updated_at,
  }));
}
