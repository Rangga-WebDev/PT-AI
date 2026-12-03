/** @format */

import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { ValidatorUploadList } from "@/features/research/components/validator-upload-list";
import { hasRole, requireAdminAccess } from "@/lib/supabase/auth";
import { listValidatorUploads } from "@/server/services/validator-uploads";

export const metadata: Metadata = { title: "Dokumen hasil validator" };

export default async function AdminValidatorUploadsPage({ searchParams }: {
  searchParams: Promise<{ page?: string | string[] }>;
}) {
  const user = await requireAdminAccess();
  if (hasRole(user, "student")) redirect("/app/forbidden");
  const params = await searchParams;
  const result = await listValidatorUploads("admin", typeof params.page === "string" ? Number(params.page) : 1);
  return (
    <PageContainer>
      <PageHeader eyebrow="Administrasi penelitian" title="Dokumen hasil validator" description="Seluruh unggahan dosen dalam organisasi akun Anda. Identitas akun pengunggah dipisahkan dari metadata ahli pada dokumen dan asal universitas yang dinyatakan sendiri. Unggahan dokumen, isi belum diverifikasi." />
      <p className="mb-6 max-w-3xl text-sm text-muted-foreground">Buka metadata lengkap untuk melihat identitas pengunggah dan konteks dokumen. Unduh lampiran satu per satu untuk pemeriksaan manual. Tidak ada impor nilai atau pengesahan validasi otomatis.</p>
      <ValidatorUploadList {...result} scope="admin" />
    </PageContainer>
  );
}