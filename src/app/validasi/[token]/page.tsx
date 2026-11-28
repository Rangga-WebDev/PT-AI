/** @format */

import type { Metadata } from "next";

import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import { EmptyState } from "@/components/shared/states/empty-state";
import {
  VALIDATION_CRITERIA,
  VALIDATION_INSTRUCTIONS,
  VALIDATION_INTRO,
  VALIDATION_SHEET_KEYS,
  type ValidationSheetKey,
} from "@/content/instruments/expert-validation";
import { ValidationSheetForm } from "@/features/research/components/validation-sheet-form";
import { getValidatorByToken } from "@/server/research/validation";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Validasi ahli",
  referrer: "no-referrer",
  robots: { index: false, follow: false },
};

export default async function ExpertValidationPage({
  params,
}: PageProps<"/validasi/[token]">) {
  const { token } = await params;
  const validator = await getValidatorByToken(token);

  if (!validator) {
    return (
      <PageContainer>
        <EmptyState
          title="Tautan tidak berlaku"
          description="Tautan validasi ini tidak dikenal, sudah dicabut, atau sudah kedaluwarsa. Silakan hubungi peneliti untuk tautan baru."
        />
      </PageContainer>
    );
  }

  const sheets = VALIDATION_SHEET_KEYS.filter((key) =>
    validator.sheets.includes(key),
  ) as ValidationSheetKey[];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Validasi ahli · PT-AI"
        title={`Yth. ${validator.fullName}`}
        description={`${validator.institution} · tautan berlaku sampai ${new Date(
          validator.expiresAt,
        ).toLocaleDateString("id-ID", { dateStyle: "long" })}`}
      />

      <div className="flex max-w-prose flex-col gap-3 text-sm">
        <p>{VALIDATION_INTRO}</p>
        <ol className="list-decimal pl-5 text-muted-foreground">
          {VALIDATION_INSTRUCTIONS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            Kriteria penerimaan
          </summary>
          <ul className="mt-2 flex flex-col gap-1">
            {VALIDATION_CRITERIA.map((row) => (
              <li key={row.aspect}>
                {row.aspect}: {row.technique}, {row.criterion}
              </li>
            ))}
          </ul>
        </details>
      </div>

      <div className="mt-6 flex flex-col gap-10">
        {sheets.map((key) => (
          <ValidationSheetForm
            key={key}
            token={token}
            sheetKey={key}
            response={
              validator.responses.find((response) => response.sheet === key) ??
              null
            }
          />
        ))}
      </div>
    </PageContainer>
  );
}
