/** @format */

"use client";

import { useState } from "react";

import {
  deleteExpertValidationAction,
  saveExpertValidationAction,
} from "@/actions/research/expert-validation";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ActionForm,
  FieldError,
  InlineAction,
} from "@/features/administration/components/action-form";
import {
  CONCLUSION_LABEL,
  CONCLUSIONS,
  SCALE_LABEL,
  VALIDATION_SHEETS,
  type SheetKey,
} from "@/lib/research/expert-validation";

const SELECT_CLASS =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

export function ExpertValidationForm() {
  const [sheetKey, setSheetKey] = useState<SheetKey>("A");
  const sheet = VALIDATION_SHEETS.find((entry) => entry.key === sheetKey)!;

  return (
    <ActionForm action={saveExpertValidationAction} submitLabel="Simpan lembar validasi">
      {(state) => (
        <div className="flex flex-col gap-8">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor="sheet">Lembar</Label>
              <select
                id="sheet"
                name="sheet"
                value={sheetKey}
                onChange={(event) => setSheetKey(event.target.value as SheetKey)}
                className={SELECT_CLASS}
              >
                {VALIDATION_SHEETS.map((entry) => (
                  <option key={entry.key} value={entry.key}>
                    Lembar {entry.key} — {entry.title}
                  </option>
                ))}
              </select>
              <p className="text-sm text-muted-foreground">Validator: {sheet.validator}</p>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="validatorName">Nama validator</Label>
              <Input id="validatorName" name="validatorName" required />
              <FieldError messages={state.fieldErrors?.["validatorName"]} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="expertise">Bidang keahlian</Label>
              <Input id="expertise" name="expertise" required />
              <FieldError messages={state.fieldErrors?.["expertise"]} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="institution">Jabatan dan instansi</Label>
              <Input id="institution" name="institution" required />
              <FieldError messages={state.fieldErrors?.["institution"]} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="validatedOn">Tanggal</Label>
              <Input id="validatedOn" name="validatedOn" type="date" required />
              <FieldError messages={state.fieldErrors?.["validatedOn"]} />
            </div>
          </div>

          <fieldset key={sheet.key} className="flex flex-col gap-6">
            <legend className="mb-2 text-sm text-muted-foreground">
              Skala: 1 = tidak sesuai, 2 = kurang sesuai, 3 = sesuai, 4 = sangat sesuai.
            </legend>
            {sheet.aspects.map((group, index) => (
              <div key={group.title} className="flex flex-col">
                <h3 className="border-b border-border pb-2 text-sm font-semibold">
                  {["I", "II", "III", "IV"][index]}. {group.title}
                </h3>
                {group.items.map((item) => (
                  <div
                    key={item.code}
                    role="radiogroup"
                    aria-labelledby={`label-${item.code}`}
                    className="flex flex-col gap-2 border-b border-border py-3 md:flex-row md:items-center md:gap-6"
                  >
                    <p id={`label-${item.code}`} className="flex-1 text-sm">
                      <span className="mr-2 font-mono text-xs text-muted-foreground">
                        {item.code}
                      </span>
                      {item.text}
                    </p>
                    <div className="flex gap-1">
                      {[1, 2, 3, 4].map((value) => (
                        <label
                          key={value}
                          title={SCALE_LABEL[value]}
                          className="flex size-9 cursor-pointer items-center justify-center rounded-lg border border-input text-sm has-[:checked]:border-foreground has-[:checked]:bg-foreground has-[:checked]:text-background has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring/50"
                        >
                          <input
                            type="radio"
                            name={`score_${item.code}`}
                            value={value}
                            required
                            className="sr-only"
                            aria-label={`${item.code}: ${value} (${SCALE_LABEL[value]})`}
                          />
                          {value}
                        </label>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            ))}
          </fieldset>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <div className="flex flex-col gap-2">
              <Label htmlFor="suggestions">Saran perbaikan</Label>
              <Textarea id="suggestions" name="suggestions" rows={4} />
              <FieldError messages={state.fieldErrors?.["suggestions"]} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="conclusion">Simpulan validator</Label>
              <select id="conclusion" name="conclusion" required defaultValue="" className={SELECT_CLASS}>
                <option value="" disabled>
                  — Pilih simpulan —
                </option>
                {CONCLUSIONS.map((key) => (
                  <option key={key} value={key}>
                    {CONCLUSION_LABEL[key]}
                  </option>
                ))}
              </select>
              <FieldError messages={state.fieldErrors?.["conclusion"]} />
            </div>
          </div>
        </div>
      )}
    </ActionForm>
  );
}

export function DeleteValidationButton({ id }: { id: string }) {
  return (
    <InlineAction
      action={deleteExpertValidationAction}
      label="Hapus"
      variant="ghost"
      fields={{ id }}
    />
  );
}
