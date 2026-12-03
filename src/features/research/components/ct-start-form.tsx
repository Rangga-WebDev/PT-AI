/** @format */
"use client";

import { startCtTestAction } from "@/actions/research/respondents";
import { Label } from "@/components/ui/label";
import { ActionForm } from "@/features/administration/components/action-form";

/** Client boundary: ActionForm's render-function child cannot be passed from a Server Component. */
export function CtStartForm({ label, classes }: { label: string; classes: { id: string; name: string; courseName: string }[] }) {
  return (
    <ActionForm action={startCtTestAction} submitLabel={label}>
      {() => (
        <div className="flex max-w-md flex-col gap-2">
          <Label htmlFor="classId">Kelas Anda (boleh dikosongkan)</Label>
          <select id="classId" name="classId" defaultValue="" className="h-11 rounded-lg border border-input bg-transparent px-2.5 text-sm">
            <option value="">Belum bergabung kelas / tanpa kelas</option>
            {classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} · {c.courseName}
              </option>
            ))}
          </select>
        </div>
      )}
    </ActionForm>
  );
}
