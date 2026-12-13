
/** @format */

"use client";

import { useId, useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { VideoLesson } from "@/features/lessons/components/video-lesson";
import {
  LOCAL_ENGINE_LABEL,
  limitLocalSource,
  localModuleToText,
  prepareLocalCoach,
  prepareLocalModule,
  prepareLocalQuestions,
  prepareLocalSource,
  prepareLocalVideo,
  type LocalMaterial,
  type PreparedLocalSource,
  type SourceExcerpt,
} from "@/lib/agents/local-workbench";

export type LocalAgentWorkbenchProps = { classId: string; material?: LocalMaterial | undefined };

export function LocalAgentWorkbench({ classId, material }: LocalAgentWorkbenchProps) {
  // Reset drafts, cached analysis and video playback on any parent source/class change,
  // including replacing text under the same material id. No effect-triggered generation.
  const sourceKey = useMemo(
    () => JSON.stringify([classId, material?.id, material?.title, material?.text]),
    [classId, material?.id, material?.title, material?.text],
  );
  return <WorkbenchSession key={sourceKey} material={material} />;
}

type Results = {
  module?: ReturnType<typeof prepareLocalModule>;
  questions?: ReturnType<typeof prepareLocalQuestions>;
  video?: ReturnType<typeof prepareLocalVideo>;
  coach?: ReturnType<typeof prepareLocalCoach>;
};

function Excerpt({ excerpt }: { excerpt: SourceExcerpt }) {
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs text-muted-foreground">Kutipan persis · karakter {excerpt.start + 1}–{excerpt.end}</figcaption>
      <blockquote className="whitespace-pre-wrap break-words border-l-2 border-border pl-3 text-sm leading-relaxed">{excerpt.text}</blockquote>
    </figure>
  );
}

function WorkbenchSession({ material }: { material: LocalMaterial | undefined }) {
  const id = useId();
  const [mode, setMode] = useState<"selected" | "paste">(material ? "selected" : "paste");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [prepared, setPrepared] = useState<PreparedLocalSource | null>(null);
  const [results, setResults] = useState<Results>({});
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const input = mode === "selected" && material ? material : { id: "pasted-source", title, text };
  // Only slicing/counting on edits. Parsing and generation occur inside run(), on clicks.
  const source = limitLocalSource(input);
  const usable = source.text.trim().length > 0;
  const actionClass = "h-auto min-h-11 w-full whitespace-normal py-2 sm:w-fit";
  const sourceHint = !usable ? <p className="text-sm text-muted-foreground">
    Tombol belum aktif karena sumber kosong. <a href="#sumber-agen" className="font-medium underline underline-offset-4">Isi atau pilih Sumber kerja</a> terlebih dahulu; tidak memerlukan token AI.
  </p> : null;

  function clearResults() {
    setPrepared(null);
    setResults({});
    setError("");
    setStatus("Sumber berubah; hasil sebelumnya dibersihkan. Jalankan tindakan yang diperlukan.");
  }

  function run<K extends keyof Results>(key: K, create: (source: PreparedLocalSource) => Results[K]) {
    if (!usable) return;
    if (results[key]) {
      setStatus("Hasil untuk sumber ini sudah tersedia; tidak dihitung ulang.");
      return;
    }
    try {
      const analysis = prepared ?? prepareLocalSource(input);
      setPrepared(analysis);
      const result = create(analysis);
      setResults((previous) => ({ ...previous, [key]: result }));
      setError("");
      setStatus("Pratinjau selesai. Periksa hasil dan keterbatasan pada bagian yang dipilih; belum disimpan ke kelas.");
    } catch {
      setError("Pratinjau lokal gagal. Coba sumber berupa paragraf teks yang lebih sederhana; tidak ada data yang disimpan.");
    }
  }

  function downloadModule() {
    if (!results.module?.summary.length) return;
    let url: string | undefined;
    const link = document.createElement("a");
    try {
      url = URL.createObjectURL(new Blob([localModuleToText(results.module)], { type: "text/plain;charset=utf-8" }));
      link.href = url;
      link.download = "draf-modul-mandiri.txt";
      document.body.append(link);
      link.click();
      setError("");
      setStatus("Unduhan TXT disiapkan di peramban; tidak diunggah atau disimpan ke kelas.");
    } catch {
      setError("Unduhan tidak tersedia di peramban ini. Kutipan draf tetap dapat disalin dari halaman.");
    } finally {
      link.remove();
      // Allow the browser to start the download before releasing the local blob URL.
      if (url) {
        const downloadUrl = url;
        window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1_000);
      }
    }
  }

  return (
    <section aria-labelledby="mandiri" className="min-w-0 space-y-8 break-words">
      <header className="space-y-2">
        <h2 id="mandiri" className="scroll-mt-24 font-heading text-h3 font-semibold">Alat dosen mandiri</h2>
        <p className="text-sm font-medium">{LOCAL_ENGINE_LABEL}</p>
        <p className="max-w-reading text-sm text-muted-foreground">
          Empat tindakan terpisah dari satu sumber. Pemrosesan teks berjalan di peramban tanpa Gemini atau pengiriman ke server,
          bukan model AI terlatih dan bukan pengganti Gemini. Hasil sementara tidak disimpan ke database; hilang saat halaman ditutup atau sumber diganti.
        </p>
      </header>

      <div className="space-y-4">
        <fieldset id="sumber-agen" className="scroll-mt-24 space-y-2">
          <legend className="text-sm font-medium">Sumber kerja</legend>
          <div className="flex flex-col gap-2 sm:flex-row sm:gap-6">
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name={`${id}-mode`} checked={mode === "selected"} disabled={!material}
                onChange={() => { setMode("selected"); clearResults(); }} />
              Materi terpilih{material ? `: ${material.title}` : " (belum dimuat; gunakan teks sendiri)"}
            </label>
            <label className="flex min-h-11 items-center gap-2 text-sm">
              <input type="radio" name={`${id}-mode`} checked={mode === "paste"}
                onChange={() => { setMode("paste"); clearResults(); }} />
              Tempel teks sendiri
            </label>
          </div>
        </fieldset>
        {mode === "paste" && (
          <div className="space-y-2">
            <label htmlFor={`${id}-title`} className="text-sm font-medium">Judul sumber (opsional)</label>
            <Input id={`${id}-title`} value={title} maxLength={120} className="min-h-11"
              onChange={(event) => { setTitle(event.target.value); clearResults(); }} />
          </div>
        )}
        <div className="space-y-2">
          <label htmlFor={`${id}-text`} className="text-sm font-medium">{mode === "selected" ? "Teks materi terpilih" : "Teks sumber"}</label>
          <Textarea id={`${id}-text`} value={mode === "selected" ? source.text : text} readOnly={mode === "selected"}
            rows={8} className="max-h-96 min-h-40 [field-sizing:fixed]" aria-describedby={`${id}-coverage ${id}-source-help`}
            onChange={(event) => { setText(event.target.value); clearResults(); }} />
          <p id={`${id}-coverage`} className="text-sm font-medium">{source.coverage}</p>
          <p id={`${id}-source-help`} className="text-xs text-muted-foreground">
            Maksimal 20.000 karakter pertama dipakai untuk setiap tindakan. Tempelan tetap utuh di kotak teks; bagian setelah batas tidak dianalisis.
            Pemilihan kalimat dapat melewatkan tabel, daftar, dan teks pendek/panjang. Tidak ada klaim seluruh materi telah dibaca.
          </p>
        </div>
        <p role="status" className="text-sm text-muted-foreground">{status}</p>
        {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
      </div>

      <section aria-labelledby={`${id}-module`} className="space-y-4 border-t border-border pt-6">
        <h3 id={`${id}-module`} className="font-heading text-h4 font-semibold">Draf modul dan ringkasan</h3>
        <p className="text-sm text-muted-foreground">Kutipan ekstraktif untuk bahan awal modul, bukan penulisan fakta atau tujuan pembelajaran baru.</p>
        {sourceHint}
        <Button type="button" variant="outline" className={actionClass} disabled={!usable} onClick={() => run("module", prepareLocalModule)}>Siapkan draf modul</Button>
        {results.module && (
          <div role="region" className="space-y-4" aria-label="Hasil draf modul">
            <p className="text-sm text-muted-foreground">{results.module.note}</p>
            {results.module.summary.length > 0 && <>
              <h4 className="font-semibold">Ringkasan · kutipan pilihan</h4>
              {results.module.summary.map((excerpt) => <Excerpt key={excerpt.start} excerpt={excerpt} />)}
              <h4 className="font-semibold">Definisi dalam sumber</h4>
              {results.module.definitions.length ? results.module.definitions.map(({ term, excerpt }) => (
                <div key={term} className="space-y-2"><p className="text-sm font-medium">{term}</p><Excerpt excerpt={excerpt} /></div>
              )) : <p className="text-sm">Tidak ada definisi berpola yang dikenali; tidak ditambahkan definisi baru.</p>}
              <Button type="button" variant="outline" className={actionClass} onClick={downloadModule}>Unduh draf TXT</Button>
            </>}
          </div>
        )}
      </section>

      <section aria-labelledby="latihan" className="space-y-4 border-t border-border pt-6">
        <h3 id="latihan" className="scroll-mt-24 font-heading text-h4 font-semibold">Draf latihan campuran</h3>
        <p className="text-sm text-muted-foreground">Target maksimal 5 pilihan ganda + 2 uraian. Kekurangan dilaporkan, tidak diisi dengan soal tanpa kutipan.</p>
        {sourceHint}
        <Button type="button" variant="outline" className={actionClass} disabled={!usable} onClick={() => run("questions", prepareLocalQuestions)}>Buat draf soal campuran</Button>
        {results.questions && (
          <div role="region" className="space-y-4" aria-label="Hasil draf soal">
            <p className="text-sm">Tersedia {results.questions.counts.multipleChoice}/5 pilihan ganda dan {results.questions.counts.essay}/2 uraian.</p>
            <p className="text-sm">Kekurangan: {results.questions.shortage.multipleChoice} pilihan ganda dan {results.questions.shortage.essay} uraian.
              {results.questions.shortage.multipleChoice + results.questions.shortage.essay > 0 && " Sumber atau pola yang lolos pemeriksaan belum cukup. Tambahkan paragraf lengkap dan definisi yang berbeda."}</p>
            <p className="text-sm text-muted-foreground">{results.questions.note}</p>
            <ol className="space-y-6">
              {results.questions.questions.map((question, index) => (
                <li key={`${index}-${question.prompt}`} className="space-y-3 border-l border-border pl-3">
                  <h4 className="text-sm font-semibold">{index + 1}. {question.kind === "pilihan_ganda" ? "Pilihan ganda" : "Uraian"}</h4>
                  <p className="whitespace-pre-wrap text-sm">{question.prompt}</p>
                  {question.kind === "pilihan_ganda" && <ol type="A" className="ml-6 list-[upper-alpha] space-y-1 text-sm">
                    {question.options.map((option, optionIndex) => <li key={optionIndex}>{option}</li>)}
                  </ol>}
                  {question.excerpts.map((excerpt) => <Excerpt key={excerpt.start} excerpt={excerpt} />)}
                  <details className="text-sm">
                    <summary className="cursor-pointer py-2 font-medium">{question.kind === "pilihan_ganda" ? "Kunci usulan — periksa sebelum digunakan" : "Pedoman draf — perlu ditinjau dosen"}</summary>
                    {question.kind === "pilihan_ganda" ? <p className="whitespace-pre-wrap">{String.fromCharCode(65 + question.correctOption)}. {question.options[question.correctOption]}{"\n"}{question.explanation}</p>
                      : <p className="whitespace-pre-wrap">{question.guidance}</p>}
                  </details>
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>

      <section aria-labelledby="video" className="space-y-4 border-t border-border pt-6">
        <h3 id="video" className="scroll-mt-24 font-heading text-h4 font-semibold">Pratinjau video materi</h3>
        <p className="text-sm text-muted-foreground">
          Slide dan naskah lokal, bukan berkas MP4. Tidak diputar otomatis. Suara memakai fitur peramban dan dapat bergantung pada layanan suara daring;
          untuk penggunaan tanpa layanan luar, baca naskah atau gunakan Sebelumnya/Berikutnya tanpa menekan Putar.
        </p>
        {sourceHint}
        <Button type="button" variant="outline" className={actionClass} disabled={!usable} onClick={() => run("video", prepareLocalVideo)}>Pratinjau video</Button>
        {results.video && (results.video.slides.length ? <div role="region" className="min-w-0 space-y-4" aria-label="Hasil pratinjau video">
          <VideoLesson slides={results.video.slides} minutes={results.video.minutes} />
          <details className="text-sm">
            <summary className="cursor-pointer py-2 font-medium">Baca naskah tanpa suara</summary>
            <ol className="space-y-4">{results.video.slides.map((slide, index) => <li key={index} className="space-y-1">
              <h4 className="font-semibold">{index + 1}. {slide.heading}</h4><p className="whitespace-pre-wrap">{slide.narration}</p>
            </li>)}</ol>
          </details>
        </div> : <p className="text-sm">Belum cukup kalimat untuk video. Gunakan setidaknya dua kalimat lengkap yang dapat dikenali.</p>)}
      </section>

      <section id="coach" aria-labelledby={`${id}-coach`} className="scroll-mt-24 space-y-4 border-t border-border pt-6">
        <h3 id={`${id}-coach`} className="font-heading text-h4 font-semibold">Panduan coach dosen</h3>
        <p className="text-sm text-muted-foreground">Pertanyaan berpikir kritis untuk memandu diskusi sumber, tanpa jawaban akhir atau nilai mahasiswa.</p>
        {sourceHint}
        <Button type="button" variant="outline" className={actionClass} disabled={!usable} onClick={() => run("coach", prepareLocalCoach)}>Pratinjau coach dosen</Button>
        {results.coach && <div role="region" className="space-y-4" aria-label="Hasil panduan coach">
          <p className="text-sm text-muted-foreground">{results.coach.note}</p>
          {!results.coach.questions.length && <p className="text-sm">Belum ada kutipan yang dapat dipakai. Tempel paragraf lengkap sebelum menyusun panduan.</p>}
          <ol className="space-y-6">{results.coach.questions.map(({ skill, prompt, excerpt }) => <li key={skill} className="space-y-2">
            <h4 className="text-sm font-semibold">{skill}</h4><Excerpt excerpt={excerpt} /><p className="text-sm">{prompt}</p>
          </li>)}</ol>
        </div>}
      </section>
    </section>
  );
}