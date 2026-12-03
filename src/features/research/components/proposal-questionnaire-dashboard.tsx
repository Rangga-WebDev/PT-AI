/** @format */
import Link from "next/link";
import { PROPOSAL_QUESTIONNAIRES } from "@/lib/research/proposal-questionnaires";
import type { QuestionnaireAudience } from "@/lib/research/questionnaire-source";
import { listOwnResearchResponses, listResearchForms, researchContext } from "@/server/repositories/student-research-forms";
import { StudentResearchList } from "./student-research-list";

/** Deliberately independent of enrollment, teaching assignments, and academic review. */
export async function ProposalQuestionnaireDashboard({ audience }: { audience: QuestionnaireAudience }) {
  const context = await researchContext(audience);
  const [forms, responses] = await Promise.all([listResearchForms(context), listOwnResearchResponses(context)]);
  const definitions = PROPOSAL_QUESTIONNAIRES.filter((definition) => definition.audience === audience);
  const available = definitions.flatMap((definition) => forms.filter((form) => form.system_key === definition.systemKey));
  const missing = definitions.filter((definition) => !available.some((form) => form.system_key === definition.systemKey));
  return <div className="space-y-3">
    <p className="max-w-3xl text-sm text-muted-foreground">{audience === "student" ? "Angket Analisis Kebutuhan diisi sebelum pengalaman penggunaan; Angket Respons setelah pengalaman pembelajaran. Keduanya tersedia tanpa kelas atau persetujuan dosen." : "Isi Angket Respons Dosen setelah menerapkan model. Ini respons Anda sendiri, terpisah dari lembar ahli A–E dan unggahan hasil validator; bukan akses ke jawaban mahasiswa."} Keikutsertaan sukarela, tanpa dampak akademik.</p>
    <StudentResearchList forms={available} responses={responses} audience={audience} headingLevel="h3" />
    {missing.map((definition) => <p key={definition.systemKey} className="border-b border-border py-3 text-sm">{definition.title} · Lampiran {definition.sourceMetadata.appendix} · Skala 1–5 · Belum tersedia di institusi akun. Tidak ada jawaban otomatis.</p>)}
    <Link href={`/app/${audience}/research-forms`} className="inline-flex min-h-11 items-center text-sm underline underline-offset-4">Semua angket {audience === "student" ? "mahasiswa" : "dosen"} & riwayat kiriman</Link>
  </div>;
}