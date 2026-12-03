/** @format */

import { NextResponse } from "next/server";

import { AuthorizationError } from "@/lib/errors";
import { researchRecapCsv, researchRecapJson } from "@/lib/research/recap-export";
import { requireRoleOrThrow } from "@/lib/supabase/auth";
import { withAuditedAdmin } from "@/lib/supabase/admin";
import { getResearchRecap } from "@/server/repositories/research-recap";

export const dynamic = "force-dynamic";

const PRIVATE_HEADERS = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };

/** Rekap beridentitas Instrumen 1 dan 3. Hanya admin; setiap unduhan dicatat. */
export async function GET(request: Request) {
  let admin;
  try {
    admin = await requireRoleOrThrow("admin");
    if (!admin.organizationId || admin.mustChangePassword) throw new AuthorizationError();
  } catch {
    return NextResponse.json({ error: "Hanya administrator." }, { status: 403, headers: PRIVATE_HEADERS });
  }

  const params = new URL(request.url).searchParams;
  const type = params.get("type");
  // URL lama tetap mengunduh semua data, kini JSON utuh alih-alih CSV campuran.
  const format = params.get("format") ?? (type ? "csv" : "json");
  if ([...params.keys()].some((key) => !["type", "format"].includes(key) || params.getAll(key).length !== 1)
    || (type !== null && type !== "students" && type !== "experts")
    || !["csv", "json"].includes(format) || (format === "csv" && !type)) {
    return NextResponse.json({ error: "Pilih type=students|experts untuk CSV, atau format=json untuk unduhan lengkap." }, { status: 400, headers: PRIVATE_HEADERS });
  }

  try {
    const subjectTable = type === "experts" ? "expert_validations" : "ct_respondents";
    const body = await withAuditedAdmin({ actorId: admin.id, action: "research.recap_export", subjectTable }, async (auditClient) => {
      // Data beridentitas tetap dibaca memakai sesi/RLS, BUKAN service role.
      const recap = await getResearchRecap();
      const body = format === "csv" && type
        ? researchRecapCsv(recap, type)
        : JSON.stringify(researchRecapJson(recap, type ?? undefined));

      // Wrapper umum bersifat best-effort; unduhan ini harus fail-closed bila audit gagal.
      const { error } = await auditClient.from("audit_logs").insert({
        actor_id: admin.id,
        action: "research.recap_export.completed",
        subject_table: subjectTable,
        after: {
          organization_id: admin.organizationId, format, dataset: type ?? "all", status: "success",
          students: type === "experts" ? 0 : recap.students.length,
          experts: type === "students" ? 0 : recap.validators.length,
        },
      });
      if (error) throw new Error("Pencatatan unduhan gagal.");
      return body;
    });

    return new NextResponse(body, {
      headers: {
        ...PRIVATE_HEADERS,
        "Content-Type": format === "csv" ? "text/csv; charset=utf-8" : "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="rekap-instrumen-${type ?? "all"}-${new Date().toISOString().slice(0, 10)}.${format}"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "Unduhan gagal. Data atau audit belum dapat diselesaikan; silakan coba lagi." }, { status: 500, headers: PRIVATE_HEADERS });
  }
}
