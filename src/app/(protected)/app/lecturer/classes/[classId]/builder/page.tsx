/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";

import { AnalyticsCard } from "@/components/cards/insight-cards";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import { StatusBadge } from "@/components/shared/status-badge";
import { UnitPlanLauncher } from "@/features/course-builder/components/unit-plan-launcher";
import { InlineAction } from "@/features/administration/components/action-form";
import {
  CreateModuleForm,
  CreateUnitForm,
} from "@/features/course-builder/components/builder-forms";
import {
  publishModuleAction,
  publishUnitAction,
  publishUnitWithActivitiesAction,
} from "@/actions/courses/content";
import { PUBLICATION_LABEL } from "@/lib/constants/stages";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { listModulesWithUnits } from "@/server/repositories/content";
import { listClassMaterials } from "@/server/repositories/materials";
import { listUnitPlanDrafts } from "@/server/repositories/ai-drafts";

const UNIT_KIND_LABEL: Record<string, string> = {
  core: "Inti",
  remedial: "Remedial",
  enrichment: "Pengayaan",
};

export default async function CourseBuilderPage({
  params,
}: PageProps<"/app/lecturer/classes/[classId]/builder">) {
  const { classId } = await params;

  await requireLecturerOfClass(classId);

  const [classItem, modules, materials, unitDrafts] = await Promise.all([
    getClassDetail(classId),
    listModulesWithUnits(classId),
    listClassMaterials(classId),
    listUnitPlanDrafts(classId),
  ]);

  if (!classItem) notFound();

  const moduleOptions = modules.map((module) => ({
    id: module.id,
    label: `${module.sequence}. ${module.title}`,
  }));

  return (
    <PageContainer>
      <PageHeader
        eyebrow={`${classItem.code} · ${classItem.academicPeriod}`}
        title="Perancang PINTARA"
        description="Susun pertemuan, unit berpikir kritis, kasus, dan aktivitasnya. Unit hanya dapat diterbitkan setelah kasus dan aktivitas tersedia."
        actions={
          <Link
            href={`/app/lecturer/classes/${classId}`}
            className="text-sm underline underline-offset-4"
          >
            Kembali ke kelas
          </Link>
        }
      />

      <div className="flex flex-col gap-5">
        <UnitPlanLauncher
          classId={classId}
          modules={modules
            .filter((module) => module.status !== "archived")
            .map((module) => ({
              id: module.id,
              label: `${module.sequence}. ${module.title}`,
            }))}
          documents={materials
            .filter((material) => material.extractionStatus === "succeeded")
            .map((material) => ({ id: material.id, title: material.title }))}
        />
        {unitDrafts.length > 0 ? (
          <section
            aria-labelledby="unit-drafts-heading"
            className="flex flex-col gap-3"
          >
            <h2
              id="unit-drafts-heading"
              className="font-heading text-h4 font-semibold"
            >
              Rancangan unit tersimpan
            </h2>
            <ul className="divide-y divide-border">
              {unitDrafts.map((draft) => (
                <li
                  key={draft.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"
                >
                  <div className="min-w-0">
                    <p className="wrap-break-word font-medium">
                      {draft.meta.moduleTitle}
                    </p>
                    <p className="wrap-break-word text-muted-foreground">
                      {draft.meta.resourceTitle} ·{" "}
                      {draft.status === "approved"
                        ? "Sudah dibuat"
                        : "Menunggu tinjauan"}
                    </p>
                  </div>
                  <Link
                    href={`/app/lecturer/classes/${classId}/builder/drafts/${draft.id}`}
                    className="text-primary underline-offset-4 hover:underline"
                  >
                    {draft.status === "approved"
                      ? "Lihat rancangan"
                      : "Tinjau 6 unit"}
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        ) : null}
        <AnalyticsCard
          title="Tambah pertemuan"
          description="Pertemuan mengelompokkan unit berpikir kritis dalam satu kelas."
        >
          <CreateModuleForm classId={classId} />
        </AnalyticsCard>

        {moduleOptions.length > 0 ? (
          <AnalyticsCard
            title="Tambah unit pembelajaran"
            description="Setiap unit otomatis memperoleh enam tahap berpikir kritis."
          >
            <CreateUnitForm modules={moduleOptions} />
          </AnalyticsCard>
        ) : null}

        <AnalyticsCard
          title="Struktur pembelajaran"
          description="Daftar pertemuan dan unit beserta status penerbitannya."
        >
          {modules.length === 0 ? (
            <EmptyState
              title="Belum ada pertemuan"
              description="Tambahkan pertemuan terlebih dahulu, lalu susun unit berpikir kritis di dalamnya."
            />
          ) : (
            <ol className="flex flex-col gap-4">
              {modules.map((module) => (
                <li
                  key={module.id}
                  className="flex flex-col gap-3 rounded-lg border border-border p-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-col">
                      <span className="text-sm text-foreground">
                        {module.sequence}. {module.title}
                      </span>
                      {module.description ? (
                        <span className="text-xs text-subtle">
                          {module.description}
                        </span>
                      ) : null}
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        status={
                          module.status === "published" ? "published" : "draft"
                        }
                      >
                        {PUBLICATION_LABEL[module.status]}
                      </StatusBadge>
                      <InlineAction
                        action={publishModuleAction}
                        label={
                          module.status === "published"
                            ? "Jadikan draf"
                            : "Terbitkan pertemuan"
                        }
                        fields={{
                          id: module.id,
                          status:
                            module.status === "published"
                              ? "draft"
                              : "published",
                        }}
                      />
                    </div>
                  </div>

                  {module.status !== "published" &&
                  module.units.some((unit) => unit.status === "published") ? (
                    <p className="border-l-2 border-destructive pl-3 text-xs text-foreground">
                      Pertemuan masih draf, jadi unit di dalamnya belum terlihat
                      mahasiswa.
                    </p>
                  ) : null}

                  {module.units.length === 0 ? (
                    <p className="text-xs text-subtle">
                      Belum ada unit pada pertemuan ini.
                    </p>
                  ) : (
                    <ul className="flex flex-col gap-2">
                      {module.units.map((unit) => {
                        const draftCount =
                          unit.activityCount - unit.publishedActivityCount;
                        const isPublished = unit.status === "published";
                        return (
                          <li
                            key={unit.id}
                            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border px-3 py-2"
                          >
                            <div className="flex min-w-0 flex-col">
                              <Link
                                href={`/app/lecturer/classes/${classId}/builder/units/${unit.id}`}
                                className="text-sm text-foreground underline underline-offset-4"
                              >
                                {unit.sequence}. {unit.title}
                              </Link>
                              <span className="text-xs text-subtle">
                                {UNIT_KIND_LABEL[unit.unitKind] ??
                                  unit.unitKind}{" "}
                                · {unit.hasCase ? "kasus siap" : "kasus kosong"}{" "}
                                · {unit.publishedActivityCount} dari{" "}
                                {unit.activityCount} aktivitas terbit
                              </span>
                              {isPublished &&
                              unit.activityCount > 0 &&
                              unit.publishedActivityCount === 0 ? (
                                <span className="text-xs text-destructive">
                                  Belum ada aktivitas terbit — mahasiswa belum
                                  dapat menjawab.
                                </span>
                              ) : null}
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                              <StatusBadge
                                status={isPublished ? "published" : "draft"}
                              >
                                {PUBLICATION_LABEL[unit.status]}
                              </StatusBadge>
                              {!isPublished || draftCount > 0 ? (
                                <InlineAction
                                  action={publishUnitWithActivitiesAction}
                                  label={
                                    isPublished
                                      ? `Terbitkan ${draftCount} aktivitas draf`
                                      : "Terbitkan unit & aktivitas"
                                  }
                                  fields={{ unitId: unit.id }}
                                />
                              ) : null}
                              {isPublished ? (
                                <InlineAction
                                  action={publishUnitAction}
                                  label="Jadikan draf"
                                  fields={{ id: unit.id, status: "draft" }}
                                />
                              ) : null}
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              ))}
            </ol>
          )}
        </AnalyticsCard>
      </div>
    </PageContainer>
  );
}
