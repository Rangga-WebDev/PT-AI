/** @format */
// @vitest-environment node
import { beforeEach,afterEach,describe,expect,it,vi } from "vitest";

const guard=vi.fn(),generate=vi.fn(),configured=vi.fn(),self=vi.fn(),extract=vi.fn();
const source={id:'source',title:'Modul',extraction_status:'succeeded',extracted_text:'Isi materi lengkap.',storage_path:null};
vi.mock('server-only',()=>({}));
vi.mock('@/lib/supabase/auth',()=>({requireLecturerOfClass:guard}));
vi.mock('@/lib/supabase/server',()=>({createClient:async()=>({from:()=>{
 const q={select:()=>q,eq:()=>q,is:()=>q,maybeSingle:async()=>({data:source})};return q;
}})}));
vi.mock('@/server/ai/provider',()=>({CHAT_MODEL:'test-model',getProvider:()=>({generateStructured:generate}),isProviderConfigured:configured}));
vi.mock('@/server/exams/self-agent',()=>({runSelfAgent:self}));
vi.mock('@/server/services/material-extraction',()=>({extractMaterial:extract}));
const {generateExamQuestions}=await import('@/server/ai/exam-questions');
const request={classId:'class',resourceId:'source',multipleChoice:0,essay:1,engine:'auto' as const};
const question={kind:'uraian',prompt:'Jelaskan makna musyawarah dalam materi.',guidance:'Menjelaskan gagasan dengan bukti dari materi.',sourceExcerpt:'Musyawarah membuka ruang pendapat.'};
beforeEach(()=>{vi.clearAllMocks();guard.mockResolvedValue({id:'lecturer'});configured.mockReturnValue(true);self.mockResolvedValue({questions:[question],summary:{modules:1,concepts:3,definitions:1,topConcepts:[]}});});
afterEach(()=>vi.useRealTimers());
describe('cadangan agen soal',()=>{
 it('mode mandiri tidak menghubungi provider',async()=>{const r=await generateExamQuestions({...request,engine:'mandiri'});expect(r).toMatchObject({ok:true,engine:'mandiri'});expect(generate).not.toHaveBeenCalled();});
 it('tanpa pilihan mesin langsung mandiri meski provider terkonfigurasi',async()=>{const {engine,...withoutEngine}=request;void engine;expect(await generateExamQuestions(withoutEngine)).toMatchObject({ok:true,engine:'mandiri'});expect(generate).not.toHaveBeenCalled();expect(configured).not.toHaveBeenCalled();});
 it('langsung mandiri tanpa konfigurasi',async()=>{configured.mockReturnValue(false);expect(await generateExamQuestions(request)).toMatchObject({ok:true,engine:'mandiri'});expect(generate).not.toHaveBeenCalled();});
 it('kegagalan kuota tidak mengulang panggilan berbiaya',async()=>{generate.mockRejectedValue({status:429});expect(await generateExamQuestions(request)).toMatchObject({ok:true,engine:'mandiri'});expect(generate).toHaveBeenCalledTimes(1);});
 it('provider menggantung dibatasi 20 detik dan menerima pembatalan',async()=>{vi.useFakeTimers();let signal:AbortSignal|undefined;generate.mockImplementation((input)=>{signal=input.signal;return new Promise(()=>{});});const p=generateExamQuestions(request);await vi.advanceTimersByTimeAsync(20001);expect(await p).toMatchObject({ok:true,engine:'mandiri'});expect(signal?.aborted).toBe(true);});
 it('JSON tidak valid beralih ke mandiri',async()=>{generate.mockResolvedValue({text:'bukan json'});expect(await generateExamQuestions(request)).toMatchObject({ok:true,engine:'mandiri'});});
 it('hasil Gemini valid tetap diberi asal yang benar',async()=>{generate.mockResolvedValue({text:JSON.stringify({questions:[question]})});expect(await generateExamQuestions(request)).toMatchObject({ok:true,engine:'gemini',model:'test-model'});expect(self).not.toHaveBeenCalled();});
 it('otorisasi tetap wajib',async()=>{guard.mockRejectedValue(new Error('forbidden'));expect(await generateExamQuestions(request)).toMatchObject({ok:false,reason:'forbidden'});expect(generate).not.toHaveBeenCalled();expect(self).not.toHaveBeenCalled();});
});