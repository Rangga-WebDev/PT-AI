/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { ExpertValidationForm } from "@/features/research/components/expert-validation-form";
import { ExpertValidationRecap } from "@/features/research/components/expert-validation-recap";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { listExpertValidations } from "@/server/repositories/expert-validation";

export const metadata: Metadata = {
  title: "Validasi ahli",
};

export default async function AdminExpertValidationPage() {
  await requireAdminAccess();
  const validations = await listExpertValidations();

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Validasi ahli"
        description="Instrumen 3. Masukkan penilaian setiap validator pada Lembar A–E. Koefisien Aiken (V ≥ 0,80), Gregory (VI > 0,75), dan kategori kevalidan (M ≥ 2,6) dihitung otomatis."
      />

      <div className="flex flex-col gap-12">
        <section aria-labelledby="hasil-validasi" className="flex flex-col gap-3">
          <h2 id="hasil-validasi" className="sr-only">
            Hasil validasi
          </h2>
          {validations.length === 0 ? (
            <EmptyState description="Belum ada lembar validasi yang dimasukkan." />
          ) : (
            <ExpertValidationRecap validations={validations} />
          )}
        </section>

        <section aria-labelledby="input-validasi" className="flex flex-col gap-4 border-t border-border pt-8">
          <h2 id="input-validasi" className="font-heading text-h4 font-semibold">
            Masukkan lembar validasi
          </h2>
          <ExpertValidationForm />
        </section>
      </div>
    </PageContainer>
  );
}
