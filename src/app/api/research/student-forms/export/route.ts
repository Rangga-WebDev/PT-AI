/** @format */
import { AuthenticationError, AuthorizationError, toActionError } from "@/lib/errors";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { studentResearchCsv } from "@/lib/research/student-forms-export";
import { exportStudentResearchResponses } from "@/server/research/student-forms-export";

const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  try {
    const admin = await requireRoleOrThrow("admin");
    if (admin.mustChangePassword) throw new AuthorizationError("Ganti kata sandi sementara sebelum mengunduh data penelitian.");
    const params = new URL(request.url).searchParams;
    const format = params.get("format") ?? "csv";
    if ([...params.keys()].some((key) => key !== "format") || params.getAll("format").length > 1 || !["csv", "json"].includes(format)) {
      return Response.json({ error: "Unduhan selalu seluruh kiriman final institusi akun. Hanya parameter format=csv atau format=json yang didukung; filter dan batas halaman tidak diterima." }, { status: 400, headers: privateHeaders });
    }
    const result = await exportStudentResearchResponses();
    return new Response(format === "csv" ? studentResearchCsv(result.submissions) : JSON.stringify(result, null, 2), {
      headers: { ...privateHeaders, "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="student-research-submissions.${format}"` },
    });
  } catch (error) {
    const status = error instanceof AuthenticationError ? 401 : error instanceof AuthorizationError ? 403 : 500;
    const result = toActionError(error);
    return Response.json({ error: result.ok ? "Ekspor gagal." : result.error }, { status, headers: privateHeaders });
  }
}