/** @format */

import type { Metadata } from "next";
import Link from "next/link";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { LocalDateTime } from "@/features/exams/components/exam-settings-form";
import { examPhase, PHASE_LABEL } from "@/lib/exams/exams";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listAllExamsForAdmin } from "@/server/repositories/exams";

export const metadata: Metadata = { title: "Tugas & ujian" };
export const dynamic = "force-dynamic";

const TH = "px-3 py-2 text-left font-medium";
const TD = "px-3 py-2";

export default async function AdminExamsPage() {
  await requireAdminAccess();
  const exams = await listAllExamsForAdmin();

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Pemantauan"
        title="Tugas & ujian"
        description="Seluruh tugas dan ujian di semua kelas: status, jumlah pengerjaan, rata-rata nilai, dan pelanggaran. Admin hanya dapat melihat; soal dan nilai tetap dikelola dosen."
      />
      {exams.length === 0 ? (
        <EmptyState description="Belum ada tugas atau ujian di kelas mana pun." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="border-b border-border text-muted-foreground">
              <tr>
                <th className={TH}>Sesi</th>
                <th className={TH}>Kelas</th>
                <th className={TH}>Jadwal</th>
                <th className={TH}>Status</th>
                <th className={TH}>Soal</th>
                <th className={TH}>Dikumpulkan</th>
                <th className={TH}>Rata-rata</th>
                <th className={TH}>Pelanggaran</th>
              </tr>
            </thead>
            <tbody>
              {exams.map((e) => (
                <tr key={e.id} className="border-b border-border last:border-b-0">
                  <td className={TD}>
                    <Link href={`/app/admin/exams/${e.id}`} className="font-medium hover:underline">
                      {e.title}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{e.kind === "ujian" ? "Ujian" : "Tugas"}</span>
                  </td>
                  <td className={TD}>
                    <Link href={`/app/admin/classes/${e.classId}`} className="hover:underline">
                      {e.className}
                    </Link>
                    <span className="block text-xs text-muted-foreground">{e.classCode}</span>
                  </td>
                  <td className={`${TD} text-xs`}>
                    <LocalDateTime iso={e.opensAt} /> – <LocalDateTime iso={e.closesAt} />
                  </td>
                  <td className={TD}>{e.status === "published" ? PHASE_LABEL[examPhase(e)] : e.status === "draft" ? "Draf" : "Arsip"}</td>
                  <td className={`${TD} tabular-nums`}>{e.questionCount}</td>
                  <td className={`${TD} tabular-nums`}>
                    {e.submittedCount} / {e.attemptCount}
                  </td>
                  <td className={`${TD} tabular-nums`}>{e.averagePercent === null ? "—" : e.averagePercent.toFixed(1)}</td>
                  <td className={`${TD} tabular-nums`}>{e.violations}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </PageContainer>
  );
}
