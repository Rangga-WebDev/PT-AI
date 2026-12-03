-- 0053 — Completed validator documents, NOT synthesized scores or proof of validation.
-- Reserved for lecturer uploads; independent of student research submissions (0051).

create table public.validator_uploads (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  uploader_id uuid not null references public.profiles(id) on delete restrict,
  uploader_name text not null,
  uploader_identifier text not null,
  account_organization_name text not null,
  home_university text check (home_university is null or length(btrim(home_university)) between 1 and 200),
  document_title text not null check (length(btrim(document_title)) between 3 and 200),
  instrument_name text not null check (length(btrim(instrument_name)) between 2 and 200),
  expert_name text not null check (length(btrim(expert_name)) between 2 and 200),
  expert_institution text not null check (length(btrim(expert_institution)) between 2 and 200),
  document_date date not null,
  description text not null check (length(btrim(description)) between 3 and 2000),
  original_filename text not null check (length(original_filename) between 1 and 180),
  mime_type text not null check (mime_type in (
    'application/pdf',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'image/jpeg', 'image/png'
  )),
  size_bytes integer not null check (size_bytes between 1 and 3145728),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  storage_path text not null unique,
  upload_state text not null default 'pending' check (upload_state in ('pending', 'ready', 'cleanup_required', 'failed')),
  created_at timestamptz not null default now(),
  constraint validator_uploads_path check (
    storage_path = organization_id::text || '/' || uploader_id::text || '/' || id::text
  )
);

comment on table public.validator_uploads is
  'Unggahan dokumen, isi belum diverifikasi. Identitas akun tersimpan sebagai snapshot; nama ahli dan asal universitas adalah pernyataan pengunggah. Tidak menghasilkan expert_validations atau skor.';

-- Read auth.users, not only JWT claims: an already-issued token must not bypass
-- a newly imposed password reset. Role assignment must belong to this tenant.
create function public.can_access_validator_upload(p_org uuid, p_uploader uuid)
returns boolean language sql stable security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = auth.uid() and p.is_active and p.organization_id = p_org
      and coalesce(u.raw_app_meta_data ->> 'must_change_password', 'false') <> 'true'
      and not exists (
        select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
        where ra.profile_id = p.id and ra.revoked_at is null and r.key = 'student'
      )
      and exists (
        select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
        where ra.profile_id = p.id and ra.organization_id = p_org and ra.revoked_at is null
          and (r.key = 'admin' or (r.key = 'lecturer' and p.id = p_uploader))
      )
  );
$$;
revoke all on function public.can_access_validator_upload(uuid, uuid) from public, anon;
grant execute on function public.can_access_validator_upload(uuid, uuid) to authenticated, service_role;

-- Only the explicitly authorized server can reserve/finalize records. Identity
-- snapshots are derived from real profiles, never trusted from submitted fields.
create function public.guard_validator_upload()
returns trigger language plpgsql security definer
set search_path = public, pg_catalog
as $$
begin
  if tg_op = 'UPDATE' then
    if (to_jsonb(new) - 'upload_state') is distinct from (to_jsonb(old) - 'upload_state')
       or old.upload_state <> 'pending'
       or new.upload_state not in ('ready', 'cleanup_required', 'failed') then
      raise exception 'Validator upload metadata is immutable.' using errcode = '23514';
    end if;
    if new.upload_state = 'ready' and not exists (
      select 1 from storage.objects where bucket_id = 'validator-uploads' and name = new.storage_path
    ) then
      raise exception 'Store validator bytes before finalizing.' using errcode = '23514';
    end if;
    return new;
  end if;

  if new.upload_state <> 'pending' then
    raise exception 'Reserve validator upload before storing bytes.' using errcode = '23514';
  end if;
  select p.full_name, p.identifier, o.name
    into new.uploader_name, new.uploader_identifier, new.account_organization_name
  from public.profiles p
  join public.organizations o on o.id = p.organization_id
  join auth.users u on u.id = p.id
  where p.id = new.uploader_id and p.is_active and p.organization_id = new.organization_id
    and coalesce(u.raw_app_meta_data ->> 'must_change_password', 'false') <> 'true'
    and exists (
      select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
      where ra.profile_id = p.id and ra.organization_id = p.organization_id
        and ra.revoked_at is null and r.key = 'lecturer'
    )
    and not exists (
      select 1 from public.role_assignments ra join public.roles r on r.id = ra.role_id
      where ra.profile_id = p.id and ra.revoked_at is null and r.key = 'student'
    );
  if not found then
    raise exception 'Active lecturer in the owning organization required.' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_validator_upload() from public, anon, authenticated;
create trigger validator_uploads_guard before insert or update on public.validator_uploads
  for each row execute function public.guard_validator_upload();

alter table public.validator_uploads enable row level security;
revoke all on public.validator_uploads from anon, authenticated;
grant select on public.validator_uploads to authenticated;
grant all on public.validator_uploads to service_role;
create policy validator_uploads_read on public.validator_uploads for select to authenticated
  using (upload_state = 'ready' and public.can_access_validator_upload(organization_id, uploader_id));

create index validator_uploads_org_created on public.validator_uploads (organization_id, created_at desc, id desc)
  where upload_state = 'ready';
create index validator_uploads_owner_created on public.validator_uploads (uploader_id, created_at desc, id desc)
  where upload_state = 'ready';

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('validator-uploads', 'validator-uploads', false, 3145728, array[
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'image/jpeg', 'image/png'
]);

-- No direct reads, signed links, writes, overwrites or deletes for browser
-- clients, including admin. A restrictive policy also survives future broad
-- permissive storage policies. All bytes go through the audited server handler.
create policy validator_uploads_no_direct_storage on storage.objects
  as restrictive for all to anon, authenticated
  using (bucket_id <> 'validator-uploads')
  with check (bucket_id <> 'validator-uploads');

-- Even service-role storage must reference a pending reservation with the exact
-- tenant/user/UUID key. Existing objects are never overwritten or reassigned.
create function public.guard_validator_storage()
returns trigger language plpgsql security definer
set search_path = public, pg_catalog
as $$
begin
  if tg_op = 'UPDATE' then
    if old.bucket_id = 'validator-uploads' or new.bucket_id = 'validator-uploads' then
      -- Storage may refresh access timestamps when serving a download.
      if (to_jsonb(new) - 'last_accessed_at' - 'updated_at') is distinct from
         (to_jsonb(old) - 'last_accessed_at' - 'updated_at') then
        raise exception 'Validator objects are immutable.' using errcode = '23514';
      end if;
    end if;
  elsif new.bucket_id = 'validator-uploads' and not exists (
    select 1 from public.validator_uploads v
    where v.storage_path = new.name and v.upload_state = 'pending'
  ) then
    raise exception 'Validator object needs its own pending reservation.' using errcode = '23514';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_validator_storage() from public, anon, authenticated;
create trigger validator_uploads_storage_guard before insert or update on storage.objects
  for each row execute function public.guard_validator_storage();