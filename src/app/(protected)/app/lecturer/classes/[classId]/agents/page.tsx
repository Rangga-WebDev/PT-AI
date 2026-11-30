/** @format */

import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";

import { ClassShell } from "@/features/classes/components/class-shell";
import { LocalAgentWorkbench } from "@/features/agents/components/local-agent-workbench";
import { RunGradingPanel } from "@/features/agents/components/run-grading-panel";
import { lecturerClassNav } from "@/lib/classes/navigation";
import { requireLecturerOfClass } from "@/lib/supabase/auth";
import { getClassDetail } from "@/server/repositories/classes";
import { getReadableMaterial, listClassMaterials } from "@/server/repositories/materials";

export default async function ClassAgentsPage({params,searchParams}: PageProps<"/app/lecturer/classes/[classId]/agents">) {
  const {classId} = await params;
  await requireLecturerOfClass(classId);
  const query = await searchParams;
  const selected = typeof query.material === "string" ? query.material : undefined;
  if (selected && !z.string().uuid().safeParse(selected).success) notFound();
  const [classItem, materials, material] = await Promise.all([
    getClassDetail(classId), listClassMaterials(classId), selected ? getReadableMaterial(selected) : null,
  ]);
  if (!classItem || (selected && (!material || material.classId !== classId))) notFound();
  return <ClassShell classItem={classItem} items={lecturerClassNav(classId)} overviewHref={`/app/lecturer/classes/${classId}`}>
    <div className="min-w-0 space-y-8">
      <header className="space-y-2"><h2 className="font-heading text-h3 font-semibold">Agen untuk {classItem.name}</h2>
        <Link href="/app/lecturer/agents" className="text-sm underline">Semua pintasan agen dosen</Link>
      </header>
      <form method="get" className="flex flex-col items-start gap-3 sm:flex-row sm:items-end">
        <div className="flex min-w-0 flex-col gap-2">
          <label htmlFor="agent-material" className="text-sm font-medium">Materi kelas untuk pratinjau</label>
          <select id="agent-material" name="material" defaultValue={selected ?? ""} className="min-h-11 max-w-full rounded-lg border border-input bg-card px-3 text-sm" required>
            <option value="" disabled>Pilih materi yang sudah dibaca</option>
            {materials.map(m=><option key={m.id} value={m.id} disabled={m.extractionStatus!=="succeeded"}>{m.title}{m.extractionStatus!=="succeeded"?" — belum terbaca":""}</option>)}
          </select>
        </div>
        <button type="submit" className="min-h-11 rounded-lg border border-input px-4 text-sm font-medium" disabled={!materials.some(m=>m.extractionStatus==="succeeded")}>Muat materi</button>
        <Link href={`/app/lecturer/classes/${classId}/materials`} className="py-2 text-sm underline">Unggah / baca ulang materi</Link>
      </form>
      {selected && !material?.text && <p role="status" className="text-sm">Materi belum memiliki teks yang terbaca. Baca ulang dokumen di Materi atau tempel teks sendiri.</p>}
      <LocalAgentWorkbench classId={classId} {...(material?.text ? {material:{id:material.id,title:material.title,text:material.text}} : {})} />
      <RunGradingPanel key={classId} classId={classId}/>
    </div>
  </ClassShell>;
}