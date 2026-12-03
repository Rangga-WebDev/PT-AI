-- Student questionnaires, not expert validation sheets A-E. No response seeds.
create table public.student_research_forms (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  title text not null,
  instructions text not null,
  questions jsonb not null,
  version integer not null default 1 check (version > 0),
  status text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  created_by uuid not null references public.profiles(id) on delete restrict,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, organization_id)
);

create table public.student_research_responses (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations(id) on delete restrict,
  form_id uuid not null,
  student_id uuid not null references public.profiles(id) on delete restrict,
  status text not null default 'draft' check (status in ('draft', 'submitted')),
  revision integer not null default 1 check (revision > 0),
  answers jsonb not null default '{}',
  affiliation jsonb not null,
  form_snapshot jsonb not null,
  identity_snapshot jsonb,
  consent_version text,
  consent_statement text,
  attested_at timestamptz,
  submitted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  foreign key (form_id, organization_id) references public.student_research_forms(id, organization_id) on delete restrict,
  unique (form_id, student_id),
  check (jsonb_typeof(answers) = 'object'),
  check (jsonb_typeof(affiliation) = 'object'),
  check ((status = 'draft' and submitted_at is null and attested_at is null and identity_snapshot is null
          and consent_version is null and consent_statement is null)
    or (status = 'submitted' and submitted_at is not null and attested_at is not null
      and identity_snapshot is not null and consent_version is not null
      and consent_version = 'identified-export-v1' and consent_statement is not null))
);
create index student_research_responses_export_idx
  on public.student_research_responses(organization_id, submitted_at, id) where status = 'submitted';
create index student_research_responses_own_idx on public.student_research_responses(student_id, id);
create index student_research_forms_org_idx on public.student_research_forms(organization_id, id);

-- Do not use global has_role(): a role assignment must belong to this tenant.
-- Check the database password-reset flag as well as the server-side guard.
create function public.student_research_has_role(p_org uuid, p_role public.role_key)
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.profiles p
    join auth.users u on u.id = p.id
    join public.organizations o on o.id = p.organization_id
    join public.role_assignments a on a.profile_id = p.id and a.organization_id = p.organization_id
    join public.roles r on r.id = a.role_id
    where p.id = auth.uid() and p.organization_id = p_org and p.is_active and o.is_active
      and r.key = p_role and a.revoked_at is null
      and coalesce(u.raw_app_meta_data ->> 'must_change_password', 'false') <> 'true'
  );
$$;

create function public.student_research_validate_questions(p_questions jsonb)
returns void language plpgsql set search_path = '' as $$
declare q jsonb; seen text[] := '{}';
begin
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Pertanyaan harus berupa daftar.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_questions) not between 1 and 100 then
    raise exception 'Gunakan 1–100 pertanyaan.' using errcode = '22023';
  end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) <> 'object' or jsonb_typeof(q->'id') is distinct from 'string'
       or (q->>'id') !~ '^q[1-9][0-9]{0,2}$' or (q->>'id') = any(seen)
       or jsonb_typeof(q->'text') is distinct from 'string'
       or length(btrim(q->>'text')) not between 1 and 2000
       or (q->>'text') !~ '[^[:space:]]'
       or coalesce(q->>'type', '') not in ('rating', 'text')
       or jsonb_typeof(q->'required') is distinct from 'boolean' then
      raise exception 'Definisi pertanyaan tidak valid.' using errcode = '22023';
    end if;
    seen := array_append(seen, q->>'id');
  end loop;
end;
$$;

create function public.student_research_form_integrity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Formulir penelitian tidak dapat dihapus.' using errcode = '23514';
  end if;
  perform public.student_research_validate_questions(new.questions);
  if length(btrim(new.title)) not between 3 and 200 or length(btrim(new.instructions)) not between 1 and 10000
     or new.title !~ '[^[:space:]]' or new.instructions !~ '[^[:space:]]' then
    raise exception 'Judul atau petunjuk tidak valid.' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'Buat draft sebelum publikasi.' using errcode = '23514'; end if;
    new.version := 1;
    new.published_at := null;
  else
    if (new.id, new.organization_id, new.created_by, new.created_at) is distinct from
       (old.id, old.organization_id, old.created_by, old.created_at) then
      raise exception 'Identitas formulir terkunci.' using errcode = '23514';
    end if;
    if old.status = 'draft' and new.status = 'closed' then
      raise exception 'Publikasikan draft sebelum menutup penerimaan.' using errcode = '23514';
    end if;
    if old.status <> 'draft' and ((new.title, new.instructions, new.questions) is distinct from
       (old.title, old.instructions, old.questions) or new.status = 'draft') then
      raise exception 'Definisi terpublikasi terkunci; buat formulir baru untuk revisi.' using errcode = '23514';
    end if;
    new.version := old.version + case when (new.title, new.instructions, new.questions) is distinct from
      (old.title, old.instructions, old.questions) then 1 else 0 end;
    new.published_at := coalesce(old.published_at, case when new.status = 'published' then clock_timestamp() end);
  end if;
  new.updated_at := clock_timestamp();
  return new;
end;
$$;
create trigger student_research_form_integrity before insert or update or delete
  on public.student_research_forms for each row execute function public.student_research_form_integrity();

create function public.student_research_response_integrity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Jawaban penelitian tidak dapat dihapus.' using errcode = '23514';
  end if;
  if tg_op = 'UPDATE' then
    if old.status = 'submitted' then
      raise exception 'Jawaban final tidak dapat diubah.' using errcode = '23514';
    end if;
    if (new.id, new.organization_id, new.form_id, new.student_id, new.created_at, new.form_snapshot) is distinct from
       (old.id, old.organization_id, old.form_id, old.student_id, old.created_at, old.form_snapshot) then
      raise exception 'Kepemilikan dan versi jawaban terkunci.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger student_research_response_integrity before update or delete
  on public.student_research_responses for each row execute function public.student_research_response_integrity();

alter table public.student_research_forms enable row level security;
alter table public.student_research_responses enable row level security;
create policy student_research_forms_read on public.student_research_forms for select to authenticated using (
  public.student_research_has_role(organization_id, 'admin') or
  (status <> 'draft' and public.student_research_has_role(organization_id, 'student'))
);
create policy student_research_responses_read on public.student_research_responses for select to authenticated using (
  (student_id = auth.uid() and public.student_research_has_role(organization_id, 'student')) or
  (status = 'submitted' and consent_version = 'identified-export-v1' and public.student_research_has_role(organization_id, 'admin'))
);
-- Only guarded RPCs may write. Admins cannot edit respondents' answers either.
revoke all on public.student_research_forms, public.student_research_responses from public, anon, authenticated;
grant select on public.student_research_forms, public.student_research_responses to authenticated;
grant all on public.student_research_forms, public.student_research_responses to service_role;

create function public.student_research_manage_form(
  p_id uuid, p_expected_version integer, p_title text, p_instructions text, p_questions jsonb, p_status text
) returns public.student_research_forms language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_form public.student_research_forms;
begin
  select organization_id into v_org from public.profiles where id = auth.uid();
  if not public.student_research_has_role(v_org, 'admin') then
    raise exception 'Akses administrator diperlukan.' using errcode = '42501';
  end if;
  if p_id is null then
    if p_status is distinct from 'draft' then raise exception 'Buat draft terlebih dahulu.' using errcode = '22023'; end if;
    insert into public.student_research_forms(organization_id, title, instructions, questions, created_by)
      values (v_org, p_title, p_instructions, p_questions, auth.uid()) returning * into v_form;
  else
    select * into v_form from public.student_research_forms where id = p_id and organization_id = v_org for update;
    if not found then raise exception 'Formulir tidak ditemukan.' using errcode = '42501'; end if;
    if p_expected_version is distinct from v_form.version then
      raise exception 'Versi telah berubah. Muat ulang sebelum menyimpan.' using errcode = '40001';
    end if;
    update public.student_research_forms set title = p_title, instructions = p_instructions, questions = p_questions, status = p_status
      where id = v_form.id returning * into v_form;
  end if;
  return v_form;
end;
$$;

create function public.student_research_save_response(
  p_form_id uuid, p_expected_revision integer, p_answers jsonb, p_affiliation jsonb,
  p_submit boolean, p_attested boolean
) returns public.student_research_responses language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid; v_form public.student_research_forms; v_row public.student_research_responses;
  q jsonb; a jsonb; k text; v_affiliation jsonb; v_identity jsonb; v_now timestamptz;
  v_statement constant text := 'Saya menyatakan jawaban ini milik saya dan menyetujui admin institusi akun melihat serta mengunduh nama, identitas akun, afiliasi yang saya laporkan, dan seluruh jawaban untuk penelitian. Jawaban final tidak dapat diubah.';
begin
  select organization_id into v_org from public.profiles where id = auth.uid();
  if not public.student_research_has_role(v_org, 'student') then
    raise exception 'Akses mahasiswa diperlukan.' using errcode = '42501';
  end if;
  -- Serialize first-save, final-submit, and close/publish races on the same form.
  select * into v_form from public.student_research_forms where id = p_form_id and organization_id = v_org for update;
  if not found then raise exception 'Formulir tidak ditemukan.' using errcode = '42501'; end if;
  select * into v_row from public.student_research_responses where form_id = p_form_id and student_id = auth.uid() for update;
  -- A retry (including a concurrent one) returns the original final result, never overwrites it.
  if v_row.status = 'submitted' then return v_row; end if;
  if v_form.status <> 'published' then raise exception 'Formulir belum dibuka atau telah ditutup.' using errcode = '22023'; end if;
  if p_expected_revision is distinct from coalesce(v_row.revision, 0) then
    raise exception 'Draft telah berubah. Muat ulang sebelum menyimpan.' using errcode = '40001';
  end if;
  if p_submit is null or p_attested is null or (p_submit and not p_attested) then
    raise exception 'Persetujuan ekspor beridentitas wajib diberikan saat kirim final.' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 600000 then
    raise exception 'Jawaban tidak valid.' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p_answers) loop
    if not exists (select 1 from jsonb_array_elements(v_form.questions) e where e->>'id' = k) then
      raise exception 'Jawaban memuat pertanyaan yang tidak dikenal.' using errcode = '22023';
    end if;
  end loop;
  for q in select value from jsonb_array_elements(v_form.questions) loop
    a := p_answers -> (q->>'id');
    if a is null then
      if p_submit and (q->>'required')::boolean then
        raise exception 'Semua pertanyaan wajib harus dijawab.' using errcode = '22023';
      end if;
    elsif q->>'type' = 'rating' then
      if jsonb_typeof(a) <> 'number' or a::text not in ('1','2','3','4') then
        raise exception 'Penilaian harus bilangan bulat 1–4.' using errcode = '22023';
      end if;
    elsif jsonb_typeof(a) <> 'string' or length(a #>> '{}') > 5000 or
      (p_submit and (q->>'required')::boolean and (a #>> '{}') !~ '[^[:space:]]') then
      raise exception 'Jawaban teks wajib tidak boleh kosong dan maksimal 5000 karakter.' using errcode = '22023';
    end if;
  end loop;
  if p_affiliation is null or jsonb_typeof(p_affiliation) <> 'object' then
    raise exception 'Afiliasi tidak valid.' using errcode = '22023';
  end if;
  foreach k in array array['university', 'faculty', 'program'] loop
    if jsonb_typeof(p_affiliation->k) is distinct from 'string' or length(p_affiliation->>k) > 300
      or (p_submit and (p_affiliation->>k) !~ '[^[:space:]]') then
      raise exception 'Universitas, fakultas, dan program studi wajib diisi saat kirim final (maksimal 300 karakter).' using errcode = '22023';
    end if;
  end loop;
  v_affiliation := jsonb_build_object('university', btrim(p_affiliation->>'university'), 'faculty', btrim(p_affiliation->>'faculty'),
    'program', btrim(p_affiliation->>'program'), 'provenance', 'respondent_reported');
  v_now := clock_timestamp();
  if p_submit then
    select jsonb_build_object('profile_id', p.id, 'full_name', p.full_name, 'identifier', p.identifier,
      'account_institution_id', o.id, 'account_institution_name', o.name, 'provenance', 'authenticated_profile')
    into v_identity from public.profiles p join public.organizations o on o.id = p.organization_id where p.id = auth.uid();
  end if;
  if v_row.id is null then
    insert into public.student_research_responses(organization_id, form_id, student_id, answers, affiliation, form_snapshot,
      status, identity_snapshot, consent_version, consent_statement, attested_at, submitted_at)
    values (v_org, p_form_id, auth.uid(), p_answers, v_affiliation,
      jsonb_build_object('form_id', v_form.id, 'version', v_form.version, 'title', v_form.title, 'instructions', v_form.instructions, 'questions', v_form.questions),
      case when p_submit then 'submitted' else 'draft' end, v_identity,
      case when p_submit then 'identified-export-v1' end, case when p_submit then v_statement end,
      case when p_submit then v_now end, case when p_submit then v_now end) returning * into v_row;
  else
    update public.student_research_responses set answers = p_answers, affiliation = v_affiliation, revision = revision + 1,
      status = case when p_submit then 'submitted' else 'draft' end, identity_snapshot = v_identity,
      consent_version = case when p_submit then 'identified-export-v1' end, consent_statement = case when p_submit then v_statement end,
      attested_at = case when p_submit then v_now end, submitted_at = case when p_submit then v_now end, updated_at = v_now
      where id = v_row.id returning * into v_row;
  end if;
  return v_row;
end;
$$;

-- One MVCC statement captures an exact immutable export membership. Scalar JSON
-- is not subject to PostgREST's 1000-row cap. Payload rows are then read in batches.
-- This avoids offset drift AND late-committing inserts slipping between pages.
create function public.student_research_export_manifest()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v_org uuid; v_result jsonb;
begin
  select organization_id into v_org from public.profiles where id = auth.uid();
  if not public.student_research_has_role(v_org, 'admin') then
    raise exception 'Akses administrator diperlukan.' using errcode = '42501';
  end if;
  select jsonb_build_object('captured_at', statement_timestamp(), 'ids', coalesce(jsonb_agg(id order by submitted_at, id), '[]'::jsonb))
  into v_result from public.student_research_responses
  where organization_id = v_org and status = 'submitted' and consent_version = 'identified-export-v1';
  return v_result;
end;
$$;

revoke all on function public.student_research_has_role(uuid, public.role_key) from public, anon;
revoke all on function public.student_research_validate_questions(jsonb) from public, anon, authenticated;
revoke all on function public.student_research_form_integrity() from public, anon, authenticated;
revoke all on function public.student_research_response_integrity() from public, anon, authenticated;
revoke all on function public.student_research_manage_form(uuid, integer, text, text, jsonb, text) from public, anon;
revoke all on function public.student_research_save_response(uuid, integer, jsonb, jsonb, boolean, boolean) from public, anon;
revoke all on function public.student_research_export_manifest() from public, anon;
grant execute on function public.student_research_has_role(uuid, public.role_key) to authenticated;
grant execute on function public.student_research_manage_form(uuid, integer, text, text, jsonb, text) to authenticated;
grant execute on function public.student_research_save_response(uuid, integer, jsonb, jsonb, boolean, boolean) to authenticated;
grant execute on function public.student_research_export_manifest() to authenticated;