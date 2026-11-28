/** @format */

import { AppError, toActionError } from "@/lib/errors";

export interface ResearchActionResult<T = undefined> {
  ok?: boolean;
  error?: string;
  data?: T;
}

/**
 * RPC penelitian memakai SQLSTATE PT400 untuk pesan yang memang ditulis untuk
 * pengguna (mis. "Waktu tes sudah habis."). Galat lain melewati pemetaan
 * umum agar detail teknis tidak bocor.
 */
export function researchFail(error: unknown): { error: string } {
  if (
    !(error instanceof AppError) &&
    typeof error === "object" &&
    error !== null
  ) {
    const { code, message, details, hint } = error as {
      code?: unknown;
      message?: unknown;
      details?: unknown;
      hint?: unknown;
    };
    if (code === "PT400" && typeof message === "string") {
      return { error: message };
    }
    // PostgrestError versi baru mewarisi Error; disalin menjadi objek polos
    // agar tetap dipetakan sebagai galat basis data.
    if (typeof code === "string" && typeof message === "string") {
      const result = toActionError({ code, message, details, hint });
      return { error: result.ok ? "Terjadi kesalahan." : result.error };
    }
  }
  const result = toActionError(error);
  return { error: result.ok ? "Terjadi kesalahan." : result.error };
}
