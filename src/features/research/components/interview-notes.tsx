/** @format */

"use client";

import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

import { saveInterviewAction } from "@/actions/research/interviews";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  INTERVIEW_GUIDES,
  type InterviewKey,
} from "@/content/instruments/questionnaires";
import type { InterviewNoteView } from "@/lib/research/instrument-types";

const selectClass =
  "h-9 rounded-lg border border-input bg-transparent px-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/50";

const GUIDE_KEYS = Object.keys(INTERVIEW_GUIDES) as InterviewKey[];

interface Draft {
  id: string | null;
  classId: string;
  guideKey: InterviewKey;
  interviewee: string;
  answers: Record<string, string>;
  summary: string;
}

export function InterviewNotes({
  classes,
  notes,
}: {
  classes: { id: string; label: string }[];
  notes: InterviewNoteView[];
}) {
  const router = useRouter();
  const empty = (): Draft => ({
    id: null,
    classId: classes[0]?.id ?? "",
    guideKey: GUIDE_KEYS[0]!,
    interviewee: "",
    answers: {},
    summary: "",
  });
  const [draft, setDraft] = useState<Draft>(empty);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();
  const guide = INTERVIEW_GUIDES[draft.guideKey];

  function save() {
    setError(null);
    setNotice(null);
    startTransition(async () => {
      const result = await saveInterviewAction(draft);
      if (result.error || !result.data) {
        setError(result.error ?? "Gagal menyimpan.");
        return;
      }
      setDraft((current) => ({ ...current, id: result.data!.id }));
      setNotice("Catatan tersimpan.");
      router.refresh();
    });
  }

  function edit(note: InterviewNoteView) {
    setDraft({
      id: note.id,
      classId: note.classId,
      guideKey: note.guideKey,
      interviewee: note.interviewee,
      answers: note.answers,
      summary: note.summary ?? "",
    });
    setNotice(null);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  return (
    <div className="flex flex-col gap-8">
      <div data-slot="interview-form" className="flex flex-col gap-4">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="interview-class">Kelas</Label>
            <select
              id="interview-class"
              className={selectClass}
              value={draft.classId}
              onChange={(event) =>
                setDraft({ ...draft, classId: event.target.value })
              }
            >
              {classes.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="interview-guide">Pedoman</Label>
            <select
              id="interview-guide"
              className={selectClass}
              value={draft.guideKey}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  guideKey: event.target.value as InterviewKey,
                })
              }
            >
              {GUIDE_KEYS.map((key) => (
                <option key={key} value={key}>
                  {INTERVIEW_GUIDES[key].title}
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-col gap-1.5">
            <Label htmlFor="interview-person">Narasumber</Label>
            <Input
              id="interview-person"
              value={draft.interviewee}
              onChange={(event) =>
                setDraft({ ...draft, interviewee: event.target.value })
              }
            />
          </div>
        </div>
        <p className="text-xs text-subtle">Waktu: {guide.when}</p>

        {guide.questions.map((question) => (
          <div key={question.code} className="flex flex-col gap-1.5">
            <Label htmlFor={`interview-${question.code}`}>
              <span className="font-mono text-xs">{question.code}</span>{" "}
              {question.text}
            </Label>
            <Textarea
              id={`interview-${question.code}`}
              rows={3}
              maxLength={8000}
              value={draft.answers[question.code] ?? ""}
              onChange={(event) =>
                setDraft({
                  ...draft,
                  answers: {
                    ...draft.answers,
                    [question.code]: event.target.value,
                  },
                })
              }
            />
          </div>
        ))}

        <div className="flex flex-col gap-1.5">
          <Label htmlFor="interview-summary">Ringkasan dan tindak lanjut</Label>
          <Textarea
            id="interview-summary"
            rows={3}
            maxLength={8000}
            value={draft.summary}
            onChange={(event) =>
              setDraft({ ...draft, summary: event.target.value })
            }
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <Button disabled={isPending || !draft.classId} onClick={save}>
            {draft.id ? "Perbarui catatan" : "Simpan catatan"}
          </Button>
          {draft.id ? (
            <Button
              variant="outline"
              disabled={isPending}
              onClick={() => {
                setDraft(empty());
                setNotice(null);
              }}
            >
              Catatan baru
            </Button>
          ) : null}
          {error ? (
            <span role="alert" className="text-sm text-destructive">
              {error}
            </span>
          ) : null}
          {notice ? (
            <span className="text-sm text-muted-foreground">{notice}</span>
          ) : null}
        </div>
      </div>

      {notes.length > 0 ? (
        <ul className="flex flex-col divide-y divide-border border-y border-border">
          {notes.map((note) => (
            <li key={note.id} className="flex flex-col gap-2 py-4 text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="flex flex-col">
                  <span className="font-medium">
                    {INTERVIEW_GUIDES[note.guideKey]?.title ?? note.guideKey} ·{" "}
                    {note.interviewee}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {note.classCode} · {note.className} · oleh{" "}
                    {note.interviewer} ·{" "}
                    {new Date(note.updatedAt).toLocaleString("id-ID")}
                  </span>
                </span>
                {note.mine ? (
                  <Button size="sm" variant="outline" onClick={() => edit(note)}>
                    Ubah
                  </Button>
                ) : null}
              </div>
              <details>
                <summary className="cursor-pointer text-muted-foreground">
                  Lihat jawaban
                </summary>
                <dl className="mt-2 flex flex-col gap-2">
                  {(INTERVIEW_GUIDES[note.guideKey]?.questions ?? []).map(
                    (question) => (
                      <div key={question.code}>
                        <dt className="text-xs text-subtle">
                          {question.code} {question.text}
                        </dt>
                        <dd className="whitespace-pre-line">
                          {note.answers[question.code] || "–"}
                        </dd>
                      </div>
                    ),
                  )}
                  {note.summary ? (
                    <div>
                      <dt className="text-xs text-subtle">Ringkasan</dt>
                      <dd className="whitespace-pre-line">{note.summary}</dd>
                    </div>
                  ) : null}
                </dl>
              </details>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
