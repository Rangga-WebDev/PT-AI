/** @format */

"use client";

import { cn } from "@/lib/utils";

/**
 * Satu baris skala 1–4 sebagai kelompok radio asli, supaya dapat dipakai
 * dengan papan ketik dan pembaca layar tanpa komponen tambahan.
 */
export function LikertRow({
  name,
  code,
  text,
  scale,
  value,
  disabled,
  onChange,
}: {
  name: string;
  code: string;
  text: string;
  scale: readonly { value: number; label: string }[];
  value: number | undefined;
  disabled?: boolean;
  onChange: (value: number) => void;
}) {
  return (
    <fieldset
      data-slot="likert-row"
      className="flex flex-col gap-2 border-b border-border py-3 last:border-b-0 md:flex-row md:items-center md:justify-between md:gap-6"
    >
      <legend className="sr-only">{`${code}. ${text}`}</legend>
      <p aria-hidden="true" className="max-w-prose text-sm">
        <span className="mr-1.5 font-mono text-xs text-subtle">{code}</span>
        {text}
      </p>
      <div className="flex shrink-0 gap-1.5">
        {scale.map((option) => {
          const id = `${name}-${code}-${option.value}`;
          const checked = value === option.value;
          return (
            <label
              key={option.value}
              htmlFor={id}
              title={option.label}
              className={cn(
                "flex size-9 cursor-pointer items-center justify-center rounded-md border text-sm transition-colors has-[input:focus-visible]:ring-2 has-[input:focus-visible]:ring-ring/60",
                checked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-border hover:bg-surface-active",
                disabled && "cursor-not-allowed opacity-60",
              )}
            >
              <input
                id={id}
                type="radio"
                name={`${name}-${code}`}
                value={option.value}
                checked={checked}
                disabled={disabled}
                onChange={() => onChange(option.value)}
                className="sr-only"
              />
              <span aria-hidden="true">{option.value}</span>
              <span className="sr-only">{option.label}</span>
            </label>
          );
        })}
      </div>
    </fieldset>
  );
}

export function ScaleLegend({
  scale,
}: {
  scale: readonly { value: number; label: string }[];
}) {
  return (
    <p className="text-xs text-muted-foreground">
      {scale.map((option) => `${option.value} = ${option.label}`).join(" · ")}
    </p>
  );
}
