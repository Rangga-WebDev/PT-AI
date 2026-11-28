/** @format */

import "server-only";

import { createHash } from "node:crypto";

import type { ValidatorView } from "@/lib/research/instrument-types";
import { withAuditedAdmin } from "@/lib/supabase/admin";

export type ValidatorByToken = Omit<ValidatorView, "revokedAt" | "createdAt">;

/** Membaca validator lewat token mentah; null bila tidak sah atau kedaluwarsa. */
export async function getValidatorByToken(
  token: string,
): Promise<ValidatorByToken | null> {
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");

  try {
    return await withAuditedAdmin(
      {
        actorId: null,
        action: "research_validation_opened",
        subjectTable: "expert_validators",
      },
      async (client) => {
        const { data, error } = await client.rpc(
          "research_validation_by_token",
          { p_token_hash: tokenHash },
        );
        if (error) throw error;
        return (data as unknown as ValidatorByToken | null) ?? null;
      },
    );
  } catch {
    return null;
  }
}
