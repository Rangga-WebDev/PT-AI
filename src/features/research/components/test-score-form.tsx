/** @format */

"use client";

import { useMemo, useState } from "react";

import {
  deleteTestScoreAction,
  saveTestScoreAction,
} from "@/actions/research/critical-thinking-test";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  ActionForm,
  FieldError,
  InlineAction,
} from "@/features/administration/components/action-form";
import { gradeWithValidator } from "@/lib/assessment/validator-grader";
import { SheetCodeLoader } from "@/features/research/components/respondent-form";
import {
  GROUPS,
  ITEMS,
  PASSAGES,
  scoreSheet,
  type SheetMarks,
  type TestSet,
} from "@/lib/research/critical-thinking-test";

const SELECT_CLASS =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const EMPTY: SheetMarks = Object.fromEntries(
  ITEMS.map((item) => [String(item.no), { u: [false, false, false, false], blank: false }]),
) as SheetMarks;

export function TestScoreForm({ codes = [] }: { codes?: { sheetCode: string; testSet: string }[] }) {
  const [marks, setMarks] = useState<SheetMarks>(EMPTY);
  const scored = useMemo(() => scoreSheet(marks), [marks]);
  const [testSet, setTestSet] = useState<TestSet>("A");
  const [sheetCode, setSheetCode] = useState("");
  const [answers, setAnswers] = useState<Record<number, string>>({});
  const [suggested, setSuggested] = useState<Record<number, string>>({});

  /** Agen validator: menandai unsur U1–U4 dari jawaban yang ditempel; penilai tetap memeriksa. */
  function suggest(no: number, answer: string, set: TestSet = testSet) {
    setAnswers((prev) => ({ ...prev, [no]: answer }));
    const item = ITEMS.find((i) => i.no === no)!;
    const passage = PASSAGES.find((p) => p.no === item.passage);
    if (!answer.trim()) {
      setSuggested((prev) => ({ ...prev, [no]: "" }));
      return;
    }
    const g = gradeWithValidator({ answer, skill: item.skill, sourceText: passage?.text[set] });
    setMarks((prev) => ({
      ...prev,
      [String(no)]: { u: g.elements.map((e) => e.met) as [boolean, boolean, boolean, boolean], blank: g.blank },
    }));
    setSuggested((prev) => ({ ...prev, [no]: g.feedback }));
  }

  function toggle(no: number, k: number | "blank") {
    setMarks((prev) => {
      const cur = prev[String(no)]!;
      const next =
        k === "blank"
          ? { u: [false, false, false, false] as [boolean, boolean, boolean, boolean], blank: !cur.blank }
          : { u: cur.u.map((v, i) => (i === k ? !v : v)) as [boolean, boolean, boolean, boolean], blank: false };
      return { ...prev, [String(no)]: next };
    });
  }

  return (
    <div className="flex flex-col gap-4">
    <SheetCodeLoader
      codes={codes}
      onLoaded={(v) => {
        setTestSet(v.testSet);
        setSheetCode(v.code);
        setMarks(EMPTY);
        for (const item of ITEMS) suggest(item.no, v.answers[String(item.no)] ?? "", v.testSet);
      }}
    />
    <ActionForm action={saveTestScoreAction} submitLabel="Simpan skor lembar">
      {(state) => (
        <div className="flex flex-col gap-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="flex flex-col gap-2">
              <Label htmlFor="testSet">Perangkat</Label>
              <select
                id="testSet"
                name="testSet"
                value={testSet}
                onChange={(e) => setTestSet(e.target.value as TestSet)}
                className={SELECT_CLASS}
              >
                <option value="A">A — Pratest</option>
                <option value="B">B — Pascates</option>
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="group">Kelompok</Label>
              <select id="group" name="group" defaultValue="eksperimen" className={SELECT_CLASS}>
                {GROUPS.map((g) => (
                  <option key={g} value={g}>
                    {g[0]!.toUpperCase() + g.slice(1)}
                  </option>
                ))}
              </select>
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="sheetCode">Kode lembar jawaban</Label>
              <Input
                id="sheetCode"
                name="sheetCode"
                placeholder="mis. A-017"
                required
                value={sheetCode}
                onChange={(e) => setSheetCode(e.target.value)}
              />
              <FieldError messages={state.fieldErrors?.["sheetCode"]} />
            </div>
            <div className="flex flex-col gap-2">
              <Label htmlFor="raterNo">Penilai ke-</Label>
              <select id="raterNo" name="raterNo" defaultValue="1" className={SELECT_CLASS}>
                <option value="1">1 (utama)</option>
                <option value="2">2 (kedua)</option>
              </select>
            </div>
            <div className="flex flex-col gap-2 md:col-span-2">
              <Label htmlFor="raterName">Kode penilai</Label>
              <Input id="raterName" name="raterName" placeholder="mis. P1-Ahmad" required />
              <FieldError messages={state.fieldErrors?.["raterName"]} />
            </div>
          </div>

          <p className="text-sm text-muted-foreground">
            Centang unsur yang isinya tepat dan dinyatakan tersurat. Skor: 4 unsur = 4, 3 = 3, 2 = 2, paling banyak satu
            unsur tetapi berkaitan = 1, tidak menjawab/tidak berkaitan = 0. Butir 6 dan 12 otomatis 0 (kode K) bila
            butir 5 atau 11 berskor 0.
          </p>

          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full min-w-[52rem] text-sm">
              <thead className="bg-surface-active/60 text-left">
                <tr>
                  <th scope="col" className="px-3 py-2 font-medium">Butir</th>
                  <th scope="col" className="px-3 py-2 font-medium">Unsur yang dinilai</th>
                  <th scope="col" className="px-3 py-2 text-center font-medium">Kosong / tidak berkaitan</th>
                  <th scope="col" className="px-3 py-2 text-center font-medium">Skor</th>
                </tr>
              </thead>
              <tbody>
                {ITEMS.map((item) => {
                  const m = marks[String(item.no)]!;
                  const k = scored.kCodes.includes(item.no);
                  return (
                    <tr key={item.no} className="border-t border-border align-top">
                      <td className="px-3 py-2">
                        <span className="font-mono">{item.no}</span>
                        <span className="block text-xs text-muted-foreground">{item.skill}</span>
                      </td>
                      <td className="px-3 py-2">
                        <ul className="flex flex-col gap-1.5">
                          {item.elements.map((text, i) => (
                            <li key={i}>
                              <label className="flex cursor-pointer items-start gap-2">
                                <input
                                  type="checkbox"
                                  name={`i${item.no}_u${i + 1}`}
                                  checked={m.u[i]}
                                  disabled={m.blank}
                                  onChange={() => toggle(item.no, i)}
                                  className="mt-0.5 size-4"
                                />
                                <span>
                                  <span className="mr-1 font-mono text-xs text-muted-foreground">U{i + 1}</span>
                                  {text}
                                </span>
                              </label>
                            </li>
                          ))}
                        </ul>
                        <details className="mt-2">
                          <summary className="cursor-pointer text-xs text-muted-foreground">
                            Tempel jawaban mahasiswa untuk saran agen validator
                          </summary>
                          <Textarea
                            aria-label={`Jawaban butir ${item.no}`}
                            rows={3}
                            className="mt-2"
                            value={answers[item.no] ?? ""}
                            onChange={(e) => suggest(item.no, e.target.value)}
                          />
                          {suggested[item.no] ? (
                            <p className="mt-1 text-xs text-muted-foreground">
                              Saran agen: {suggested[item.no]} Periksa dan ubah centang bila perlu.
                            </p>
                          ) : null}
                        </details>
                      </td>
                      <td className="px-3 py-2 text-center">
                        <input
                          type="checkbox"
                          name={`i${item.no}_blank`}
                          checked={m.blank}
                          onChange={() => toggle(item.no, "blank")}
                          aria-label={`Butir ${item.no} kosong atau tidak berkaitan`}
                          className="size-4"
                        />
                      </td>
                      <td className="px-3 py-2 text-center font-mono">
                        {scored.items[item.no]}
                        {k ? <span className="ml-1 text-xs text-destructive">K</span> : null}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot className="border-t border-border bg-surface-active/40">
                <tr>
                  <td className="px-3 py-2 font-medium" colSpan={3}>
                    Skor total (maks. 48) · Nilai = skor ÷ 48 × 100
                  </td>
                  <td className="px-3 py-2 text-center font-mono font-semibold">
                    {scored.total} · {scored.grade.toFixed(1).replace(".", ",")}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="flex flex-col gap-2">
            <Label htmlFor="note">Catatan penilai</Label>
            <Textarea id="note" name="note" rows={3} />
          </div>
        </div>
      )}
    </ActionForm>
    </div>
  );
}

export function DeleteTestScoreButton({ id }: { id: string }) {
  return <InlineAction action={deleteTestScoreAction} label="Hapus" variant="ghost" fields={{ id }} />;
}
