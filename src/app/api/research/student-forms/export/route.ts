/** @format */
import { AuthenticationError, AuthorizationError, toActionError } from "@/lib/errors";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { researchAnalysisCsv, researchAnalysisRecords, studentResearchCsv } from "@/lib/research/student-forms-export";
import { scoreProposalQuestionnaire } from "@/lib/research/questionnaire-scoring";
import { dissertationWorkbook } from "@/lib/research/dissertation-workbook";
import { buildXlsx } from "@/lib/research/xlsx";
import { exportStudentResearchResponses } from "@/server/research/student-forms-export";

const privateHeaders = { "Cache-Control": "private, no-store, max-age=0", "Vary": "Cookie", "X-Content-Type-Options": "nosniff" };

export async function GET(request: Request) {
  try {
    const admin = await requireRoleOrThrow("admin");
    if (admin.mustChangePassword) throw new AuthorizationError("Ganti kata sandi sementara sebelum mengunduh data penelitian.");
    const params = new URL(request.url).searchParams;
    const format = params.get("format") ?? "csv";
    const privacy = params.get("privacy") ?? "identified";
    if ([...params.keys()].some((key) => !["format", "privacy"].includes(key)) || params.getAll("format").length > 1 || params.getAll("privacy").length > 1 || !["csv", "json", "xlsx"].includes(format) || !["identified", "analysis"].includes(privacy)) {
      return Response.json({ error: "Unduhan mencakup seluruh kiriman final yang persetujuannya masih berlaku. Gunakan format=csv|json|xlsx dan privacy=identified|analysis; filter dan batas halaman tidak diterima." }, { status: 400, headers: privateHeaders });
    }
    const result = await exportStudentResearchResponses();
    if (format === "xlsx") {
      const workbook = buildXlsx(dissertationWorkbook(result.submissions, privacy === "analysis" ? "analysis" : "identified", result.captured_at));
      return new Response(new Uint8Array(workbook), {
        headers: { ...privateHeaders, "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
          "Content-Disposition": `attachment; filename="data-angket-disertasi-${privacy === "analysis" ? "tersamar" : "beridentitas"}.xlsx"` },
      });
    }
    const json = privacy === "analysis" ? { ...result, privacy, submissions: researchAnalysisRecords(result.submissions) }
      : { ...result, privacy, submissions: result.submissions.map((row) => ({ ...row, questionnaire_score: scoreProposalQuestionnaire(row) })) };
    const csv = privacy === "analysis" ? researchAnalysisCsv : studentResearchCsv;
    return new Response(format === "csv" ? csv(result.submissions) : JSON.stringify(json, null, 2), {
      headers: { ...privateHeaders, "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="research-submissions-${privacy}.${format}"` },
    });
  } catch (error) {
    const status = error instanceof AuthenticationError ? 401 : error instanceof AuthorizationError ? 403 : 500;
    const result = toActionError(error);
    return Response.json({ error: result.ok ? "Ekspor gagal." : result.error }, { status, headers: privateHeaders });
  }
}