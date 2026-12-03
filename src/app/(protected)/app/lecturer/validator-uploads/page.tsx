/** @format */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ValidatorUploadForm } from "@/features/research/components/validator-upload-form";
import { ValidatorUploadList } from "@/features/research/components/validator-upload-list";
import { hasRole, requireLecturerAccess } from "@/lib/supabase/auth";
import { listValidatorUploads } from "@/server/services/validator-uploads";

export const metadata: Metadata = { title: "Unggahan hasil validator" };

export default async function LecturerValidatorUploadsPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const user = await requireLecturerAccess();
  if (hasRole(user, "student")) redirect("/app/forbidden");
  const params = await searchParams;
  const result = await listValidatorUploads("lecturer", typeof params.page === "string" ? Number(params.page) : 1);
  return (
    <PageContainer>
      <PageHeader eyebrow="Penelitian" title="Unggahan hasil validator" description="Simpan dokumen hasil validator yang telah Anda terima. Anda hanya melihat unggahan sendiri; admin organisasi akun dapat mengakses dokumennya. Unggahan dokumen, isi belum diverifikasi." />
      <div className="flex flex-col gap-12">
        <section aria-labelledby="unggah-validator" className="space-y-5">
          <h2 id="unggah-validator" className="font-heading text-h4 font-semibold">Unggah dokumen</h2>
          <ValidatorUploadForm uploader={{ name: user.fullName, identifier: user.identifier, id: user.id, organizationId: user.organizationId }} />
        </section>
        <section aria-labelledby="dokumen-validator-saya" className="space-y-5 border-t border-border pt-8">
          <h2 id="dokumen-validator-saya" className="font-heading text-h4 font-semibold">Dokumen yang Anda unggah</h2>
          <ValidatorUploadList {...result} scope="lecturer" />
        </section>
      </div>
    </PageContainer>
  );
}