begin;
create extension if not exists pgtap with schema extensions;
select plan(43);

create function pg_temp.act_as(p_id uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
end;
$$;
create function pg_temp.as_service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '{}', true);
end;
$$;

create temp table t_ids (k text primary key, v uuid);
grant select, insert on t_ids to authenticated;

insert into public.organizations (id, name, code) values
('9e100000-0000-4000-8000-000000000001', 'Kampus Instrumen', 'INSTR-A'),
('9e100000-0000-4000-8000-000000000002', 'Kampus Lain', 'INSTR-B');

insert into auth.users (id, email) values
('9e100000-0000-4000-8000-000000000010', 'dosen@instr.invalid'),
('9e100000-0000-4000-8000-000000000011', 'penilai@instr.invalid'),
('9e100000-0000-4000-8000-000000000012', 'dosen.lain@instr.invalid'),
('9e100000-0000-4000-8000-000000000013', 'admin@instr.invalid'),
('9e100000-0000-4000-8000-000000000020', 'satu@instr.invalid'),
('9e100000-0000-4000-8000-000000000021', 'dua@instr.invalid');

insert into public.profiles (id, organization_id, full_name, identifier) values
('9e100000-0000-4000-8000-000000000010', '9e100000-0000-4000-8000-000000000001', 'Dosen Pengampu', 'IN-L1'),
('9e100000-0000-4000-8000-000000000011', '9e100000-0000-4000-8000-000000000001', 'Penilai Dua', 'IN-L2'),
('9e100000-0000-4000-8000-000000000012', '9e100000-0000-4000-8000-000000000002', 'Dosen Kampus Lain', 'IN-L3'),
('9e100000-0000-4000-8000-000000000013', '9e100000-0000-4000-8000-000000000001', 'Admin Penelitian', 'IN-A1'),
('9e100000-0000-4000-8000-000000000020', '9e100000-0000-4000-8000-000000000001', 'Mahasiswa Satu', 'IN-S1'),
('9e100000-0000-4000-8000-000000000021', '9e100000-0000-4000-8000-000000000001', 'Mahasiswa Dua', 'IN-S2');

insert into public.role_assignments (profile_id, role_id, organization_id, granted_by)
select p.id, r.id, p.organization_id, p.id
from public.profiles p
join public.roles r on r.key = case
  when p.identifier like 'IN-L%' then 'lecturer'
  when p.identifier like 'IN-A%' then 'admin'
  else 'student' end::public.role_key
where p.identifier like 'IN-%';

insert into public.faculties (id, organization_id, name, code) values
('9e100000-0000-4000-8000-000000000030', '9e100000-0000-4000-8000-000000000001', 'Fakultas', 'IN-F');
insert into public.study_programs (id, faculty_id, name, code, degree_level) values
('9e100000-0000-4000-8000-000000000031', '9e100000-0000-4000-8000-000000000030', 'Prodi', 'IN-P', 's1');
insert into public.academic_periods (id, organization_id, name, code, start_date, end_date) values
('9e100000-0000-4000-8000-000000000032', '9e100000-0000-4000-8000-000000000001', 'Periode', 'IN-AP', '2026-08-01', '2027-01-31');
insert into public.courses (id, organization_id, study_program_id, name, code, credits, created_by) values
('9e100000-0000-4000-8000-000000000033', '9e100000-0000-4000-8000-000000000001',
 '9e100000-0000-4000-8000-000000000031', 'Kewarganegaraan', 'IN-COURSE', 2, '9e100000-0000-4000-8000-000000000010');
insert into public.classes (id, course_id, academic_period_id, name, code, status, created_by) values
('9e100000-0000-4000-8000-000000000040', '9e100000-0000-4000-8000-000000000033',
 '9e100000-0000-4000-8000-000000000032', 'Kelas Rahasia', 'KODE-RAHASIA', 'published', '9e100000-0000-4000-8000-000000000010');
insert into public.class_lecturers (class_id, lecturer_id, assigned_by) values
('9e100000-0000-4000-8000-000000000040', '9e100000-0000-4000-8000-000000000010', '9e100000-0000-4000-8000-000000000010');
insert into public.enrollments (class_id, student_id, enrolled_by) values
('9e100000-0000-4000-8000-000000000040', '9e100000-0000-4000-8000-000000000020', '9e100000-0000-4000-8000-000000000010'),
('9e100000-0000-4000-8000-000000000040', '9e100000-0000-4000-8000-000000000021', '9e100000-0000-4000-8000-000000000010');

-- === Hak eksekusi ==========================================================
select ok(not has_function_privilege('anon', 'public.research_test_start(uuid)', 'execute'),
  'Anon tidak dapat memulai tes');
select ok(not has_function_privilege('authenticated', 'public.research_validation_by_token(text)', 'execute'),
  'Pengguna masuk tidak dapat membaca lembar validasi lewat token');
select ok(has_function_privilege('service_role', 'public.research_validation_save(text,text,jsonb,text,text,boolean)', 'execute'),
  'Service role dapat menyimpan validasi');

-- === Dosen: kelompok dan sesi ==============================================
select pg_temp.act_as('9e100000-0000-4000-8000-000000000012');
select throws_ok($$select public.research_session_create('9e100000-0000-4000-8000-000000000040', 'ct_test', 'pretest')$$,
  '42501', null, 'Dosen kampus lain tidak dapat membuat sesi');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select lives_ok($$select public.research_set_class_group('9e100000-0000-4000-8000-000000000040', 'experiment')$$,
  'Dosen pengampu menetapkan kelompok eksperimen');
insert into t_ids values
  ('session', public.research_session_create('9e100000-0000-4000-8000-000000000040', 'ct_test', 'pretest'));
select pg_temp.as_service();
select is((select form from research.instrument_sessions where id = (select v from t_ids where k = 'session')), 'A',
  'Pratest selalu memakai Perangkat A');
select is((select assessment_type::text from public.assessments a join research.instrument_sessions s on s.assessment_id = a.id
  where s.id = (select v from t_ids where k = 'session')), 'pretest', 'Sesi tes membuat assessment pratest');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select throws_ok($$select public.research_session_create('9e100000-0000-4000-8000-000000000040', 'ct_test', 'pretest')$$,
  'PT400', null, 'Satu kelas hanya punya satu sesi pratest');

-- === Mahasiswa: tes daring =================================================
select pg_temp.act_as('9e100000-0000-4000-8000-000000000020');
select throws_ok($$select public.research_test_start((select v from t_ids where k = 'session'))$$,
  'PT400', null, 'Tes belum dapat dimulai sebelum dibuka');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select lives_ok($$select public.research_session_set_status((select v from t_ids where k = 'session'), 'open')$$,
  'Dosen membuka sesi');
select throws_ok($$select public.research_set_class_group('9e100000-0000-4000-8000-000000000040', 'control')$$,
  'PT400', null, 'Kelompok terkunci setelah sesi dibuka');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000020');
select ok((public.research_test_start((select v from t_ids where k = 'session')) ->> 'deadlineAt') is not null,
  'Mahasiswa memulai tes dengan batas waktu dari server');
select pg_temp.as_service();
insert into t_ids select 'attempt1', id from research.test_attempts where student_id = '9e100000-0000-4000-8000-000000000020';
select ok((select sheet_code ~ '^[A-HJ-NP-Z2-9]{6}$' from research.test_attempts where id = (select v from t_ids where k = 'attempt1')),
  'Kode lembar acak tanpa karakter yang mudah tertukar');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000021');
select lives_ok($$select public.research_test_start((select v from t_ids where k = 'session'))$$,
  'Mahasiswa kedua memulai tes');
select throws_ok($$select public.research_test_save((select v from t_ids where k = 'attempt1'), '{"1":"curang"}', false)$$,
  '42501', null, 'Mahasiswa tidak dapat menulis lembar orang lain');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000020');
select throws_ok($$select public.research_test_save((select v from t_ids where k = 'attempt1'), '{"13":"x"}', false)$$,
  'PT400', null, 'Nomor butir di luar 1–12 ditolak');
select lives_ok($$select public.research_test_save((select v from t_ids where k = 'attempt1'), '{"1":"Jawaban saya"}', false)$$,
  'Simpan otomatis diterima');
select ok((public.research_test_save((select v from t_ids where k = 'attempt1'), '{"1":"Jawaban akhir"}', true) ->> 'submittedAt') is not null,
  'Mahasiswa mengumpulkan jawaban');
select throws_ok($$select public.research_test_save((select v from t_ids where k = 'attempt1'), '{"1":"ubah"}', false)$$,
  'PT400', null, 'Jawaban terkunci setelah dikumpulkan');

select pg_temp.as_service();
create temp table t_code as
  select sheet_code from research.test_attempts where id = (select v from t_ids where k = 'attempt1');
grant select on t_code to authenticated;
select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select ok(
  position((select sheet_code from t_code) in public.research_class_overview('9e100000-0000-4000-8000-000000000040')::text) = 0,
  'Progres dosen tidak memuat kode lembar');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select lives_ok($$select public.research_session_set_status((select v from t_ids where k = 'session'), 'closed')$$,
  'Dosen menutup sesi');
select pg_temp.as_service();
select is((select submit_mode from research.test_attempts where student_id = '9e100000-0000-4000-8000-000000000021'), 'closed',
  'Lembar yang belum dikumpulkan ikut terkunci saat sesi ditutup');
insert into t_ids select 'attempt2', id from research.test_attempts where student_id = '9e100000-0000-4000-8000-000000000021';

-- === Penilai dan sampel ====================================================
select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select throws_ok($$select public.research_rater_assign((select v from t_ids where k = 'session'), 1::smallint, '9e100000-0000-4000-8000-000000000010')$$,
  '42501', null, 'Dosen bukan admin tidak dapat menetapkan penilai');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000013');
select lives_ok($$select public.research_rater_assign((select v from t_ids where k = 'session'), 1::smallint, '9e100000-0000-4000-8000-000000000010')$$,
  'Admin menetapkan penilai 1');
select throws_ok($$select public.research_rater_assign((select v from t_ids where k = 'session'), 2::smallint, '9e100000-0000-4000-8000-000000000010')$$,
  'PT400', null, 'Penilai 1 dan 2 harus berbeda');
select throws_ok($$select public.research_rater_assign((select v from t_ids where k = 'session'), 2::smallint, '9e100000-0000-4000-8000-000000000012')$$,
  'PT400', null, 'Penilai dari organisasi lain ditolak');
select lives_ok($$select public.research_rater_assign((select v from t_ids where k = 'session'), 2::smallint, '9e100000-0000-4000-8000-000000000011')$$,
  'Admin menetapkan penilai 2');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000011');
select is(jsonb_array_length(public.research_rater_queue()), 0, 'Penilai 2 belum melihat lembar sebelum undian');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select ok(public.research_rater_queue()::text !~ 'KODE-RAHASIA|Mahasiswa|experiment',
  'Antrean penilai tidak memuat kelas, kelompok, atau nama');
select is(jsonb_array_length(public.research_rater_queue() -> 0 -> 'sheets'), 2, 'Penilai 1 melihat semua lembar');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000013');
select is(public.research_draw_sample((select v from t_ids where k = 'session'), 100::smallint), 2, 'Undian sampel 100%');
select throws_ok($$select public.research_draw_sample((select v from t_ids where k = 'session'), 30::smallint)$$,
  'PT400', null, 'Undian tidak dapat diulang');

-- === Penyekoran ============================================================
create temp table t_marking as
select (select jsonb_object_agg(g::text, '{"met":["U1","U2","U3"],"related":true}'::jsonb) from generate_series(1, 12) g)
       || '{"5":{"met":[],"related":false}}'::jsonb as one,
       (select jsonb_object_agg(g::text, '{"met":["U1","U2","U3"],"related":true}'::jsonb) from generate_series(1, 12) g)
       || '{"1":{"met":[],"related":false},"5":{"met":[],"related":false}}'::jsonb as two;
grant select on t_marking to authenticated;

select pg_temp.act_as('9e100000-0000-4000-8000-000000000020');
select throws_ok($$select public.research_rater_sheet((select v from t_ids where k = 'attempt1'))$$,
  '42501', null, 'Mahasiswa tidak dapat membuka lembar penilai');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000010');
select throws_ok($$select public.research_rater_save((select v from t_ids where k = 'attempt1'), '{"1":{"met":["U9"],"related":true}}', null, false)$$,
  'PT400', null, 'Unsur di luar U1–U4 ditolak');
select is((public.research_rater_save((select v from t_ids where k = 'attempt1'), (select one from t_marking), null, true) ->> 'total')::int,
  30, 'Skor dihitung server, termasuk kode K pada butir 6');
select lives_ok($$select public.research_rater_save((select v from t_ids where k = 'attempt2'), (select one from t_marking), null, true)$$,
  'Penilai 1 mengirim lembar kedua');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000011');
select lives_ok($$select public.research_rater_save((select v from t_ids where k = 'attempt1'), (select two from t_marking), null, true)$$,
  'Penilai 2 mengirim skor yang berselisih');
select lives_ok($$select public.research_rater_save((select v from t_ids where k = 'attempt2'), (select one from t_marking), null, true)$$,
  'Penilai 2 mengirim skor yang sama');

select pg_temp.act_as('9e100000-0000-4000-8000-000000000013');
select throws_ok($$select public.research_finalize_session((select v from t_ids where k = 'session'))$$,
  'PT400', null, 'Finalisasi ditolak bila selisih > 1 belum diselesaikan');
select lives_ok($$select public.research_resolve_item((select v from t_ids where k = 'attempt1'), 1::smallint, 2::smallint, 'discussion', 'Disepakati setelah diskusi')$$,
  'Admin mencatat penyelesaian selisih');
select is(public.research_finalize_session((select v from t_ids where k = 'session')), 2, 'Sesi difinalkan');

select pg_temp.as_service();
select is((select score from public.assessment_scores s join research.instrument_sessions i on i.assessment_id = s.assessment_id
  where s.student_id = '9e100000-0000-4000-8000-000000000020'), 60.42::numeric(5,2),
  'Nilai akhir memakai hasil penyelesaian (29/48)');
select is((select count(*)::int from public.critical_thinking_scores
  where class_id = '9e100000-0000-4000-8000-000000000040' and measurement_source = 'pretest'), 12,
  'Enam skor kecakapan per mahasiswa tercatat sebagai pratest');

select * from finish();
rollback;
