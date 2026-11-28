/** @format */

import "server-only";

import { z } from "zod";

import type { Conclusion, Scores, SheetKey } from "@/lib/research/expert-validation";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";
import { unwrap } from "@/server/repositories/shared";

export interface ExpertValidation {
  id: string;
  sheet: SheetKey;
  validatorName: string;
  expertise: string;
  institution: string;
  validatedOn: string;
  scores: Scores;
  suggestions: string;
  conclusion: Conclusion;
}

const scoresSchema = z.record(z.string(), z.number().int().min(1).max(4));

/** Seluruh lembar validasi organisasi, urut waktu input. Khusus admin. */
export async function listExpertValidations(): Promise<ExpertValidation[]> {
  await requireRoleOrThrow("admin", "lecturer");
  const supabase = await createClient();
  const rows = unwrap(
    await supabase
      .from("expert_validations")
      .select(
        "id, sheet, validator_name, expertise, institution, validated_on, scores, suggestions, conclusion",
      )
      .order("created_at", { ascending: true }),
    "listExpertValidations",
  );
  return rows.map((row) => ({
    id: row.id,
    sheet: row.sheet as SheetKey,
    validatorName: row.validator_name,
    expertise: row.expertise,
    institution: row.institution,
    validatedOn: row.validated_on,
    scores: scoresSchema.parse(row.scores),
    suggestions: row.suggestions,
    conclusion: row.conclusion as Conclusion,
  }));
}
