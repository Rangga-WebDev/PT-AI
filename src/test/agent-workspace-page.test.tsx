/** @format */
import { beforeEach, describe, expect, it, vi } from "vitest";

const guard=vi.fn(),detail=vi.fn(),list=vi.fn(),material=vi.fn();
vi.mock("server-only",()=>({}));
vi.mock("@/lib/supabase/auth",()=>({requireLecturerOfClass:guard}));
vi.mock("@/server/repositories/classes",()=>({getClassDetail:detail}));
vi.mock("@/server/repositories/materials",()=>({getReadableMaterial:material,listClassMaterials:list}));
vi.mock("@/features/agents/components/local-agent-workbench",()=>({LocalAgentWorkbench:()=>null}));
vi.mock("@/features/agents/components/run-grading-panel",()=>({RunGradingPanel:()=>null}));
vi.mock("@/features/classes/components/class-shell",()=>({ClassShell:()=>null}));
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
  await expect(Page({params:Promise.resolve({classId:id}),searchParams:Promise.resolve({})})).resolves.toBeTruthy();
  expect(material).not.toHaveBeenCalled();
 });
});