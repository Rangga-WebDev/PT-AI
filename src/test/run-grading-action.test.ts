/** @format */
// @vitest-environment node
import { beforeEach,describe,expect,it,vi } from "vitest";

const guard=vi.fn(),run=vi.fn(),refresh=vi.fn();
vi.mock('server-only',()=>({}));
vi.mock('next/cache',()=>({revalidatePath:refresh}));
vi.mock('@/lib/supabase/auth',()=>({requireLecturerOfClass:guard}));
vi.mock('@/server/exams/auto-grade',()=>({runClassGrading:run}));
const {runGradingAction}=await import('@/actions/assessment/run-grading');
const classId='11111111-1111-4111-8111-111111111111';
beforeEach(()=>{vi.clearAllMocks();guard.mockResolvedValue({id:'lecturer'});run.mockResolvedValue({ok:true});});
describe('tombol proses nilai dosen',()=>{
 it('wajib ada pengakuan bahwa nilai adalah estimasi',async()=>{
  expect(await runGradingAction({classId,acknowledged:false})).toHaveProperty('error');expect(run).not.toHaveBeenCalled();
 });
 it('menolak kelas di luar penugasan sebelum layanan dipanggil',async()=>{
  guard.mockRejectedValue(new Error('forbidden'));expect(await runGradingAction({classId,acknowledged:true})).toHaveProperty('error');expect(run).not.toHaveBeenCalled();
 });
 it('menyegarkan rekap dan dashboard sesudah hasil terkonfirmasi',async()=>{
  expect(await runGradingAction({classId,acknowledged:true})).toEqual({result:{ok:true}});
  expect(run).toHaveBeenCalledWith(classId,{});expect(refresh).toHaveBeenCalledWith('/app/student','layout');
 });
 it('hasil gagal sebagian tetap diteruskan tanpa klaim sukses',async()=>{
  run.mockResolvedValue({ok:false,assessment:{graded:2}});
  expect(await runGradingAction({classId,acknowledged:true})).toEqual({result:{ok:false,assessment:{graded:2}}});
 });
 it('cursor palsu ditolak',async()=>{
  expect(await runGradingAction({classId,acknowledged:true,cursors:{examAfterAttemptId:'bad'}})).toHaveProperty('error');expect(run).not.toHaveBeenCalled();
 });
});