-- Instrumen 1 dikerjakan mahasiswa di aplikasi. Setiap lembar mendapat kode
-- acak; penilai menyekor berdasarkan kode tanpa melihat identitas (penyekoran
-- buta, Bagian I naskah). Hanya admin yang dapat menghubungkan kode ke mahasiswa.

create table if not exists public.ct_respondents (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sheet_code text not null check (sheet_code ~ '^[A-Za-z0-9._-]{1,40}$'),
  student_id uuid not null references public.profiles (id) on delete restrict,
  class_id uuid references public.classes (id) on delete set null,
  test_set text not null check (test_set in ('A', 'B')),
  created_by uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  unique (organization_id, sheet_code)
);

alter table public.ct_respondents
  add column if not exists answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  add column if not exists study_group text check (study_group in ('eksperimen', 'kontrol', 'uji coba')),
  add column if not exists submitted_at timestamptz,
  add column if not exists updated_at timestamptz not null default now();

create unique index if not exists ct_respondents_student_set_key
  on public.ct_respondents (organization_id, student_id, test_set);
create index if not exists ct_respondents_student_idx on public.ct_respondents (student_id);

-- Perangkat yang sedang dibuka admin untuk dikerjakan mahasiswa.
create table if not exists public.ct_test_status (
  organization_id uuid primary key references public.organizations (id) on delete cascade,
  open_set text check (open_set in ('A', 'B')),
  updated_by uuid references public.profiles (id) on delete set null,
  updated_at timestamptz not null default now()
);

alter table public.ct_respondents enable row level security;
alter table public.ct_test_status enable row level security;

drop policy if exists ct_respondents_admin on public.ct_respondents;
create policy ct_respondents_admin on public.ct_respondents
  for all to authenticated
  using (public.is_admin_of_organization(organization_id))
  with check (public.is_admin_of_organization(organization_id));

drop policy if exists ct_respondents_own_select on public.ct_respondents;
create policy ct_respondents_own_select on public.ct_respondents
  for select to authenticated using (student_id = auth.uid());

drop policy if exists admin_read_all on public.ct_test_status;
drop policy if exists ct_test_status_read on public.ct_test_status;
create policy ct_test_status_read on public.ct_test_status
  for select to authenticated using (organization_id = public.current_organization_id());
drop policy if exists ct_test_status_admin on public.ct_test_status;
create policy ct_test_status_admin on public.ct_test_status
  for all to authenticated
  using (public.is_admin_of_organization(organization_id))
  with check (public.is_admin_of_organization(organization_id));

-- Mahasiswa memulai lembar: kode acak dibuat server, sekali per perangkat.
create or replace function public.ct_start(p_class_id uuid)
returns public.ct_respondents
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v_org uuid := public.current_organization_id();
  v_set text;
  v_group text;
  v_row public.ct_respondents;
begin
  if not public.is_enrolled_in_class(p_class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select open_set into v_set from public.ct_test_status where organization_id = v_org;
  if v_set is null then
    raise exception 'not_open';
  end if;
  select * into v_row from public.ct_respondents
  where organization_id = v_org and student_id = auth.uid() and test_set = v_set;
  if found then
    return v_row;
  end if;
  select case research_group::text when 'experiment' then 'eksperimen' when 'control' then 'kontrol' else null end
    into v_group from public.classes where id = p_class_id;
  insert into public.ct_respondents (organization_id, sheet_code, student_id, class_id, test_set, study_group, created_by)
  values (
    v_org,
    v_set || '-' || upper(substr(encode(extensions.gen_random_bytes(4), 'hex'), 1, 6)),
    auth.uid(), p_class_id, v_set, v_group, auth.uid()
  )
  returning * into v_row;
  return v_row;
end;
$$;

create or replace function public.ct_save(p_id uuid, p_answers jsonb, p_submit boolean)
returns public.ct_respondents
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v_row public.ct_respondents;
begin
  if jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 60000 then
    raise exception 'invalid';
  end if;
  update public.ct_respondents
  set answers = p_answers,
      submitted_at = case when p_submit then now() else null end,
      updated_at = now()
  where id = p_id and student_id = auth.uid() and submitted_at is null
  returning * into v_row;
  if not found then
    raise exception 'closed';
  end if;
  return v_row;
end;
$$;

-- Penilai (dosen/admin) membaca jawaban berdasarkan kode saja, tanpa identitas.
create or replace function public.ct_sheet_answers(p_code text)
returns table (sheet_code text, test_set text, study_group text, answers jsonb, submitted_at timestamptz)
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select r.sheet_code, r.test_set, r.study_group, r.answers, r.submitted_at
  from public.ct_respondents r
  where r.organization_id = public.current_organization_id()
    and upper(r.sheet_code) = upper(p_code)
    and r.submitted_at is not null
    and (public.is_admin() or public.has_role('lecturer'::public.role_key));
$$;

create or replace function public.ct_sheet_codes()
returns table (sheet_code text, test_set text, submitted_at timestamptz)
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select r.sheet_code, r.test_set, r.submitted_at
  from public.ct_respondents r
  where r.organization_id = public.current_organization_id()
    and r.submitted_at is not null
    and (public.is_admin() or public.has_role('lecturer'::public.role_key))
  order by r.sheet_code;
$$;

revoke execute on function public.ct_start(uuid) from public, anon;
revoke execute on function public.ct_save(uuid, jsonb, boolean) from public, anon;
revoke execute on function public.ct_sheet_answers(text) from public, anon;
revoke execute on function public.ct_sheet_codes() from public, anon;
grant execute on function public.ct_start(uuid) to authenticated;
grant execute on function public.ct_save(uuid, jsonb, boolean) to authenticated;
grant execute on function public.ct_sheet_answers(text) to authenticated;
grant execute on function public.ct_sheet_codes() to authenticated;
