/** @format */
"use client";

import { useState } from "react";
import { withdrawStudentResearchResponseAction } from "@/actions/research/student-forms";
import { Button } from "@/components/ui/button";
import { ActionForm } from "@/features/administration/components/action-form";
import type { QuestionnaireAudience } from "@/lib/research/questionnaire-source";

export function StudentResearchWithdrawal({ formId, responseId, audience }: { formId: string; responseId: string; audience: QuestionnaireAudience }) {
  const [confirming, setConfirming] = useState(false);
  return <section className="space-y-3 border-t border-border pt-6" aria-label="Penarikan persetujuan">
    <h2 className="text-lg font-semibold">Hak menarik persetujuan</h2>
    <p className="text-sm text-muted-foreground">Sukarela dan tanpa dampak terhadap nilai atau kedudukan akademik. Penarikan tidak membuka atau mengubah jawaban final; kiriman dikeluarkan dari ekspor berikutnya. Berkas yang sudah diunduh sebelumnya tidak otomatis terhapus.</p>
    {!confirming ? <Button type="button" variant="outline" onClick={() => setConfirming(true)}>Tarik persetujuan penelitian</Button> : <ActionForm action={withdrawStudentResearchResponseAction} submitLabel="Konfirmasi penarikan persetujuan" submitVariant="outline">
      {() => <>
        <input type="hidden" name="audience" value={audience} />
        <input type="hidden" name="formId" value={formId} />
        <input type="hidden" name="responseId" value={responseId} />
        <label className="flex min-h-11 items-start gap-3 text-sm"><input type="checkbox" name="confirmed" className="mt-1" required /><span>Saya mengonfirmasi penarikan persetujuan untuk kiriman ini. Jawaban tetap terkunci dan tidak disertakan pada ekspor berikutnya.</span></label>
        <Button type="button" variant="ghost" onClick={() => setConfirming(false)}>Batal, pertahankan persetujuan</Button>
      </>}
    </ActionForm>}
  </section>;
}