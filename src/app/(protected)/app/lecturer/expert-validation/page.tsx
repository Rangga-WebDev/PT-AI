/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { ExpertValidationForm } from "@/features/research/components/expert-validation-form";
import { MyValidations } from "@/features/research/components/my-instrument-entries";
import { requireLecturerAccess } from "@/lib/supabase/auth";
import { listExpertValidations } from "@/server/repositories/expert-validation";

export const metadata: Metadata = {
  title: "Validasi ahli",
};

export default async function LecturerExpertValidationPage() {
  await requireLecturerAccess();
  const validations = await listExpertValidations();

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Validasi ahli"
        description="Isi lembar validasi sesuai bidang keahlian Anda. Dosen pengampu mengisi Lembar D (keterterapan model), dan Lembar E bila diminta menilai instrumen tes. Anda hanya melihat lembar yang Anda isi sendiri; rekap seluruh validator dikelola peneliti."
      />

      <div className="flex flex-col gap-12">
        <section aria-labelledby="lembar-saya" className="flex flex-col gap-3">
          <h2 id="lembar-saya" className="font-heading text-h4 font-semibold">
            Lembar yang sudah Anda isi
          </h2>
          {validations.length === 0 ? (
            <EmptyState description="Anda belum mengisi lembar validasi." />
          ) : (
            <MyValidations validations={validations} />
          )}
        </section>

        <section aria-labelledby="isi-lembar" className="flex flex-col gap-4 border-t border-border pt-8">
          <h2 id="isi-lembar" className="font-heading text-h4 font-semibold">
            Isi lembar validasi
          </h2>
          <ExpertValidationForm />
        </section>
      </div>
    </PageContainer>
  );
}
