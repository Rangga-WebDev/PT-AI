-- Disposable fixtures only; every row, trigger, and assertion rolls back.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.actor(p_id uuid) returns void language plpgsql as $$
begin
  execute 'set local role authenticated';
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
end;
$$;
create function pg_temp.service() returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', '{}', true);
end;
$$;
create temp table refs (key text primary key, id uuid);
grant all on refs to authenticated;
create function pg_temp.ref(p_key text) returns uuid language sql stable as $$ select id from pg_temp.refs where key = p_key $$;

insert into public.organizations (id, name, code) values
 ('52000000-0000-4000-8000-000000000001', 'Academic Fixture A', 'AC52-A'),
 ('52000000-0000-4000-8000-000000000101', 'Academic Fixture B', 'AC52-B');
insert into auth.users (id, email) values
 ('52000000-0000-4000-8000-000000000010', 'ac52-lecturer@test.invalid'),
 ('52000000-0000-4000-8000-000000000011', 'ac52-other@test.invalid'),
 ('52000000-0000-4000-8000-000000000012', 'ac52-student@test.invalid'),
 ('52000000-0000-4000-8000-000000000013', 'ac52-admin@test.invalid');
insert into public.profiles (id, organization_id, full_name, identifier)
select id, '52000000-0000-4000-8000-000000000001', 'Academic test', email
from auth.users where email like 'ac52-%@test.invalid';
insert into public.role_assignments (profile_id, role_id, organization_id, granted_by)
select p.id, r.id, p.organization_id, p.id from public.profiles p
join public.roles r on r.key = case
  when p.id = '52000000-0000-4000-8000-000000000012' then 'student'::public.role_key
  when p.id = '52000000-0000-4000-8000-000000000013' then 'admin'::public.role_key
  else 'lecturer'::public.role_key end
where p.identifier like 'ac52-%@test.invalid';

insert into public.faculties (id, organization_id, name, code) values
 ('52000000-0000-4000-8000-000000000102', '52000000-0000-4000-8000-000000000101', 'Foreign Faculty', 'F');
insert into public.study_programs (id, faculty_id, name, code, degree_level) values
 ('52000000-0000-4000-8000-000000000103', '52000000-0000-4000-8000-000000000102', 'Foreign Program', 'P', 's1');
insert into public.academic_periods (id, organization_id, name, code, start_date, end_date) values
 ('52000000-0000-4000-8000-000000000104', '52000000-0000-4000-8000-000000000101', 'Foreign Period', 'T', '2027-01-01', '2027-06-01');
insert into public.courses (id, organization_id, study_program_id, name, code, credits, created_by) values
 ('52000000-0000-4000-8000-000000000105', '52000000-0000-4000-8000-000000000101', '52000000-0000-4000-8000-000000000103', 'Foreign Course', 'C', 2, '52000000-0000-4000-8000-000000000013'),
 -- Deliberately inconsistent legacy/admin data: course tenant alone is insufficient.
 ('52000000-0000-4000-8000-000000000106', '52000000-0000-4000-8000-000000000001', '52000000-0000-4000-8000-000000000103', 'Mismatched Course', 'BAD', 2, '52000000-0000-4000-8000-000000000013');

select pg_temp.actor('52000000-0000-4000-8000-000000000010');
select is((select count(*)::int from public.faculties where organization_id = '52000000-0000-4000-8000-000000000101'), 0, 'Foreign faculties cannot be listed');
select is((select count(*)::int from public.study_programs where id = '52000000-0000-4000-8000-000000000103'), 0, 'Foreign programs cannot be listed');
select is((select count(*)::int from public.academic_periods where organization_id = '52000000-0000-4000-8000-000000000101'), 0, 'Foreign periods cannot be listed');
select is((select count(*)::int from public.courses where organization_id = '52000000-0000-4000-8000-000000000101'), 0, 'Foreign courses cannot be listed');
select throws_ok($$update public.profiles set organization_id = '52000000-0000-4000-8000-000000000101' where id = auth.uid()$$, '42501', null, 'Actor cannot forge own institution');
insert into refs values ('faculty', public.create_lecturer_faculty('New Faculty', 'NEW'));
select is((select organization_id from public.faculties where id = pg_temp.ref('faculty')), public.current_organization_id(), 'Faculty belongs only to actor institution');
select throws_ok($$select public.create_lecturer_faculty('Duplicate', 'NEW')$$, '23505', null, 'Duplicate code rejected');
select throws_ok($$select public.create_lecturer_faculty(null, 'NULL')$$, '22023', null, 'Direct RPC validates null name');
insert into refs values ('program', public.create_lecturer_study_program(pg_temp.ref('faculty'), 'New Program', 'NEW', 's1'));
select is((select faculty_id from public.study_programs where id = pg_temp.ref('program')), pg_temp.ref('faculty'), 'Program uses chosen own faculty');
select throws_ok($$select public.create_lecturer_study_program('52000000-0000-4000-8000-000000000102', 'Bad', 'BAD', 's1')$$, 'P0002', null, 'Foreign faculty rejected');
select throws_ok($$select public.create_lecturer_study_program(pg_temp.ref('faculty'), 'Bad', 'BAD', 'admin')$$, '22023', null, 'Invalid degree rejected');
insert into refs values ('period', public.create_lecturer_academic_period('New Period', 'NEW', '2027-01-01', '2027-06-01'));
select is((select organization_id from public.academic_periods where id = pg_temp.ref('period')), public.current_organization_id(), 'Period belongs only to actor institution');
select throws_ok($$select public.create_lecturer_academic_period('Bad', 'BAD', '2027-06-01', '2027-01-01')$$, '22023', null, 'Reversed period rejected');
insert into refs values ('course', public.create_lecturer_course(pg_temp.ref('program'), 'New Course', 'NEW', 2::smallint));
select is((select created_by from public.courses where id = pg_temp.ref('course')), auth.uid(), 'Course creator is current uid');
select is((select organization_id from public.courses where id = pg_temp.ref('course')), public.current_organization_id(), 'Course organization is server assigned');
select throws_ok($$select public.create_lecturer_course('52000000-0000-4000-8000-000000000103', 'Bad', 'BAD', 2::smallint)$$, 'P0002', null, 'Foreign program rejected');
select throws_ok($$select public.create_lecturer_course(pg_temp.ref('program'), 'Bad', 'BAD', 9::smallint)$$, '22023', null, 'Direct RPC validates credits');

insert into refs values ('class', public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), 'A'));
insert into refs values ('class2', public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), 'B'));
select is((select created_by from public.classes where id = pg_temp.ref('class')), auth.uid(), 'Class creator is current uid');
select is((select status::text from public.classes where id = pg_temp.ref('class')), 'draft', 'New class starts as draft');
select is((select count(*)::int from public.class_lecturers where class_id = pg_temp.ref('class') and lecturer_id = auth.uid() and assigned_by = auth.uid() and role_in_class = 'coordinator'), 1, 'Only actor self-assigned as coordinator');
select ok((select join_code ~ '^[A-F0-9]{12}$' from public.classes where id = pg_temp.ref('class')), 'Fresh join code generated by default 0036');
select isnt((select join_code from public.classes where id = pg_temp.ref('class')), (select join_code from public.classes where id = pg_temp.ref('class2')), 'Distinct classes have distinct join codes');
select throws_ok($$select public.create_lecturer_class('52000000-0000-4000-8000-000000000105', pg_temp.ref('period'), 'BAD')$$, 'P0002', null, 'Foreign course rejected');
select throws_ok($$select public.create_lecturer_class('52000000-0000-4000-8000-000000000106', pg_temp.ref('period'), 'BAD')$$, 'P0002', null, 'Course with foreign program/faculty rejected');
select throws_ok($$select public.create_lecturer_class(pg_temp.ref('course'), '52000000-0000-4000-8000-000000000104', 'BAD')$$, 'P0002', null, 'Foreign period rejected');
select throws_ok($$select public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), null)$$, '22023', null, 'Null class code rejected');
select throws_ok($$select public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), 'BAD', 501::smallint)$$, '22023', null, 'Direct RPC validates capacity');
select throws_ok($$select public.create_lecturer_class(p_course_id => pg_temp.ref('course'), p_academic_period_id => pg_temp.ref('period'), p_code => 'BAD', p_status => 'published')$$, '42883', null, 'RPC has no status/assignment escalation parameter');
select throws_ok($$insert into public.classes (course_id, academic_period_id, name, code, created_by) values (pg_temp.ref('course'), pg_temp.ref('period'), 'Bypass', 'BYPASS', auth.uid())$$, '42501', null, 'No direct class insert bypass');
select throws_ok($$insert into public.class_lecturers (class_id, lecturer_id, assigned_by) values (pg_temp.ref('class'), '52000000-0000-4000-8000-000000000011', auth.uid())$$, '42501', null, 'Cannot assign another lecturer');
select throws_ok($$insert into public.role_assignments (profile_id, role_id, organization_id, granted_by) select auth.uid(), id, public.current_organization_id(), auth.uid() from public.roles where key = 'admin'$$, '42501', null, 'Cannot escalate to administrator');
select throws_ok($$update public.classes set course_id = '52000000-0000-4000-8000-000000000105' where id = pg_temp.ref('class')$$, '42501', null, 'Class update cannot move to foreign course');
select throws_ok($$update public.classes set academic_period_id = '52000000-0000-4000-8000-000000000104' where id = pg_temp.ref('class')$$, '42501', null, 'Class update cannot move to foreign period');
select lives_ok($$update public.classes set status = 'published', name = 'Renamed' where id = pg_temp.ref('class')$$, 'Legitimate publish/name update remains supported');

-- Fail the SECOND insert, not validation: prove class + assignment + audit rollback.
select pg_temp.service();
create function pg_temp.fail_assignment() returns trigger language plpgsql as $$ begin raise exception 'test_assignment_failure'; end; $$;
create trigger test_academic_fail_assignment before insert on public.class_lecturers for each row execute function pg_temp.fail_assignment();
select pg_temp.actor('52000000-0000-4000-8000-000000000010');
select throws_ok($$select public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), 'ROLLBACK')$$, 'P0001', 'test_assignment_failure', 'Second insert failure aborts entire RPC');
select pg_temp.service();
select is((select count(*)::int from public.classes where course_id = pg_temp.ref('course') and code = 'ROLLBACK'), 0, 'No orphan class remains after assignment failure');
select is((select count(*)::int from public.audit_logs where actor_id = '52000000-0000-4000-8000-000000000010' and action = 'class_created'), 2, 'Failed creation leaves no audit success');
drop trigger test_academic_fail_assignment on public.class_lecturers;

select pg_temp.actor('52000000-0000-4000-8000-000000000011');
select throws_ok($$insert into public.class_lecturers (class_id, lecturer_id, assigned_by) values (pg_temp.ref('class'), auth.uid(), auth.uid())$$, '42501', null, 'Other lecturer cannot self-assign arbitrary class');
select is((select count(*)::int from public.classes where id = pg_temp.ref('class')), 0, 'Other lecturer cannot see unassigned class');

select pg_temp.actor('52000000-0000-4000-8000-000000000012');
select throws_ok($$select public.create_lecturer_faculty('Student', 'STUDENT')$$, '42501', null, 'Student denied faculty RPC');
select throws_ok($$select public.create_lecturer_study_program(pg_temp.ref('faculty'), 'Student', 'STUDENT', 's1')$$, '42501', null, 'Student denied program RPC');
select throws_ok($$select public.create_lecturer_academic_period('Student', 'STUDENT', '2027-01-01', '2027-06-01')$$, '42501', null, 'Student denied period RPC');
select throws_ok($$select public.create_lecturer_course(pg_temp.ref('program'), 'Student', 'STUDENT', 2::smallint)$$, '42501', null, 'Student denied course RPC');
select throws_ok($$select public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), 'STUDENT')$$, '42501', null, 'Student denied class RPC');

select pg_temp.service();
update auth.users set raw_app_meta_data = '{"must_change_password":true}' where id = '52000000-0000-4000-8000-000000000010';
select pg_temp.actor('52000000-0000-4000-8000-000000000010');
select throws_ok($$select public.create_lecturer_faculty('Password pending', 'PASSWORD')$$, '42501', null, 'Password-reset lecturer cannot bypass server action via direct RPC');
select throws_ok($$select public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), 'PASSWORD')$$, '42501', null, 'Password-reset lecturer cannot create class via direct RPC');
select pg_temp.service();
update auth.users set raw_app_meta_data = '{}' where id = '52000000-0000-4000-8000-000000000010';

select pg_temp.service();
update public.profiles set is_active = false where id = '52000000-0000-4000-8000-000000000010';
select pg_temp.actor('52000000-0000-4000-8000-000000000010');
select throws_ok($$select public.create_lecturer_faculty('Inactive', 'INACTIVE')$$, '42501', null, 'Inactive profile denied parent creation');
select throws_ok($$select public.create_lecturer_class(pg_temp.ref('course'), pg_temp.ref('period'), 'INACTIVE')$$, '42501', null, 'Inactive profile denied class creation');
select pg_temp.service();
update public.profiles set is_active = true where id = '52000000-0000-4000-8000-000000000010';
update public.role_assignments set revoked_at = now(), revoked_by = profile_id where profile_id = '52000000-0000-4000-8000-000000000010';
select pg_temp.actor('52000000-0000-4000-8000-000000000010');
select throws_ok($$select public.create_lecturer_faculty('Revoked', 'REVOKED')$$, '42501', null, 'Revoked lecturer role denied');
select pg_temp.service();
update public.role_assignments set organization_id = '52000000-0000-4000-8000-000000000101' where profile_id = '52000000-0000-4000-8000-000000000011';
select pg_temp.actor('52000000-0000-4000-8000-000000000011');
select throws_ok($$select public.create_lecturer_faculty('Wrong role tenant', 'WRONG')$$, '42501', null, 'Lecturer role from a different institution does not authorize creation');
select pg_temp.service();
select ok(not has_function_privilege('anon', 'public.create_lecturer_faculty(text,text)', 'execute'), 'Anonymous cannot invoke RPC');
select ok(not has_function_privilege('public', 'public.create_lecturer_class(uuid,uuid,text,smallint)', 'execute'), 'PUBLIC has no class RPC execute');
select pg_temp.actor('52000000-0000-4000-8000-000000000013');
select lives_ok($$insert into public.faculties (organization_id, name, code) values (public.current_organization_id(), 'Admin Faculty', 'ADMIN')$$, 'Existing admin insert workflow preserved');

select * from finish();
rollback;