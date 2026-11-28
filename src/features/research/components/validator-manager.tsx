/** @format */

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import {
  createValidatorAction,
  revokeValidatorAction,
} from "@/actions/research/validation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  VALIDATION_SHEETS,
  VALIDATION_SHEET_KEYS,
  VALIDATOR_FIELDS,
  type ValidationSheetKey,
} from "@/content/instruments/expert-validation";
import type { ValidatorView } from "@/lib/research/instrument-types";

const selectClass =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export function ValidatorManager({
  validators,
}: {
  validators: ValidatorView[];
}) {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [expertise, setExpertise] = useState(VALIDATOR_FIELDS[0]?.value ?? "");
  const [institution, setInstitution] = useState("");
  const [sheets, setSheets] = useState<ValidationSheetKey[]>(["E"]);
  const [validDays, setValidDays] = useState("30");
  const [link, setLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  function create() {
    setError(null);
    setLink(null);
    setCopied(false);
    startTransition(async () => {
      const result = await createValidatorAction({
        fullName,
        expertise,
        institution,
        sheets,
        validDays,
      });
      if (result.error || !result.data) {
        setError(result.error ?? "Gagal membuat tautan.");
        return;
      }
      setLink(`${window.location.origin}/validasi/${result.data.token}`);
      setFullName("");
      setInstitution("");
      router.refresh();
    });
  }

  function revoke(id: string, name: string) {
    if (!window.confirm(`Cabut tautan untuk ${name}?`)) return;
    setError(null);
    startTransition(async () => {
      const result = await revokeValidatorAction(id);
      if (result.error) setError(result.error);
      router.refresh();
    });
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="validator-name">Nama dan gelar validator</Label>
          <Input
            id="validator-name"
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="validator-institution">Instansi</Label>
          <Input
            id="validator-institution"
            value={institution}
            onChange={(event) => setInstitution(event.target.value)}
          />
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="validator-expertise">Bidang keahlian</Label>
          <select
            id="validator-expertise"
            className={selectClass}
            value={expertise}
            onChange={(event) => setExpertise(event.target.value)}
          >
            {VALIDATOR_FIELDS.map((field) => (
              <option key={field.value} value={field.label}>
                {field.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="validator-days">Masa berlaku (hari)</Label>
          <Input
            id="validator-days"
            type="number"
            min={1}
            max={120}
            value={validDays}
            onChange={(event) => setValidDays(event.target.value)}
          />
        </div>
      </div>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">Lembar yang dinilai</legend>
        {VALIDATION_SHEET_KEYS.map((key) => (
          <label
            key={key}
            className="flex cursor-pointer items-center gap-2 text-sm"
          >
            <input
              type="checkbox"
              className="size-4 accent-[var(--color-primary)]"
              checked={sheets.includes(key)}
              onChange={(event) =>
                setSheets((current) =>
                  event.target.checked
                    ? [...current, key]
                    : current.filter((value) => value !== key),
                )
              }
            />
            {VALIDATION_SHEETS[key].title}
          </label>
        ))}
      </fieldset>

      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={isPending} onClick={create}>
          Buat tautan validator
        </Button>
        {error ? (
          <span role="alert" className="text-sm text-destructive">
            {error}
          </span>
        ) : null}
      </div>

      {link ? (
        <div
          data-slot="validator-link"
          className="flex flex-col gap-2 rounded-lg border border-primary/40 p-4 text-sm"
        >
          <span className="font-medium">
            Salin tautan sekarang. Tautan hanya ditampilkan sekali.
          </span>
          <code className="font-mono text-xs break-all">{link}</code>
          <div>
            <Button
              size="sm"
              variant="outline"
              onClick={async () => {
                await navigator.clipboard.writeText(link);
                setCopied(true);
              }}
            >
              {copied ? "Tersalin" : "Salin tautan"}
            </Button>
          </div>
        </div>
      ) : null}

      {validators.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border border-y border-border">
          {validators.map((validator) => {
            const submitted = validator.responses.filter(
              (response) => response.submittedAt,
            ).length;
            const expired = new Date(validator.expiresAt) < new Date();
            return (
              <li
                key={validator.id}
                className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"
              >
                <span className="flex flex-col">
                  <span className="font-medium">{validator.fullName}</span>
                  <span className="text-xs text-muted-foreground">
                    {validator.expertise} · {validator.institution} · Lembar{" "}
                    {validator.sheets.join(", ")} · {submitted}/
                    {validator.sheets.length} terkirim
                  </span>
                </span>
                {validator.revokedAt ? (
                  <span className="text-xs text-subtle">Dicabut</span>
                ) : expired ? (
                  <span className="text-xs text-subtle">Kedaluwarsa</span>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    disabled={isPending}
                    onClick={() => revoke(validator.id, validator.fullName)}
                  >
                    Cabut
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}
