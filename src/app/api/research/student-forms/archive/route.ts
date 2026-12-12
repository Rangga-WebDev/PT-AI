/** @format */
import { AuthenticationError, AuthorizationError, toActionError } from "@/lib/errors";
import { buildStudentArchive } from "@/lib/research/student-archive";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { loadStudentArchiveData } from "@/server/research/student-archive";

const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" };

export const maxDuration = 300;

export async function GET() {
  try {
    const admin = await requireRoleOrThrow("admin");
    if (admin.mustChangePassword) throw new AuthorizationError("Ganti kata sandi sementara sebelum mengunduh data penelitian.");
    const { responses, sheets } = await loadStudentArchiveData();
    const { zip } = await buildStudentArchive(responses, sheets);
    return new Response(new Uint8Array(zip), {
      headers: { ...privateHeaders, "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="hasil-validator-mahasiswa-${new Date().toISOString().slice(0, 10)}.zip"` },
    });
  } catch (error) {
    const status = error instanceof AuthenticationError ? 401 : error instanceof AuthorizationError ? 403 : 500;
    const result = toActionError(error);
    return Response.json({ error: result.ok ? "Arsip gagal dibuat." : result.error }, { status, headers: privateHeaders });
  }
}
