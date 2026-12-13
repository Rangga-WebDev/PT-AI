/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import type { ReactNode } from "react";

const guard=vi.fn(),detail=vi.fn(),list=vi.fn(),material=vi.fn();
vi.mock("server-only",()=>({}));
vi.mock("@/lib/supabase/auth",()=>({requireLecturerOfClass:guard}));
vi.mock("@/server/repositories/classes",()=>({getClassDetail:detail}));
vi.mock("@/server/repositories/materials",()=>({getReadableMaterial:material,listClassMaterials:list}));
vi.mock("@/features/agents/components/local-agent-workbench",()=>({LocalAgentWorkbench:()=>null}));
vi.mock("@/features/agents/components/run-grading-panel",()=>({RunGradingPanel:()=>null}));
vi.mock("@/features/classes/components/class-shell",()=>({ClassShell:({children}:{children:ReactNode})=><div>{children}</div>}));
vi.mock("next/navigation",()=>({notFound:()=>{throw new Error('not-found');}}));
const {default:Page}=await import("@/app/(protected)/app/lecturer/classes/[classId]/agents/page");
const id="11111111-1111-4111-8111-111111111111",mid="22222222-2222-4222-8222-222222222222";
beforeEach(()=>{vi.clearAllMocks();guard.mockResolvedValue({id:'lecturer'});detail.mockResolvedValue({id,name:'kelas'});list.mockResolvedValue([]);material.mockResolvedValue({id:mid,classId:id,title:'modul',text:'Materi'});});
describe("batas pratinjau dosen",()=>{
 it("menolak sebelum membaca materi ketika bukan dosen kelas",async()=>{
  guard.mockRejectedValue(new Error('forbidden'));
  await expect(Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({material:mid})})).rejects.toThrow('forbidden');
  expect(list).not.toHaveBeenCalled();expect(material).not.toHaveBeenCalled();
 });
 it("menolak materi milik kelas lain",async()=>{
  material.mockResolvedValue({classId:'other'});
  await expect(Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({material:mid})})).rejects.toThrow('not-found');
 });
 it("alat tempel teks tersedia tanpa materi yang diunggah",async()=>{
    const page=await Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({})});
    expect(renderToStaticMarkup(page)).toContain('Tempel teks sendiri pada Sumber kerja');
  expect(material).not.toHaveBeenCalled();
 });
 it("pintasan tanpa query memuat materi terbaca pertama dengan pemberitahuan",async()=>{
    list.mockResolvedValue([{id:'pending',title:'Belum selesai',extractionStatus:'pending'},{id:mid,title:'modul',extractionStatus:'succeeded'}]);
    const page=await Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({})});
    expect(material).toHaveBeenCalledExactlyOnceWith(mid);
    const html=renderToStaticMarkup(page);
    expect(html).toContain('Materi awal dimuat otomatis');
    expect(html).toContain('Pemrosesan baru berjalan setelah tombol agen ditekan');
 });
 it("pilihan eksplisit tidak diganti oleh materi awal otomatis",async()=>{
    const other='33333333-3333-4333-8333-333333333333';
    list.mockResolvedValue([{id:other,title:'Awal',extractionStatus:'succeeded'},{id:mid,title:'Pilihan',extractionStatus:'succeeded'}]);
    const page=await Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({material:mid})});
    expect(material).toHaveBeenCalledExactlyOnceWith(mid);
    expect(renderToStaticMarkup(page)).not.toContain('Materi awal dimuat otomatis');
 });
 it("hasil pemuatan otomatis tetap harus berasal dari kelas yang diizinkan",async()=>{
    list.mockResolvedValue([{id:mid,title:'modul',extractionStatus:'succeeded'}]);
    material.mockResolvedValue({id:mid,classId:'other',text:'Tidak boleh dikirim ke klien'});
    await expect(Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({})})).rejects.toThrow('not-found');
 });
 it("materi otomatis yang hilang atau kosong tidak memblokir tempelan",async()=>{
    list.mockResolvedValue([{id:mid,title:'modul',extractionStatus:'succeeded'}]);
    material.mockResolvedValue(null);
    const page=await Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({})});
    expect(renderToStaticMarkup(page)).toContain('Tombol agen aktif setelah sumber terisi');
 });
});