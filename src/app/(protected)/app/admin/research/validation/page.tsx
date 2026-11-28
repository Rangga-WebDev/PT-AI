/** @format */

import { AnalyticsCard } from "@/components/cards/insight-cards";
import { PageContainer } from "@/components/layout/page-container";
import { PageHeader } from "@/components/layout/page-header";
import {
  VALIDATION_CRITERIA,
  VALIDATION_SHEETS,
  VALIDATION_SHEET_KEYS,
  validationItemCodes,
} from "@/content/instruments/expert-validation";
import { ValidatorManager } from "@/features/research/components/validator-manager";
import type { ValidatorView } from "@/lib/research/instrument-types";
import {
  aikenV,
  gregoryVI,
  mean,
  round,
  validityCategory,
} from "@/lib/research/statistics";
import { requireAdminAccess } from "@/lib/supabase/auth";
import { createClient } from "@/lib/supabase/server";

function format(value: number | null, digits = 2): string {
  const rounded = round(value, digits);
  return rounded === null ? "–" : rounded.toFixed(digits).replace(".", ",");
}

export default async function AdminValidationPage() {
  await requireAdminAccess();

  const supabase = await createClient();
  const { data } = await supabase.rpc("research_validation_results");
  const validators = (data as unknown as ValidatorView[] | null) ?? [];

  const results = VALIDATION_SHEET_KEYS.map((key) => {
    const codes = validationItemCodes(key);
    const responses = validators.flatMap((validator) =>
      validator.responses
        .filter((response) => response.sheet === key && response.submittedAt)
        .map((response) => ({ name: validator.fullName, ...response })),
    );
    const items = codes.map((code) => {
      const ratings = responses
        .map((response) => response.scores[code])
        .filter((value): value is number => typeof value === "number");
      return { code, v: aikenV(ratings), mean: mean(ratings) };
    });
    const pairs: { names: string; vi: number | null }[] = [];
    for (let i = 0; i < responses.length; i += 1) {
      for (let j = i + 1; j < responses.length; j += 1) {
        const first = responses[i]!;
        const second = responses[j]!;
        pairs.push({
          names: `${first.name} × ${second.name}`,
          vi: gregoryVI(
            codes.map((code) => first.scores[code] ?? 0),
            codes.map((code) => second.scores[code] ?? 0),
          ).vi,
        });
      }
    }
    const overall = mean(
      responses.flatMap((response) =>
        codes
          .map((code) => response.scores[code])
          .filter((value): value is number => typeof value === "number"),
      ),
    );
    return { key, responses, items, pairs, overall };
  });

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penelitian"
        title="Validasi ahli"
        description="Validator mengisi lembar A–E lewat tautan pribadi tanpa akun. Hasil Aiken V, Gregory VI, dan rerata dihitung dari lembar yang sudah dikirim."
      />

      <div className="flex flex-col gap-6">
        <AnalyticsCard
          title="Tautan validator"
          description="Satu tautan per validator. Tautan disimpan sebagai hash sehingga tidak dapat ditampilkan ulang."
        >
          <ValidatorManager validators={validators} />
        </AnalyticsCard>

        <AnalyticsCard title="Kriteria penerimaan">
          <ul className="flex flex-col gap-1 text-sm">
            {VALIDATION_CRITERIA.map((row) => (
              <li key={row.aspect}>
                {row.aspect}: {row.technique}, {row.criterion}
              </li>
            ))}
          </ul>
        </AnalyticsCard>

        {results.map((result) => (
          <AnalyticsCard
            key={result.key}
            title={VALIDATION_SHEETS[result.key].title}
            description={`${result.responses.length} lembar terkirim${
              result.overall !== null
                ? ` · rerata ${format(result.overall)} (${validityCategory(result.overall)})`
                : ""
            }`}
          >
            {result.responses.length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Belum ada lembar terkirim.
              </p>
            ) : (
              <div className="flex flex-col gap-4">
                <table className="w-full text-left text-xs">
                  <thead className="text-subtle">
                    <tr>
                      <th className="py-1 font-normal">Butir</th>
                      <th className="py-1 font-normal">Rerata</th>
                      <th className="py-1 font-normal">Aiken V</th>
                      <th className="py-1 font-normal">Keputusan</th>
                    </tr>
                  </thead>
                  <tbody className="font-mono">
                    {result.items.map((item) => (
                      <tr key={item.code} className="border-t border-border">
                        <td className="py-1">{item.code}</td>
                        <td className="py-1">{format(item.mean)}</td>
                        <td className="py-1">{format(item.v, 3)}</td>
                        <td className="py-1">
                          {item.v === null
                            ? "–"
                            : item.v >= 0.8
                              ? "Valid"
                              : "Revisi"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {result.pairs.length > 0 ? (
                  <ul className="flex flex-col gap-1 text-xs">
                    {result.pairs.map((pair) => (
                      <li key={pair.names}>
                        Gregory VI {pair.names}:{" "}
                        <span className="font-mono">{format(pair.vi, 3)}</span>{" "}
                        {pair.vi !== null
                          ? pair.vi > 0.75
                            ? "(memenuhi)"
                            : "(belum memenuhi)"
                          : ""}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <ul className="flex flex-col gap-2 text-sm">
                  {result.responses.map((response) => (
                    <li key={response.name}>
                      <span className="font-medium">{response.name}</span>
                      {response.conclusion
                        ? ` · simpulan ${response.conclusion}`
                        : ""}
                      {response.suggestion ? (
                        <span className="block whitespace-pre-line text-muted-foreground">
                          {response.suggestion}
                        </span>
                      ) : null}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </AnalyticsCard>
        ))}
      </div>
    </PageContainer>
  );
}
