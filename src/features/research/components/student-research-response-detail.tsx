/** @format */
import type { StudentResearchResponse } from "@/server/repositories/student-research-forms";
import { ratingLabels, ratingMaximum } from "@/lib/research/questionnaire-source";
import { QuestionnaireSourceInfo } from "./questionnaire-source-info";
import { ProposalQuestionnaireScore } from "./proposal-questionnaire-score";

export function StudentResearchResponseDetail({ response }: { response: StudentResearchResponse }) {
  const identity = response.identity_snapshot;
  return <div className="space-y-8">
    {response.withdrawn_at && <section role="status" className="space-y-2 border-y border-border py-4 text-sm"><h2 className="font-semibold">Persetujuan ditarik</h2><p>Ditarik pada {response.withdrawn_at}. Tidak berdampak pada nilai atau kedudukan akademik. Jawaban tetap terkunci dan dikeluarkan dari ekspor berikutnya.</p></section>}
    <QuestionnaireSourceInfo source={response.form_snapshot.source_metadata} />
    <ProposalQuestionnaireScore response={response} />
    {identity && <section className="space-y-3" aria-label="Identitas saat pengiriman">
      <h2 className="text-lg font-semibold">Identitas saat pengiriman</h2>
      <dl className="grid gap-x-8 gap-y-3 text-sm sm:grid-cols-2">
        <div><dt className="text-muted-foreground">Nama akun</dt><dd>{identity.full_name}</dd></div>
        <div><dt className="text-muted-foreground">Nomor identitas akun</dt><dd>{identity.identifier}</dd></div>
        <div><dt className="text-muted-foreground">Institusi akun / tenant</dt><dd>{identity.account_institution_name}</dd></div>
        <div><dt className="text-muted-foreground">Sumber identitas</dt><dd>Profil akun terautentikasi, disalin saat kirim final</dd></div>
      </dl>
    </section>}
    <section className="space-y-3 border-t border-border pt-6" aria-label="Afiliasi responden">
      <h2 className="text-lg font-semibold">Afiliasi yang dilaporkan responden</h2>
      <dl className="grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-muted-foreground">Universitas asal</dt><dd>{response.affiliation.university || "Belum diisi"}</dd></div>
        <div><dt className="text-muted-foreground">Fakultas</dt><dd>{response.affiliation.faculty || "Belum diisi"}</dd></div>
        <div><dt className="text-muted-foreground">Program studi</dt><dd>{response.affiliation.program || "Belum diisi"}</dd></div>
      </dl>
      <p className="text-sm text-muted-foreground">Pernyataan responden, bukan verifikasi institusi. Dapat berbeda dari institusi akun; tidak diturunkan dari program kelas.</p>
    </section>
    <section className="space-y-4 border-t border-border pt-6" aria-label="Seluruh jawaban">
      <h2 className="text-lg font-semibold">Seluruh jawaban · versi {response.form_snapshot.version}</h2>
      <p className="whitespace-pre-wrap text-sm text-muted-foreground">{response.form_snapshot.instructions}</p>
      {response.form_snapshot.questions.map((q, index) => <div key={q.id} className="space-y-2 border-b border-border pb-4">
        <h3 className="text-sm font-medium">{index + 1}. {q.text}</h3>
        <p className="text-xs text-muted-foreground">{q.type === "rating" ? `Penilaian 1–${ratingMaximum(q)}` : "Teks · tidak diberi skor"} · {q.required ? "Wajib" : "Opsional"} · {q.id}{q.indicator ? ` · ${q.indicator}` : ""}{q.sourceParagraph ? ` · Sumber ${q.sourceParagraph}` : ""}</p>
        <p className="whitespace-pre-wrap break-words text-sm">{response.answers[q.id] === undefined || response.answers[q.id] === "" ? "Tidak dijawab" : response.answers[q.id]}</p>
        {q.type === "rating" && typeof response.answers[q.id] === "number" && <p className="text-xs text-muted-foreground">{ratingLabels(q)[Number(response.answers[q.id]) - 1]}</p>}
      </div>)}
    </section>
    {response.status === "submitted" && <section className="space-y-2 text-sm" aria-label="Persetujuan pengiriman">
      <h2 className="font-semibold">Persetujuan dan pengiriman final</h2>
      <p>{response.consent_statement}</p>
      <p className="text-muted-foreground">Versi persetujuan: {response.consent_version}. Diberikan: {response.attested_at}. Dikirim: {response.submitted_at}.</p>
      <p>Jawaban final terkunci. Admin maupun responden tidak dapat mengubahnya.</p>
    </section>}
  </div>;
}