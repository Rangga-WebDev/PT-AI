-- Requires 0055 and activation 0056. Synthetic rollback-only fixtures.
-- Canonical SQL/TS transcription parity is also checked by the application suite.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

select ok(not has_table_privilege('authenticated', 'ops.proposal_questionnaire_release', 'update'), 'Respondents cannot change release activation');
update ops.proposal_questionnaire_release set enabled=false where singleton;
insert into public.organizations(id,name,code,is_active) values ('75000000-0000-4000-8000-000000000099','Proposal Release Gate Fixture','PROP-GATE',true);
select is((select count(*)::int from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000099'),0,'Schema upgrade does not expose five-point forms before the compatible UI deploys');
update ops.proposal_questionnaire_release set enabled=true where singleton;
select public.student_research_provision_builtin('75000000-0000-4000-8000-000000000099');
select is((select count(*)::int from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000099' and status='published'),3,'Release activation provisions all templates without any lecturer or admin approval per respondent');

create function pg_temp.proposal_act(p_id uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  execute format('set local request.jwt.claims = %L', json_build_object('sub', p_id, 'role', 'authenticated')::text);
end;
$$;
create function pg_temp.proposal_reset() returns void language plpgsql as $$
begin execute 'reset role'; execute 'set local request.jwt.claims = ''{}'''; end;
$$;

insert into public.organizations(id, name, code, is_active) values
  ('75000000-0000-4000-8000-000000000001', 'Proposal Test A', 'PROP-A', true),
  ('75000000-0000-4000-8000-000000000002', 'Proposal Test B', 'PROP-B', true),
  ('75000000-0000-4000-8000-000000000003', 'Proposal Future Activation', 'PROP-C', false);
insert into auth.users(instance_id, id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select '00000000-0000-0000-0000-000000000000', id, 'authenticated', 'authenticated', email, '', now(), now(), now()
from (values
  ('75000000-0000-4000-8000-000000000011'::uuid, 'proposal.student1@test.invalid'),
  ('75000000-0000-4000-8000-000000000012'::uuid, 'proposal.student2@test.invalid'),
  ('75000000-0000-4000-8000-000000000013'::uuid, 'proposal.admin@test.invalid'),
  ('75000000-0000-4000-8000-000000000014'::uuid, 'proposal.lecturer@test.invalid'),
  ('75000000-0000-4000-8000-000000000015'::uuid, 'proposal.adminB@test.invalid'),
  ('75000000-0000-4000-8000-000000000016'::uuid, 'proposal.lecturer2@test.invalid')) u(id,email);
insert into public.profiles(id, organization_id, full_name, identifier)
select id, org, name, identifier from (values
  ('75000000-0000-4000-8000-000000000011'::uuid, '75000000-0000-4000-8000-000000000001'::uuid, 'Proposal Student One', 'PROP-001'),
  ('75000000-0000-4000-8000-000000000012'::uuid, '75000000-0000-4000-8000-000000000001'::uuid, 'Proposal Student Two', 'PROP-002'),
  ('75000000-0000-4000-8000-000000000013'::uuid, '75000000-0000-4000-8000-000000000001'::uuid, 'Proposal Admin', 'PROP-003'),
  ('75000000-0000-4000-8000-000000000014'::uuid, '75000000-0000-4000-8000-000000000001'::uuid, 'Proposal Lecturer', 'PROP-004'),
  ('75000000-0000-4000-8000-000000000015'::uuid, '75000000-0000-4000-8000-000000000002'::uuid, 'Proposal Admin B', 'PROP-005'),
  ('75000000-0000-4000-8000-000000000016'::uuid, '75000000-0000-4000-8000-000000000001'::uuid, 'Proposal Lecturer Two', 'PROP-006')) p(id,org,name,identifier);
insert into public.role_assignments(profile_id, role_id, organization_id, granted_by)
select p.id, r.id, p.organization_id, p.id from public.profiles p
join (values
  ('75000000-0000-4000-8000-000000000011'::uuid, 'student'::public.role_key),
  ('75000000-0000-4000-8000-000000000012'::uuid, 'student'::public.role_key),
  ('75000000-0000-4000-8000-000000000013'::uuid, 'admin'::public.role_key),
  ('75000000-0000-4000-8000-000000000014'::uuid, 'lecturer'::public.role_key),
  ('75000000-0000-4000-8000-000000000015'::uuid, 'admin'::public.role_key),
  ('75000000-0000-4000-8000-000000000016'::uuid, 'lecturer'::public.role_key)) a(id,role_key) on p.id = a.id
join public.roles r on r.key = a.role_key;
-- Deliberately NO enrollment, courses, classes, approvals, or expert fixtures.
select is((select count(*)::int from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000001'), 3, 'Future active organization automatically has three builtins');
select is((select count(*)::int from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000003'), 0, 'Inactive organization is not provisioned');
update public.organizations set is_active=true where id='75000000-0000-4000-8000-000000000003';
select is((select count(*)::int from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000003' and status='published'), 3, 'Activating a future organization publishes all three');
select is((select count(*)::int from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000001' and system_key='student-platform-feedback-v1'), 0, 'New organizations never receive the retired generic questionnaire');
select ok(not exists (select 1 from public.student_research_forms where system_key='student-platform-feedback-v1' and status <> 'closed'), 'Any pre-upgrade generic forms are closed');
select ok(not exists (select 1 from public.organizations o where o.is_active and
  (select count(*) from public.student_research_forms f where f.organization_id=o.id and f.system_key in
    ('proposal-student-needs-v1','proposal-student-response-v1','proposal-lecturer-response-v1') and f.status='published') <> 3), 'All existing active organizations have all three published templates');
select is((select jsonb_array_length(questions) from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000001' and system_key='proposal-student-needs-v1'), 10, 'Lampiran 11 has exactly ten items');
select is((select jsonb_array_length(questions) from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000001' and system_key='proposal-student-response-v1'), 11, 'Lampiran 9 has ten ratings plus optional saran');
select is((select jsonb_array_length(questions) from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000001' and system_key='proposal-lecturer-response-v1'), 12, 'Lampiran 8 has eleven ratings plus optional saran');
select is((select jsonb_object_agg(indicator, n) from (
  select q->>'indicator' as indicator, count(*) as n from public.student_research_forms f,
    lateral jsonb_array_elements(f.questions) q
  where f.organization_id='75000000-0000-4000-8000-000000000001' and f.system_key='proposal-student-response-v1' and q->>'type'='rating'
  group by q->>'indicator') s), '{"Kognitif":4,"Afektif":3,"Konatif":3}'::jsonb, 'Lampiran 9 preserves 4/3/3 indicators');

-- Reconstruct a synthetic historical 0054 archive, not new production data.
-- Only fixture INSERT bypasses the two draft/canonical insertion guards; restore
-- them immediately. Deferred publication, constraints, and all response guards
-- stay enabled. No existing form or answer is edited by fixture setup.
-- Flush auto-provision events before ALTER TABLE and check the closed legacy
-- fixture immediately, so reenabling guards has no pending trigger events.
set constraints student_research_builtin_published immediate;
alter table public.student_research_forms disable trigger student_research_builtin_integrity;
alter table public.student_research_forms disable trigger student_research_form_integrity;
insert into public.student_research_forms(id,organization_id,system_key,title,instructions,questions,created_by,status,published_at,created_at,updated_at)
select '75000000-0000-4000-8000-000000000021','75000000-0000-4000-8000-000000000001','student-platform-feedback-v1',
  d->>'title',d->>'instructions',d->'questions',null,'closed','2026-12-01Z','2026-11-30Z','2026-12-01Z'
from (select public.student_research_builtin_definition() d) s;
alter table public.student_research_forms enable trigger student_research_builtin_integrity;
alter table public.student_research_forms enable trigger student_research_form_integrity;
set constraints student_research_builtin_published deferred;
insert into public.student_research_forms(id,organization_id,title,instructions,questions,created_by) values
  ('75000000-0000-4000-8000-000000000022','75000000-0000-4000-8000-000000000001','Custom four-point','Test-only instructions',
    '[{"id":"q1","type":"rating","text":"Default four","required":true},{"id":"q2","type":"rating","text":"Explicit four","required":false,"ratingMax":4}]','75000000-0000-4000-8000-000000000013'),
  ('75000000-0000-4000-8000-000000000023','75000000-0000-4000-8000-000000000001','Custom mixed scales','Test-only instructions',
    '[{"id":"q1","type":"rating","text":"Five","required":true,"ratingMax":5},{"id":"q2","type":"rating","text":"Four","required":true}]','75000000-0000-4000-8000-000000000013');
update public.student_research_forms set status='published' where id in ('75000000-0000-4000-8000-000000000022','75000000-0000-4000-8000-000000000023');
insert into public.student_research_responses(id,organization_id,form_id,student_id,answers,affiliation,form_snapshot,status,identity_snapshot,consent_version,consent_statement,submitted_at,attested_at,created_at,updated_at)
select '75000000-0000-4000-8000-000000000031',f.organization_id,f.id,'75000000-0000-4000-8000-000000000011',
  '{"q1":"Historical test response","q2":4}', '{"university":"Test U","faculty":"Test F","program":"Test P","provenance":"respondent_reported"}',
  jsonb_build_object('form_id',f.id,'version',f.version,'title',f.title,'instructions',f.instructions,'questions',f.questions),
  'submitted','{"profile_id":"75000000-0000-4000-8000-000000000011","full_name":"Historical Test Name"}',
  'identified-export-v1','Historical v1 attestation','2026-12-01Z','2026-12-01Z','2026-12-01Z','2026-12-01Z'
from public.student_research_forms f where f.id='75000000-0000-4000-8000-000000000021';
insert into public.student_research_responses(id,organization_id,form_id,student_id,affiliation,form_snapshot)
select '75000000-0000-4000-8000-000000000032',f.organization_id,f.id,'75000000-0000-4000-8000-000000000012',
  '{"university":"","faculty":"","program":""}',
  jsonb_build_object('form_id',f.id,'version',f.version,'title',f.title,'instructions',f.instructions,'questions',f.questions)
from public.student_research_forms f where f.id='75000000-0000-4000-8000-000000000022';

create temp table proposal_form_ids as select coalesce(system_key, case when id='75000000-0000-4000-8000-000000000022' then 'custom4' else 'mixed' end) as key,id
from public.student_research_forms where organization_id='75000000-0000-4000-8000-000000000001';
create temp table proposal_saved_rows(label text primary key,payload jsonb);
grant select on proposal_form_ids to authenticated;
grant select,insert on proposal_saved_rows to authenticated;
insert into proposal_saved_rows values
  ('forms-before', (select jsonb_agg(to_jsonb(f) order by id) from public.student_research_forms f where organization_id='75000000-0000-4000-8000-000000000001')),
  ('legacy-before', (select to_jsonb(r) from public.student_research_responses r where id='75000000-0000-4000-8000-000000000031')),
  ('old-draft-snapshot', (select form_snapshot from public.student_research_responses where id='75000000-0000-4000-8000-000000000032'));
select lives_ok($$select public.student_research_provision_builtin('75000000-0000-4000-8000-000000000001')$$, 'Repeated provisioning is idempotent');
select is((select jsonb_agg(to_jsonb(f) order by id) from public.student_research_forms f where organization_id='75000000-0000-4000-8000-000000000001'),
  (select payload from proposal_saved_rows where label='forms-before'), 'Repeated provisioning preserves every definition, version, status, and timestamp');
select is((select to_jsonb(r) from public.student_research_responses r where id='75000000-0000-4000-8000-000000000031'),
  (select payload from proposal_saved_rows where label='legacy-before'), 'Old response, four-point values, consent, snapshots and timestamps are unchanged');
select lives_ok('set constraints student_research_builtin_published immediate', 'Deferred constraint permits closed legacy and published proposal forms');
set constraints student_research_builtin_published deferred;
select throws_ok($test$do $body$
declare d jsonb;
begin
  insert into public.organizations(id,name,code,is_active)
    values ('75000000-0000-4000-8000-000000000004','Unpublished fixture','PROP-D',false);
  d := public.student_research_builtin_definition('proposal-student-needs-v1');
  insert into public.student_research_forms(organization_id,system_key,title,instructions,questions,audience,source_metadata)
    values ('75000000-0000-4000-8000-000000000004',d->>'system_key',d->>'title',d->>'instructions',d->'questions',d->>'audience',d->'source_metadata');
  set constraints student_research_builtin_published immediate;
end;
$body$;$test$,'23514',null,'A canonical draft cannot survive its deferred publication check');

create function pg_temp.proposal_id(p_key text) returns uuid language sql as $$
  select id from pg_temp.proposal_form_ids where key=p_key;
$$;
create function pg_temp.proposal_answers(p_count integer) returns jsonb language sql as $$
  select jsonb_object_agg('q'||n, 1 + n % 5) from generate_series(1,p_count) n;
$$;
create function pg_temp.proposal_respond(p_key text, p_answers jsonb default '{}', p_final boolean default false,
  p_attested boolean default false, p_revision integer default 0)
returns public.student_research_responses language sql as $$
  select public.student_research_save_response(pg_temp.proposal_id(p_key),p_revision,p_answers,
    '{"university":"Reported Test U","faculty":"Reported Test F","program":"Reported Test P","full_name":"FORGED","audience":"lecturer","source_metadata":{"forged":true}}',p_final,p_attested);
$$;

-- Canonical content, audience and source cannot be forged even by privileged DML.
select throws_ok($$update public.student_research_forms set audience='lecturer' where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Builtin audience immutable');
select throws_ok($$update public.student_research_forms set source_metadata='{}' where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Builtin source metadata immutable');
select throws_ok($$update public.student_research_forms set version=99 where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Builtin version cannot be silently normalized');
select throws_ok($$update public.student_research_forms set questions=jsonb_set(questions,'{0,ratingMax}','4') where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Builtin question metadata immutable');
select throws_ok($$update public.student_research_forms set status='closed' where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Proposal builtins always published');
select throws_ok($$update public.student_research_forms set status='published' where id=pg_temp.proposal_id('student-platform-feedback-v1')$$,'23514',null,'Legacy builtin cannot reopen');
select throws_ok($$update public.student_research_forms set source_metadata='{}' where id=pg_temp.proposal_id('custom4')$$,'23514',null,'Custom forms cannot forge source provenance');
select throws_ok($$update public.student_research_forms set audience='lecturer' where id=pg_temp.proposal_id('custom4')$$,'23514',null,'Custom forms stay student-only');
select throws_ok($$insert into public.student_research_forms(organization_id,system_key,title,instructions,questions,audience,source_metadata)
  select '75000000-0000-4000-8000-000000000001',system_key,title,instructions,questions,audience,'{}' from public.student_research_forms where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Insertion rejects counterfeit source before conflict handling');
select throws_ok($$insert into public.student_research_forms(organization_id,title,instructions,questions,created_by)
  values ('75000000-0000-4000-8000-000000000001','No creator','Instructions','[{"id":"q1","type":"text","text":"Q","required":false}]',null)$$,'23514',null,'Only system forms can have NULL creator');
select throws_ok($$insert into public.student_research_forms(organization_id,title,instructions,questions,created_by,audience)
  values ('75000000-0000-4000-8000-000000000001','Forged audience','Instructions','[{"id":"q1","type":"text","text":"Q","required":false}]','75000000-0000-4000-8000-000000000013','lecturer')$$,'23514',null,'Custom insertion cannot choose lecturer audience');

-- Retain old limits and validate optional metadata strictly, not via casts.
select throws_ok(format('select public.student_research_validate_questions(%L::jsonb)',jsonb_build_array(
  jsonb_build_object('id','q1','type','rating','text','Q','required',true,'ratingMax',v))), '22023', null,
  'Invalid ratingMax rejected: '||v::text) from (values ('0'::jsonb),('6'),('4.5'),('"5"'),('null'),('true'),('{}')) t(v);
select throws_ok(format('select public.student_research_validate_questions(%L::jsonb)',jsonb_build_array(
  jsonb_build_object('id','q1','type','rating','text','Q','required',true) || v)), '22023', null,
  'Invalid optional question metadata rejected: '||v::text) from (values
  ('{"indicator":42}'::jsonb),('{"indicator":""}'),('{"sourceParagraph":false}'),('{"sourceParagraph":null}'),
  ('{"sourceItem":"1"}'),('{"sourceItem":0}'),('{"sourceItem":101}'),('{"sourceItem":1.5}'),
  (jsonb_build_object('indicator',repeat('x',201))),(jsonb_build_object('sourceParagraph',repeat('x',61)))) t(v);
select lives_ok($$select public.student_research_validate_questions('[{"id":"q1","type":"rating","text":"Q","required":true},{"id":"q2","type":"rating","text":"Q","required":true,"ratingMax":4},{"id":"q3","type":"rating","text":"Q","required":true,"ratingMax":5,"indicator":"Test","sourceParagraph":"P1","sourceItem":1}]')$$,'Absent, explicit four and five maxima are valid');
select throws_ok($$select public.student_research_validate_questions('[]')$$,'22023',null,'Empty questions still rejected');
select throws_ok($$select public.student_research_validate_questions('[{"id":"q1","type":"rating","text":"Q","required":true},{"id":"q1","type":"rating","text":"Q","required":true}]')$$,'22023',null,'Duplicate question IDs still rejected');
select throws_ok($$select public.student_research_validate_questions(jsonb_build_array(jsonb_build_object('id','q1','type','rating','text',repeat('x',2001),'required',true)))$$,'22023',null,'Question text length remains limited');
select throws_ok($$select public.student_research_validate_questions((select jsonb_agg(jsonb_build_object('id','q'||n,'type','rating','text','Q','required',true)) from generate_series(1,101) n))$$,'22023',null,'Maximum 100 questions remains enforced');

select pg_temp.proposal_act('75000000-0000-4000-8000-000000000011');
select is((select count(*)::int from public.student_research_forms where status='published' and system_key is not null),2,'Unenrolled active student sees exactly two active builtins');
select is((select count(*)::int from public.student_research_forms where audience='lecturer'),0,'Student cannot read lecturer forms');
select throws_ok($$select pg_temp.proposal_respond('proposal-lecturer-response-v1')$$,'42501',null,'Student cannot answer lecturer form despite forged affiliation audience');
select is(has_function_privilege('authenticated','public.student_research_builtin_definition(text)','execute'),false,'Internal canonical catalog is not callable by API roles');
select is(has_function_privilege('authenticated','public.student_research_provision_builtin(uuid)','execute'),false,'API callers cannot provision arbitrary tenants');
select is(has_function_privilege('anon','public.student_research_withdraw_response(uuid)','execute'),false,'Anon cannot withdraw');
select is(has_table_privilege('authenticated','public.student_research_responses','insert'),false,'No direct impersonating response inserts');
select is(has_table_privilege('authenticated','public.student_research_responses','update'),false,'Withdrawal does not grant direct response updates');
select is(has_table_privilege('authenticated','public.student_research_forms','update'),false,'No direct form metadata updates');
select lives_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1','{"q1":5}')$$,'Five-point form accepts 5 in incomplete draft without enrollment/approval');
select throws_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1','{}')$$,'40001',null,'Optimistic revision still rejects stale saves');
select throws_ok(format('select pg_temp.proposal_respond(%L,%L::jsonb,false,false,1)',
  'proposal-student-needs-v1',jsonb_build_object('q1',v)), '22023',null,'Invalid rating rejected: '||v::text)
from (values ('0'::jsonb),('6'),('4.5'),('"5"'),('null'),('true')) t(v);
select throws_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1','{"q1":5}',true,true,1)$$,'22023',null,'Final requires all ten ratings');
select throws_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1',pg_temp.proposal_answers(10),true,false,1)$$,'22023',null,'Final requires explicit consent');
select throws_ok($$select public.student_research_withdraw_response((select id from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')))$$,'22023',null,'Draft cannot be withdrawn');
select throws_ok($$select pg_temp.proposal_respond('custom4','{"q1":5}')$$,'22023',null,'Old default-four question rejects five');
select throws_ok($$select pg_temp.proposal_respond('custom4','{"q2":5}')$$,'22023',null,'Explicit-four question rejects five');
select throws_ok($$select pg_temp.proposal_respond('mixed','{"q1":5,"q2":5}')$$,'22023',null,'Validation uses each question max, not a form-wide five');
select lives_ok($$select pg_temp.proposal_respond('mixed','{"q1":5,"q2":4}')$$,'Custom questions may explicitly opt into five');
select lives_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1',pg_temp.proposal_answers(10),true,true,1)$$,'Complete proposal needs response finalizes');
insert into proposal_saved_rows select 'needs-final',to_jsonb(r) from public.student_research_responses r where form_id=pg_temp.proposal_id('proposal-student-needs-v1');
select lives_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1','{"q1":1}',true,false,0)$$,'Stale final retry returns original atomically');
select is((select to_jsonb(r) from public.student_research_responses r where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),
  (select payload from proposal_saved_rows where label='needs-final'),'Idempotent retry changes no final field');
select is((select consent_version from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),'identified-export-v2-proposal','New final consent uses v2');
select is((select consent_statement from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),
  'Saya telah memperoleh penjelasan penelitian dan mengisi secara sukarela. Saya menyetujui admin institusi melihat identitas akun, afiliasi yang saya laporkan, dan jawaban untuk administrasi penelitian; berkas analisis menggunakan kode, bukan nama atau NIM. Saya dapat menolak atau menarik persetujuan tanpa akibat terhadap nilai atau kedudukan akademik. Jawaban final tidak dapat diedit; penarikan persetujuan menghentikan penyertaannya dalam rekap dan ekspor berikutnya.','Consent statement is exact');
select is((select identity_snapshot->>'full_name' from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),'Proposal Student One','Identity comes from session, not forged client fields');
select is((select form_snapshot->>'audience' from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),'student','Audience snapshot comes from form');
select is((select form_snapshot->>'system_key' from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),'proposal-student-needs-v1','Snapshot carries canonical system key');
select is((select form_snapshot->'source_metadata' from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),
  (select source_metadata from public.student_research_forms where id=pg_temp.proposal_id('proposal-student-needs-v1')),'Source snapshot is exact and ignores forged affiliation metadata');
select is((select form_snapshot->'questions' from public.student_research_responses where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),
  (select questions from public.student_research_forms where id=pg_temp.proposal_id('proposal-student-needs-v1')),'Complete question metadata is snapshotted');
select lives_ok($$select pg_temp.proposal_respond('student-platform-feedback-v1','{}',true,false,0)$$,'Historical final retry works on closed legacy');
select is((select to_jsonb(r) from public.student_research_responses r where id='75000000-0000-4000-8000-000000000031'),
  (select payload from proposal_saved_rows where label='legacy-before'),'Legacy retry does not translate answers or upgrade consent/snapshot');

select pg_temp.proposal_act('75000000-0000-4000-8000-000000000012');
select is((select count(*)::int from public.student_research_responses where student_id='75000000-0000-4000-8000-000000000011'),0,'Other student cannot read peer drafts or finals');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'42501',null,'Other student cannot withdraw a response');
select throws_ok($$select pg_temp.proposal_respond('student-platform-feedback-v1')$$,'22023',null,'Closed generic rejects new responses');
select lives_ok($$select pg_temp.proposal_respond('custom4','{"q1":4}',true,true,1)$$,'A pre-upgrade custom draft can finalize under v2');
select is((select form_snapshot from public.student_research_responses where id='75000000-0000-4000-8000-000000000032'),
  (select payload from proposal_saved_rows where label='old-draft-snapshot'),'Pre-upgrade draft retains old snapshot shape');
select lives_ok($$select pg_temp.proposal_respond('proposal-student-response-v1',pg_temp.proposal_answers(10),true,true)$$,'Student response final allows omitted optional saran');

select pg_temp.proposal_act('75000000-0000-4000-8000-000000000014');
select is((select count(*)::int from public.student_research_forms),1,'Lecturer sees only own-audience Lampiran 8 form');
select is((select count(*)::int from public.student_research_responses),0,'Lecturer cannot see student responses');
select throws_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1')$$,'42501',null,'Lecturer cannot submit as student');
select throws_ok($$select public.student_research_export_manifest()$$,'42501',null,'Lecturer cannot export student responses');
select lives_ok($$select pg_temp.proposal_respond('proposal-lecturer-response-v1',pg_temp.proposal_answers(11),true,true)$$,'Lecturer answers own Lampiran 8 without approval');
insert into proposal_saved_rows select 'lecturer-final',to_jsonb(r) from public.student_research_responses r;
select is((select count(*)::int from public.student_research_responses),1,'Lecturer reads only own final');
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000016');
select is((select count(*)::int from public.student_research_responses),0,'Second lecturer cannot read first lecturer response');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='lecturer-final'))$$,'42501',null,'Second lecturer cannot withdraw another lecturer response');

select pg_temp.proposal_act('75000000-0000-4000-8000-000000000015');
select is((select count(*)::int from public.student_research_responses),0,'Other-tenant admin sees no responses');
select is(jsonb_array_length(public.student_research_export_manifest()->'ids'),0,'Other-tenant manifest is empty');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'42501',null,'Other-tenant admin cannot withdraw');
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000013');
select is((select count(*)::int from public.student_research_forms where system_key like 'proposal-%'),3,'Admin sees all three same-tenant builtins');
select is((select count(*)::int from public.student_research_responses),5,'Admin sees all same-tenant finals, never drafts');
select is(jsonb_array_length(public.student_research_export_manifest()->'ids'),5,'Manifest contains complete v1 and v2 membership');
select is(public.student_research_export_manifest()->'ids',
  (select jsonb_agg(id order by submitted_at,id) from public.student_research_responses),'Manifest retains stable deterministic ordering');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'42501',null,'Admin cannot withdraw on behalf of respondent');
select throws_ok($$select public.student_research_manage_form(id,version,title,instructions,questions,'closed') from public.student_research_forms where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Admin manage RPC cannot close builtin');
select throws_ok($$select public.student_research_manage_form(id,version,'Forged template',instructions,questions,'published') from public.student_research_forms where id=pg_temp.proposal_id('proposal-student-needs-v1')$$,'23514',null,'Admin manage RPC cannot rewrite builtin content');
select lives_ok($$select public.student_research_manage_form(null,0,'Admin custom draft','Instructions','[{"id":"q1","type":"rating","text":"Q","required":true}]','draft')$$,'Existing admin RPC still creates custom draft');
select is((select audience from public.student_research_forms where title='Admin custom draft'),'student','Custom default audience remains student');
select is((select source_metadata from public.student_research_forms where title='Admin custom draft'),null::jsonb,'Custom RPC cannot forge canonical provenance');
select is((select created_by::text from public.student_research_forms where title='Admin custom draft'),'75000000-0000-4000-8000-000000000013','Custom creator comes from authenticated session');

-- Even a privileged UPDATE may not co-edit final fields, withdraw drafts,
-- clear/rewrite withdrawal, or remove a response. Only the RPC has API DML.
select pg_temp.proposal_reset();
select throws_ok($$update public.student_research_responses set answers='{}' where id=(select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final')$$,'23514',null,'Privileged final-answer edit denied');
select throws_ok($$update public.student_research_responses set withdrawn_at=clock_timestamp() where form_id=pg_temp.proposal_id('mixed')$$,'23514',null,'Privileged draft withdrawal denied');
select set_config('request.jwt.claims','{"sub":"75000000-0000-4000-8000-000000000011","role":"authenticated"}',true);
select throws_ok($$update public.student_research_responses set withdrawn_at=clock_timestamp(),answers='{}' where id=(select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final')$$,'23514',null,'Withdrawal cannot co-edit answers even with owner identity');
select throws_ok($$update public.student_research_responses set withdrawn_at=clock_timestamp(),updated_at=clock_timestamp() where id=(select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final')$$,'23514',null,'Withdrawal cannot co-edit timestamps');
select pg_temp.proposal_reset();
update auth.users set raw_app_meta_data='{"must_change_password":true}' where id='75000000-0000-4000-8000-000000000011';
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000011');
select is((select count(*)::int from public.student_research_forms),0,'Password-reset student cannot read forms');
select throws_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1')$$,'42501',null,'Password-reset guard precedes idempotent final retry');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'42501',null,'Password-reset account cannot withdraw');
select pg_temp.proposal_reset();
update auth.users set raw_app_meta_data='{}' where id='75000000-0000-4000-8000-000000000011';
update public.profiles set is_active=false where id='75000000-0000-4000-8000-000000000011';
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000011');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'42501',null,'Inactive profile cannot withdraw');
select pg_temp.proposal_reset();
update public.profiles set is_active=true where id='75000000-0000-4000-8000-000000000011';
update public.organizations set is_active=false where id='75000000-0000-4000-8000-000000000001';
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000011');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'42501',null,'Inactive tenant cannot withdraw');
select pg_temp.proposal_reset();
update public.organizations set is_active=true where id='75000000-0000-4000-8000-000000000001';
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000011');
select lives_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'Owner can withdraw final consent');
select is((select to_jsonb(r)-'withdrawn_at' from public.student_research_responses r where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),
  (select payload-'withdrawn_at' from proposal_saved_rows where label='needs-final'),'Withdrawal changes only withdrawn_at; answers remain owner-readable');
insert into proposal_saved_rows select 'needs-withdrawn',to_jsonb(r) from public.student_research_responses r where form_id=pg_temp.proposal_id('proposal-student-needs-v1');
select lives_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'Repeat withdrawal is idempotent');
select lives_ok($$select pg_temp.proposal_respond('proposal-student-needs-v1','{"q1":1}',true,true,0)$$,'Final save retry cannot reverse withdrawal');
select is((select to_jsonb(r) from public.student_research_responses r where form_id=pg_temp.proposal_id('proposal-student-needs-v1')),
  (select payload from proposal_saved_rows where label='needs-withdrawn'),'All fields including first withdrawal timestamp are stable');
select lives_ok($$select public.student_research_withdraw_response('75000000-0000-4000-8000-000000000031')$$,'Historical v1 consent can also be withdrawn');
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000014');
select lives_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='lecturer-final'))$$,'Lecturer can withdraw own Lampiran 8');
select is((select count(*)::int from public.student_research_responses),1,'Lecturer still reads own withdrawn final');
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000013');
select is((select count(*)::int from public.student_research_responses),2,'Admin excludes withdrawn v1, student v2 and lecturer v2');
select is(jsonb_array_length(public.student_research_export_manifest()->'ids'),2,'Every future manifest excludes withdrawn consent');
select is((select count(*)::int from public.student_research_responses where id=(select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final')),0,'Captured old export IDs cannot bypass RLS after withdrawal');
select pg_temp.proposal_reset();
select throws_ok($$update public.student_research_responses set withdrawn_at=null where id=(select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final')$$,'23514',null,'Withdrawal cannot be cleared');
select throws_ok($$update public.student_research_responses set withdrawn_at=clock_timestamp() where id=(select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final')$$,'23514',null,'First withdrawal timestamp cannot be changed');
select throws_ok($$delete from public.student_research_responses where id=(select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final')$$,'23514',null,'Withdrawn response cannot be deleted');
update public.role_assignments set revoked_at=now(),revoked_by=profile_id where profile_id='75000000-0000-4000-8000-000000000011';
select pg_temp.proposal_act('75000000-0000-4000-8000-000000000011');
select throws_ok($$select public.student_research_withdraw_response((select (payload->>'id')::uuid from proposal_saved_rows where label='needs-final'))$$,'42501',null,'Revoked role cannot use idempotent withdrawal as read bypass');
select is((select count(*)::int from public.student_research_responses),0,'Revoked role loses owner read access');
select pg_temp.proposal_reset();
select is((select count(*)::int from pg_policies where schemaname='public' and tablename in ('student_research_forms','student_research_responses')),2,'Only guarded questionnaire read policies exist; no broad admin read bypass');
select lives_ok('set constraints student_research_builtin_published immediate','Publication invariant holds through all operations');

select * from finish();
rollback;