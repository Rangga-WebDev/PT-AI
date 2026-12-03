-- Synthetic transactional fixtures only. Requires 20261202100051; no real response seeds.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.research_act(p_id uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  execute format('set local request.jwt.claims = %L', json_build_object('sub', p_id, 'role', 'authenticated')::text);
end;
$$;
create function pg_temp.research_reset() returns void language plpgsql as $$
begin execute 'reset role'; execute 'set local request.jwt.claims = ''{}'''; end;
$$;
create function pg_temp.research_respond(
  answers jsonb default '{}', final boolean default false, attested boolean default false,
  revision integer default 0, form_id uuid default '72000000-0000-4000-8000-000000000021'
) returns uuid language sql as $$
  select (public.student_research_save_response(form_id, revision, answers,
    '{"university":"Universitas Asal Berbeda","faculty":"Fakultas Responden","program":"Program Responden","full_name":"Impersonated","account_institution_id":"fake"}', final, attested)).id;
$$;

insert into public.organizations(id, name, code) values
('72000000-0000-4000-8000-000000000001', 'Institusi Akun A', 'SRF-A'),
('72000000-0000-4000-8000-000000000002', 'Institusi Akun B', 'SRF-B');
insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(), now(), now()
from (values
('72000000-0000-4000-8000-000000000011'::uuid, 'srf.student1@test.invalid'),
('72000000-0000-4000-8000-000000000012'::uuid, 'srf.student2@test.invalid'),
('72000000-0000-4000-8000-000000000013'::uuid, 'srf.adminA@test.invalid'),
('72000000-0000-4000-8000-000000000014'::uuid, 'srf.lecturer@test.invalid'),
('72000000-0000-4000-8000-000000000015'::uuid, 'srf.adminB@test.invalid')) u(id, email);
insert into public.profiles(id, organization_id, full_name, identifier)
select id, org, name, identifier from (values
('72000000-0000-4000-8000-000000000011'::uuid, '72000000-0000-4000-8000-000000000001'::uuid, 'Student Original', 'SRF-001'),
('72000000-0000-4000-8000-000000000012'::uuid, '72000000-0000-4000-8000-000000000001'::uuid, 'Student Other', 'SRF-002'),
('72000000-0000-4000-8000-000000000013'::uuid, '72000000-0000-4000-8000-000000000001'::uuid, 'Admin A', 'SRF-003'),
('72000000-0000-4000-8000-000000000014'::uuid, '72000000-0000-4000-8000-000000000001'::uuid, 'Lecturer A', 'SRF-004'),
('72000000-0000-4000-8000-000000000015'::uuid, '72000000-0000-4000-8000-000000000002'::uuid, 'Admin B', 'SRF-005')) p(id, org, name, identifier);
insert into public.role_assignments(profile_id, role_id, organization_id, granted_by)
select p.id, r.id, p.organization_id, p.id from public.profiles p
join (values
('72000000-0000-4000-8000-000000000011'::uuid, 'student'::public.role_key),
('72000000-0000-4000-8000-000000000012'::uuid, 'student'::public.role_key),
('72000000-0000-4000-8000-000000000013'::uuid, 'admin'::public.role_key),
('72000000-0000-4000-8000-000000000014'::uuid, 'lecturer'::public.role_key),
('72000000-0000-4000-8000-000000000015'::uuid, 'admin'::public.role_key)) a(id, role_key) on p.id = a.id
join public.roles r on r.key = a.role_key;
insert into public.student_research_forms(id, organization_id, title, instructions, questions, created_by) values
('72000000-0000-4000-8000-000000000021', '72000000-0000-4000-8000-000000000001', 'Kuesioner operasional', 'Arti nilai 1–4 dijelaskan oleh peneliti.', '[{"id":"q1","type":"rating","text":"Petunjuk mudah dipahami","required":true},{"id":"q2","type":"text","text":"Jelaskan pengalaman","required":true},{"id":"q3","type":"text","text":"Saran tambahan","required":false}]', '72000000-0000-4000-8000-000000000013'),
('72000000-0000-4000-8000-000000000022', '72000000-0000-4000-8000-000000000002', 'Kuesioner tenant B', 'Petunjuk', '[{"id":"q1","type":"text","text":"Teks","required":true}]', '72000000-0000-4000-8000-000000000015'),
('72000000-0000-4000-8000-000000000023', '72000000-0000-4000-8000-000000000001', 'Draft tersembunyi', 'Petunjuk', '[{"id":"q1","type":"text","text":"Teks","required":true}]', '72000000-0000-4000-8000-000000000013');

select pg_temp.research_act('72000000-0000-4000-8000-000000000011');
select is((select count(*)::int from public.student_research_forms where system_key is null), 0, 'Students cannot see drafts');
select throws_ok($$select pg_temp.research_respond()$$, '22023', null, 'Students cannot respond before publication');
select throws_ok($$select public.student_research_manage_form(null, 0, 'Fake form', 'Text', '[{"id":"q1","type":"text","text":"Q","required":true}]', 'draft')$$, '42501', null, 'Students cannot create forms');
select is(has_function_privilege('anon', 'public.student_research_save_response(uuid,integer,jsonb,jsonb,boolean,boolean)', 'execute'), false, 'Anon cannot call save RPC');
select is(has_function_privilege('anon', 'public.student_research_export_manifest()', 'execute'), false, 'Anon cannot export');
select is(has_table_privilege('authenticated', 'public.student_research_responses', 'insert'), false, 'No direct impersonating inserts');
select is(has_table_privilege('authenticated', 'public.student_research_responses', 'update'), false, 'No direct snapshot or final-answer rewrites');

select pg_temp.research_act('72000000-0000-4000-8000-000000000013');
select throws_ok($$select public.student_research_manage_form(null, 0, 'Invalid schema', 'Text', '[{"id":"q1","type":"text","text":"Q","required":true},{"id":"q1","type":"text","text":"Q","required":true}]', 'draft')$$, '22023', null, 'Duplicate question IDs rejected');
select throws_ok($$select public.student_research_manage_form(null, 0, 'Invalid schema', 'Text', '[{"id":"q1","type":"expert_A","text":"Q","required":true}]', 'draft')$$, '22023', null, 'Only student rating/text types accepted');
select lives_ok($$select public.student_research_manage_form(id, version, title, instructions, questions, 'published') from public.student_research_forms where id = '72000000-0000-4000-8000-000000000021'$$, 'Admin publishes reviewed draft');
select throws_ok($$select public.student_research_manage_form(id, version, 'Changed after publication', instructions, questions, 'published') from public.student_research_forms where id = '72000000-0000-4000-8000-000000000021'$$, '23514', null, 'Published definition immutable even before first answer');

select pg_temp.research_act('72000000-0000-4000-8000-000000000011');
select is((select count(*)::int from public.student_research_forms where system_key is null), 1, 'Students see only published/closed forms in their tenant');
select lives_ok($$select pg_temp.research_respond()$$, 'Own incomplete draft saves without consent');
select is((select count(*)::int from public.student_research_responses), 1, 'Own saved status is visible without enrollment');
select is((select student_id::text from public.student_research_responses), '72000000-0000-4000-8000-000000000011', 'Owner comes from auth.uid, not client identity');
select is((select identity_snapshot from public.student_research_responses), null::jsonb, 'Draft has no final identity snapshot');
select throws_ok($$select pg_temp.research_respond()$$, '40001', null, 'Stale first-save retry cannot overwrite a newer draft');
select throws_ok($$select pg_temp.research_respond('{"q1":4,"q2":"Complete"}', true, false, 1)$$, '22023', null, 'Final requires identified export attestation');
select throws_ok($$select pg_temp.research_respond('{"q1":4}', true, true, 1)$$, '22023', null, 'Final requires every required question');
select throws_ok($$select pg_temp.research_respond('{"q1":4,"q2":" \n\t "}', true, true, 1)$$, '22023', null, 'Whitespace-only required text rejected');
select throws_ok($$select pg_temp.research_respond('{"q1":5}', false, false, 1)$$, '22023', null, 'Out-of-scale rating rejected in draft');
select throws_ok($$select pg_temp.research_respond('{"q1":"4"}', false, false, 1)$$, '22023', null, 'Wrong rating JSON type rejected');
select throws_ok($$select pg_temp.research_respond('{"q99":4}', false, false, 1)$$, '22023', null, 'Unknown question keys rejected');
select throws_ok($$select public.student_research_save_response('72000000-0000-4000-8000-000000000021',1,'{"q1":4,"q2":"Complete"}','{"university":"","faculty":"F","program":"P"}',true,true)$$, '22023', null, 'Final university required, never inferred from tenant');
select throws_ok($$select pg_temp.research_respond('{}', false, false, 0, '72000000-0000-4000-8000-000000000022')$$, '42501', null, 'Cross-tenant response denied');
select throws_ok($$select public.student_research_export_manifest()$$, '42501', null, 'Student cannot export identified classmates');

select pg_temp.research_act('72000000-0000-4000-8000-000000000012');
select is((select count(*)::int from public.student_research_responses), 0, 'Other student cannot read draft');
select throws_ok($$insert into public.student_research_responses(form_id, organization_id, student_id, affiliation, form_snapshot) values ('72000000-0000-4000-8000-000000000021','72000000-0000-4000-8000-000000000001','72000000-0000-4000-8000-000000000011','{}','{}')$$, '42501', null, 'Direct impersonation denied');
select pg_temp.research_act('72000000-0000-4000-8000-000000000013');
select is((select count(*)::int from public.student_research_responses), 0, 'Admin cannot read drafts');
select is(jsonb_array_length(public.student_research_export_manifest()->'ids'), 0, 'Draft is excluded from export');

select pg_temp.research_act('72000000-0000-4000-8000-000000000011');
select lives_ok($$select pg_temp.research_respond('{"q1":4,"q2":"Complete answer"}', true, true, 1)$$, 'Student finalizes own complete response');
select lives_ok($$select pg_temp.research_respond('{"q1":1,"q2":"Malicious retry"}', true, false, 0)$$, 'Idempotent final retry returns original despite stale revision');
select is((select count(*)::int from public.student_research_responses), 1, 'Only one response per form and student');
select is((select answers->>'q2' from public.student_research_responses), 'Complete answer', 'Retry never overwrites final answer');
select is((select revision from public.student_research_responses), 2, 'Retry never increments final revision');
select is((select identity_snapshot->>'full_name' from public.student_research_responses), 'Student Original', 'Snapshot uses authenticated profile, not forged affiliation metadata');
select is((select identity_snapshot->>'account_institution_name' from public.student_research_responses), 'Institusi Akun A', 'Snapshot labels tenant institution separately');
select is((select affiliation->>'university' from public.student_research_responses), 'Universitas Asal Berbeda', 'Reported university can differ from tenant');
select is((select affiliation->>'provenance' from public.student_research_responses), 'respondent_reported', 'Affiliation provenance explicit');
select is((select form_snapshot->'questions'->1->>'text' from public.student_research_responses), 'Jelaskan pengalaman', 'Question text snapshotted');
select is((select consent_version from public.student_research_responses), 'identified-export-v2-proposal', 'Current proposal consent version recorded');

select pg_temp.research_act('72000000-0000-4000-8000-000000000012');
select is((select count(*)::int from public.student_research_responses), 0, 'Other student cannot read submitted response');
select pg_temp.research_act('72000000-0000-4000-8000-000000000014');
select is((select count(*)::int from public.student_research_responses), 0, 'Lecturer cannot read identifiable submissions');
select throws_ok($$select public.student_research_export_manifest()$$, '42501', null, 'Lecturer cannot export');
select throws_ok($$select pg_temp.research_respond()$$, '42501', null, 'Lecturer cannot submit as a student');
select pg_temp.research_act('72000000-0000-4000-8000-000000000015');
select is((select count(*)::int from public.student_research_responses), 0, 'Cross-tenant admin cannot read responses');
select is(jsonb_array_length(public.student_research_export_manifest()->'ids'), 0, 'Cross-tenant export excludes responses');
select throws_ok($$select public.student_research_manage_form('72000000-0000-4000-8000-000000000021',1,'Cross tenant','Text','[]','closed')$$, '42501', null, 'Cross-tenant admin cannot mutate form');
select pg_temp.research_act('72000000-0000-4000-8000-000000000013');
select is((select count(*)::int from public.student_research_responses), 1, 'Same-tenant admin sees final submission');
select is(jsonb_array_length(public.student_research_export_manifest()->'ids'), 1, 'Export manifest contains final submission');
select lives_ok($$select public.student_research_manage_form(id,version,title,instructions,questions,'closed') from public.student_research_forms where id='72000000-0000-4000-8000-000000000021'$$, 'Admin may close without changing definition');
select pg_temp.research_act('72000000-0000-4000-8000-000000000011');
select lives_ok($$select pg_temp.research_respond('{}',true,false,0)$$, 'Final retry remains idempotent after admin closes form');
select pg_temp.research_act('72000000-0000-4000-8000-000000000012');
select throws_ok($$select pg_temp.research_respond()$$, '22023', null, 'Closed form rejects new response');

select pg_temp.research_reset();
select throws_ok($$update public.student_research_responses set answers='{}' where form_id='72000000-0000-4000-8000-000000000021'$$, '23514', null, 'Final immutability trigger also protects privileged updates');
select throws_ok($$delete from public.student_research_responses where form_id='72000000-0000-4000-8000-000000000021'$$, '23514', null, 'Final deletion denied');
update public.profiles set full_name='Changed Later' where id='72000000-0000-4000-8000-000000000011';
select is((select identity_snapshot->>'full_name' from public.student_research_responses where student_id='72000000-0000-4000-8000-000000000011'), 'Student Original', 'Later profile change cannot rewrite submission identity');
update auth.users set raw_app_meta_data='{"must_change_password":true}' where id='72000000-0000-4000-8000-000000000011';
select pg_temp.research_act('72000000-0000-4000-8000-000000000011');
select is((select count(*)::int from public.student_research_responses), 0, 'Password-reset account cannot read even own response');
select throws_ok($$select pg_temp.research_respond()$$, '42501', null, 'Password-reset account cannot call save RPC');
select pg_temp.research_reset();
update public.profiles set is_active=false where id='72000000-0000-4000-8000-000000000013';
select pg_temp.research_act('72000000-0000-4000-8000-000000000013');
select is((select count(*)::int from public.student_research_responses), 0, 'Inactive admin denied');
select throws_ok($$select public.student_research_export_manifest()$$, '42501', null, 'Inactive admin cannot export');
select pg_temp.research_reset();
insert into public.role_assignments(profile_id, role_id, organization_id, granted_by)
select '72000000-0000-4000-8000-000000000012', id, '72000000-0000-4000-8000-000000000002', '72000000-0000-4000-8000-000000000015'
from public.roles where key='admin';
select pg_temp.research_act('72000000-0000-4000-8000-000000000012');
select is(public.student_research_has_role('72000000-0000-4000-8000-000000000001', 'admin'), false, 'A role granted in another tenant does not grant account-tenant access');
select is(public.student_research_has_role('72000000-0000-4000-8000-000000000002', 'admin'), false, 'A role cannot move a profile across tenant boundaries');
select pg_temp.research_reset();
update public.role_assignments set revoked_at=now(), revoked_by=profile_id where profile_id='72000000-0000-4000-8000-000000000012';
select pg_temp.research_act('72000000-0000-4000-8000-000000000012');
select throws_ok($$select pg_temp.research_respond()$$, '42501', null, 'Revoked student role denied');

select * from finish();
rollback;