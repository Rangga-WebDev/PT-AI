/** @format */

import Link from "next/link";

import { AnalyticsCard } from "@/components/cards/insight-cards";
import {
  PAPERLESS_CHANGES,
  RUNDOWN_AFTER,
  RUNDOWN_CHECKLIST,
  RUNDOWN_DAYS,
  RUNDOWN_NOTE,
  type RundownLinkTarget,
} from "@/content/instruments/field-rundown";

/** Berkas statis hasil `npm run docs:rundown`. */
export const RUNDOWN_PDF_HREF = "/docs/rundown-lapangan-unismuh-bone.pdf";

export interface RundownLink {
  href: string;
  label: string;
}

export function FieldRundown({
  links,
}: {
  links: Partial<Record<RundownLinkTarget, RundownLink>>;
}) {
  return (
    <div className="flex flex-col gap-6">
      <p className="max-w-prose text-sm text-muted-foreground">{RUNDOWN_NOTE}</p>

      <div className="flex max-w-prose flex-col gap-2 text-sm">
        <h2 className="font-medium">Dibawa dan dipastikan sebelum Hari 1</h2>
        <ul className="list-disc pl-5 text-muted-foreground">
          {RUNDOWN_CHECKLIST.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      {RUNDOWN_DAYS.map((day) => (
        <AnalyticsCard key={day.day} title={`Hari ${day.day} — ${day.title}`}>
          <div className="overflow-x-auto">
            <table
              data-slot="rundown-day"
              className="w-full min-w-[720px] text-left text-sm"
            >
              <thead className="text-xs text-subtle">
                <tr>
                  <th className="w-28 py-2 pr-3 font-normal">Waktu</th>
                  <th className="py-2 pr-3 font-normal">Kelas eksperimen</th>
                  <th className="py-2 pr-3 font-normal">Kelas kontrol</th>
                  <th className="py-2 font-normal">Di PT-AI</th>
                </tr>
              </thead>
              <tbody>
                {day.slots.map((slot) => {
                  const link = slot.link ? links[slot.link] : undefined;
                  return (
                    <tr
                      key={`${slot.time}-${slot.experiment}`}
                      className="border-t border-border align-top"
                    >
                      <td className="py-2 pr-3 font-mono text-xs">
                        {slot.time}
                      </td>
                      <td className="py-2 pr-3">{slot.experiment}</td>
                      <td className="py-2 pr-3">{slot.control}</td>
                      <td className="py-2 text-muted-foreground">
                        {slot.digital ?? "–"}
                        {link ? (
                          <Link
                            href={link.href}
                            className="mt-1 block text-primary underline-offset-4 hover:underline"
                          >
                            {link.label}
                          </Link>
                        ) : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </AnalyticsCard>
      ))}

      <div className="flex max-w-prose flex-col gap-2 text-sm">
        <h2 className="font-medium">Setelah kembali ke Makassar</h2>
        <ul className="list-disc pl-5 text-muted-foreground">
          {RUNDOWN_AFTER.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>

      <AnalyticsCard
        title="Dari kertas ke PT-AI"
        description="Langkah lapangan yang semula memakai kertas dan penggantinya."
      >
        <ul className="flex flex-col divide-y divide-border text-sm">
          {PAPERLESS_CHANGES.map((change) => (
            <li
              key={change.paper}
              className="grid grid-cols-1 gap-1 py-3 md:grid-cols-2 md:gap-4"
            >
              <span className="text-muted-foreground line-through decoration-border">
                {change.paper}
              </span>
              <span>{change.digital}</span>
            </li>
          ))}
        </ul>
      </AnalyticsCard>
    </div>
  );
}
