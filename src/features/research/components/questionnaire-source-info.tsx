/** @format */
import type { QuestionnaireSource } from "@/lib/research/questionnaire-source";

export function QuestionnaireSourceInfo({ source }: { source: QuestionnaireSource | null | undefined }) {
  if (!source) return <p className="text-sm text-muted-foreground">Formulir operasional / arsip lama; tidak memiliki metadata sumber proposal. Bukan klaim instrumen tervalidasi ilmiah.</p>;
  return <section className="space-y-2 border-y border-border py-4 text-sm" aria-label="Sumber instrumen">
    <p className="font-medium">Lampiran {source.appendix} · {source.ratedItems} butir berskala 1–{source.ratingMax} · {source.phase === "analysis" ? "Analisis kebutuhan" : "Respons setelah pengalaman penggunaan"}</p>
    <p className="text-muted-foreground">Transkripsi naskah proposal, bukan bukti validitas atau reliabilitas empiris. Skor respons tidak dengan sendirinya menetapkan kepraktisan model.</p>
    <details>
      <summary className="cursor-pointer py-2 underline underline-offset-4">Lihat sumber dan keterlacakan butir</summary>
      <dl className="space-y-2 py-2 text-muted-foreground">
        <div><dt className="font-medium text-foreground">Dokumen</dt><dd>{source.document}</dd></div>
        <div><dt className="font-medium text-foreground">Lokasi naskah</dt><dd>Lampiran {source.appendix} · {source.table} · {source.paragraphRange}</dd></div>
        <div><dt className="font-medium text-foreground">SHA-256 dokumen</dt><dd className="break-all font-mono text-xs">{source.sha256}</dd></div>
      </dl>
    </details>
  </section>;
}