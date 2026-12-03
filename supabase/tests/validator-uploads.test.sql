-- 0053: private validator attachments, identity provenance and tenant isolation.
-- Run only against an authorized disposable test DB AFTER deploying migration.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.validator_user(p_id uuid) returns void language plpgsql as $$
begin
  execute 'reset role';
  perform set_config('request.jwt.claims', json_build_object('sub', p_id, 'role', 'authenticated')::text, true);
  execute 'set local role authenticated';
end;
$$;

insert into public.organizations (id, name, code) values
  ('53000000-0000-4000-8000-000000000001', 'Validator Tenant A', 'VU-A'),
  ('53000000-0000-4000-8000-000000000002', 'Validator Tenant B', 'VU-B');

insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, created_at, updated_at)
select id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
       'validator-' || n || '@test.invalid', '', now(), now(), now()
from (values
  (1, '53100000-0000-4000-8000-000000000001'::uuid),
  (2, '53100000-0000-4000-8000-000000000002'::uuid),
  (3, '53100000-0000-4000-8000-000000000003'::uuid),
  (4, '53100000-0000-4000-8000-000000000004'::uuid),
  (5, '53100000-0000-4000-8000-000000000005'::uuid),
  (6, '53100000-0000-4000-8000-000000000006'::uuid)
) as f(n, id);

insert into public.profiles (id, organization_id, full_name, identifier)
select id, org, name, identifier from (values
  ('53100000-0000-4000-8000-000000000001'::uuid, '53000000-0000-4000-8000-000000000001'::uuid, 'Dosen A Satu', 'VU-L1'),
  ('53100000-0000-4000-8000-000000000002'::uuid, '53000000-0000-4000-8000-000000000001'::uuid, 'Dosen A Dua', 'VU-L2'),
  ('53100000-0000-4000-8000-000000000003'::uuid, '53000000-0000-4000-8000-000000000001'::uuid, 'Admin A', 'VU-A1'),
  ('53100000-0000-4000-8000-000000000004'::uuid, '53000000-0000-4000-8000-000000000001'::uuid, 'Mahasiswa A', 'VU-S1'),
  ('53100000-0000-4000-8000-000000000005'::uuid, '53000000-0000-4000-8000-000000000002'::uuid, 'Admin B', 'VU-A2'),
  ('53100000-0000-4000-8000-000000000006'::uuid, '53000000-0000-4000-8000-000000000002'::uuid, 'Dosen B', 'VU-L3')
) as f(id, org, name, identifier);

insert into public.role_assignments (profile_id, organization_id, role_id, granted_by)
select p.id, p.organization_id, r.id, p.id from public.profiles p
join public.roles r on r.key::text = case p.identifier
  when 'VU-L1' then 'lecturer' when 'VU-L2' then 'lecturer' when 'VU-L3' then 'lecturer'
  when 'VU-S1' then 'student' else 'admin' end
where p.identifier like 'VU-%';

create function pg_temp.validator_reserve(p_id uuid, p_org uuid, p_owner uuid, p_path text default null, p_size integer default 100, p_mime text default 'application/pdf')
returns void language sql as $$
  insert into public.validator_uploads (
    id, organization_id, uploader_id, uploader_name, uploader_identifier, account_organization_name,
    document_title, instrument_name, expert_name, expert_institution, document_date, description, home_university,
    original_filename, mime_type, size_bytes, sha256, storage_path
  ) values (
    p_id, p_org, p_owner, 'Forged name', 'Forged identifier', 'Forged organization',
    'Dokumen hasil validator', 'Instrumen A', 'Ahli Eksternal', 'Institusi Ahli', '2026-12-02',
    'Unggahan, bukan hasil terverifikasi.', 'Universitas yang dinyatakan', 'hasil.pdf', p_mime, p_size,
    repeat('a', 64), coalesce(p_path, p_org::text || '/' || p_owner::text || '/' || p_id::text)
  );
$$;

select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001');
select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000002', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000002');
select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000003', '53000000-0000-4000-8000-000000000002', '53100000-0000-4000-8000-000000000006');
select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000004', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001');

insert into storage.objects (bucket_id, name)
select 'validator-uploads', storage_path from public.validator_uploads
where id in ('53200000-0000-4000-8000-000000000001', '53200000-0000-4000-8000-000000000002', '53200000-0000-4000-8000-000000000003');
update public.validator_uploads set upload_state = 'ready'
where id in ('53200000-0000-4000-8000-000000000001', '53200000-0000-4000-8000-000000000002', '53200000-0000-4000-8000-000000000003');

select is((select public from storage.buckets where id = 'validator-uploads'), false, 'Bucket is private');
select is((select file_size_limit from storage.buckets where id = 'validator-uploads'), 3145728::bigint, 'Bucket max is 3 MiB');
select is((select cardinality(allowed_mime_types) from storage.buckets where id = 'validator-uploads'), 5, 'Only five allowed MIME types');
select ok(not (select allowed_mime_types && array['text/html', 'application/x-msdownload', 'image/svg+xml'] from storage.buckets where id = 'validator-uploads'), 'No executable/browser-active MIME types');
select is((select uploader_name from public.validator_uploads where id = '53200000-0000-4000-8000-000000000001'), 'Dosen A Satu', 'Snapshot comes from actual profile, not submitted expert name');
select is((select uploader_identifier from public.validator_uploads where id = '53200000-0000-4000-8000-000000000001'), 'VU-L1', 'Identifier cannot be forged');
select is((select account_organization_name from public.validator_uploads where id = '53200000-0000-4000-8000-000000000001'), 'Validator Tenant A', 'Account organization is not self-reported home university');

select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001', '../other/file')$$, '23514', null, 'Traversal metadata path denied');
select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001', '53000000-0000-4000-8000-000000000001/53100000-0000-4000-8000-000000000002/53200000-0000-4000-8000-000000000010')$$, '23514', null, 'Another owner path denied');
select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000002', '53100000-0000-4000-8000-000000000001')$$, '42501', null, 'Cross-tenant uploader denied even for service writes');
select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000004')$$, '42501', null, 'Student cannot be an uploader');
select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001', null, 3145729)$$, '23514', null, 'Oversized metadata denied');
select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001', null, 100, 'text/html')$$, '23514', null, 'HTML metadata denied');
select throws_ok($$update public.validator_uploads set upload_state = 'ready' where id = '53200000-0000-4000-8000-000000000004'$$, '23514', null, 'Cannot finalize without stored bytes');
select throws_ok($$update public.validator_uploads set expert_name = 'Replacement' where id = '53200000-0000-4000-8000-000000000001'$$, '23514', null, 'Completed metadata immutable even for privileged writes');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('validator-uploads', '../other/file')$$, '23514', null, 'Unreserved arbitrary Storage path denied');
select throws_ok($$update storage.objects set name = 'other/path' where bucket_id = 'validator-uploads'$$, '23514', null, 'Stored object cannot be reassigned');

-- Deliberately simulate a future permissive policy; our restrictive policy must
-- still deny all direct Storage access, including same-tenant admin and owner.
create policy validator_test_broad on storage.objects for all to authenticated using (true) with check (true);

select pg_temp.validator_user('53100000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.validator_uploads), 1, 'Lecturer sees own ready document only (not another lecturer or pending)');
select is((select count(*)::int from storage.objects where bucket_id = 'validator-uploads'), 0, 'Owner cannot bypass guarded download through Storage');
select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001')$$, '42501', null, 'Lecturer cannot bypass upload validation with direct metadata insert');
select throws_ok($$update public.validator_uploads set upload_state = 'failed'$$, '42501', null, 'Lecturer cannot mutate metadata');
select throws_ok($$delete from public.validator_uploads$$, '42501', null, 'Lecturer cannot erase records');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('validator-uploads', '53000000-0000-4000-8000-000000000001/53100000-0000-4000-8000-000000000001/53200000-0000-4000-8000-000000000004')$$, '42501', null, 'Even own pending path cannot be uploaded directly');
-- Current Supabase Storage rejects direct SQL DELETE before row filtering.
select throws_ok($$delete from storage.objects where bucket_id = 'validator-uploads'$$, '42501', null, 'Direct object deletion denied; Storage API required');
with changed as (update storage.objects set name = 'changed' where bucket_id = 'validator-uploads' returning id)
select is((select count(*)::int from changed), 0, 'Direct overwrite denied');

select pg_temp.validator_user('53100000-0000-4000-8000-000000000003');
select is((select count(*)::int from public.validator_uploads), 2, 'Admin A sees both tenant A lecturers, not B or pending');
select is((select count(*)::int from public.validator_uploads where organization_id = '53000000-0000-4000-8000-000000000002'), 0, 'Admin cross-tenant read denied');
select is((select count(*)::int from storage.objects where bucket_id = 'validator-uploads'), 0, 'Admin cannot get direct objects or signed links');
select pg_temp.validator_user('53100000-0000-4000-8000-000000000005');
select is((select count(*)::int from public.validator_uploads), 1, 'Admin B sees only tenant B');
select is((select count(*)::int from storage.objects where bucket_id = 'validator-uploads'), 0, 'Cross-tenant admin direct Storage denied');
select pg_temp.validator_user('53100000-0000-4000-8000-000000000004');
select is((select count(*)::int from public.validator_uploads), 0, 'Student sees no metadata');
select is((select count(*)::int from storage.objects where bucket_id = 'validator-uploads'), 0, 'Student sees no objects');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('validator-uploads', '53000000-0000-4000-8000-000000000001/53100000-0000-4000-8000-000000000001/53200000-0000-4000-8000-000000000004')$$, '42501', null, 'Student cannot upload into lecturer reservation');

-- is_active is an administrator-only identity field. RESET ROLE alone would
-- leave the student's JWT claims and correctly fail this setup operation.
select pg_temp.validator_user('53100000-0000-4000-8000-000000000003');
reset role;
update public.profiles set is_active = false where id = '53100000-0000-4000-8000-000000000001';
select pg_temp.validator_user('53100000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.validator_uploads), 0, 'Inactive owner denied');
select pg_temp.validator_user('53100000-0000-4000-8000-000000000003');
reset role;
update public.profiles set is_active = true where id = '53100000-0000-4000-8000-000000000001';
update auth.users set raw_app_meta_data = '{"must_change_password":true}' where id = '53100000-0000-4000-8000-000000000001';
select pg_temp.validator_user('53100000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.validator_uploads), 0, 'Password-reset owner denied even when JWT omits the flag');
reset role;
select throws_ok($$select pg_temp.validator_reserve('53200000-0000-4000-8000-000000000010', '53000000-0000-4000-8000-000000000001', '53100000-0000-4000-8000-000000000001')$$, '42501', null, 'Password-reset account cannot reserve');
update auth.users set raw_app_meta_data = '{}' where id = '53100000-0000-4000-8000-000000000001';
-- RESET ROLE does not clear JWT claims. Identity changes must be performed
-- with the tenant admin actor even in privileged test setup.
select pg_temp.validator_user('53100000-0000-4000-8000-000000000003');
reset role;
update public.profiles set full_name = 'Renamed Lecturer' where id = '53100000-0000-4000-8000-000000000001';
select is((select uploader_name from public.validator_uploads where id = '53200000-0000-4000-8000-000000000001'), 'Dosen A Satu', 'Account snapshot remains historically stable');
update public.role_assignments set revoked_at = now(), revoked_by = profile_id where profile_id = '53100000-0000-4000-8000-000000000001';
select pg_temp.validator_user('53100000-0000-4000-8000-000000000001');
select is((select count(*)::int from public.validator_uploads), 0, 'Revoked lecturer role denied');

reset role;
set local role anon;
select throws_ok($$select * from public.validator_uploads$$, '42501', null, 'Anonymous metadata access denied');
select is((select count(*)::int from storage.objects where bucket_id = 'validator-uploads'), 0, 'Anonymous object access denied');
reset role;
select * from finish();
rollback;