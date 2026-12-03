/** @format */
import { scoreProposalQuestionnaire } from "@/lib/research/questionnaire-scoring";
import type { StudentResearchResponse } from "@/server/repositories/student-research-forms";

export function ProposalQuestionnaireScore({ response }: { response: StudentResearchResponse }) {
  const score = scoreProposalQuestionnaire(response);
  if (!score) return null;
  const format = (value: number) => value.toLocaleString("id-ID", { maximumFractionDigits: 2 });
  return <section aria-label="Ringkasan angket sesuai proposal" className="space-y-3 border-t border-border pt-6">
    <h2 className="text-lg font-semibold">{score.label} · bukan nilai akademik</h2>
    <p className="text-sm">{score.answered}/{score.items} butir terjawab · skor {score.total}/{score.maximum}{score.percentage !== null ? ` · ${format(score.percentage)}%` : " · Belum lengkap; persentase tidak dihitung"}{score.category ? ` · ${score.category}` : ""}</p>
    {!!score.dimensions.length && <dl className="grid gap-3 text-sm sm:grid-cols-3">{score.dimensions.map((part) => <div key={part.label}><dt className="text-muted-foreground">{part.label}</dt><dd>{part.total}/{part.maximum}{part.percentage === null ? " · Belum lengkap" : ` · ${format(part.percentage)}%`}</dd></div>)}</dl>}
    <p className="text-sm text-muted-foreground">{score.interpretation} Butir saran tidak masuk perhitungan.</p>
    {score.purpose !== "student_needs" && <p className="text-xs text-muted-foreground">Bab III, Tabel 3.13: P = skor perolehan / skor maksimum × 100%. Batas respons praktis ≥61%, sangat praktis ≥81%. Nilai desimal dibandingkan sebelum pembulatan (61–&lt;81 dan 81–100); nilai 60,99% tidak dianggap memenuhi 61%. Ini operasionalisasi batas interval bilangan bulat pada tabel.</p>}
  </section>;
}