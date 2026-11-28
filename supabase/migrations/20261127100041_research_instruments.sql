-- 0041 — Instrumen penelitian daring: tes berpikir kritis, penyekoran
-- tersamar dua penilai, angket, validasi ahli, dan catatan wawancara.
--
-- Seluruh data instrumen disimpan di schema research yang tertutup bagi
-- peran klien. Aksesnya hanya melalui fungsi di bawah, yang memeriksa peran,
-- kelas, dan organisasi pemanggil.
--
-- Penyekoran tersamar: penilai hanya melihat kode lembar dan jawaban. Dosen
-- pengampu hanya melihat progres (nama dan status), tanpa kode lembar.
-- Pemetaan kode ke mahasiswa tidak pernah keluar dari basis data kecuali
-- melalui finalisasi admin, yang menulis skor ke assessment_scores dan
-- critical_thinking_scores dengan measurement_source pretest/posttest.
--
-- Galat untuk pengguna memakai SQLSTATE PT400; pesannya boleh ditampilkan.

alter table public.classes
  add column research_group text
    check (research_group in ('experiment', 'control'));

comment on column public.classes.research_group is
  'Kelompok penelitian kelas (eksperimen/kontrol); null bila kelas tidak ikut penelitian.';

-- === Tabel =================================================================

create table research.instrument_sessions (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete restrict,
  kind text not null check (kind in ('ct_test', 'questionnaire')),
  instrument_key text not null check (instrument_key ~ '^[a-z0-9_]{3,60}$'),
  form text check (form in ('A', 'B')),
  purpose text check (purpose in ('pretest', 'posttest')),
  duration_minutes smallint check (duration_minutes between 10 and 240),
  status text not null default 'scheduled' check (status in ('scheduled', 'open', 'closed')),
  assessment_id uuid references public.assessments (id) on delete restrict,
  opened_at timestamptz,
  closed_at timestamptz,
  sample_percent smallint check (sample_percent between 30 and 100),
  sample_drawn_at timestamptz,
  sample_drawn_by uuid references public.profiles (id) on delete restrict,
  finalized_at timestamptz,
  finalized_by uuid references public.profiles (id) on delete restrict,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint ck_instrument_sessions_shape check (
    (kind = 'ct_test' and form is not null and purpose is not null
      and duration_minutes is not null and assessment_id is not null)
    or (kind = 'questionnaire' and form is null and purpose is null
      and duration_minutes is null and assessment_id is null)
  )
);

create unique index uq_instrument_sessions_test
  on research.instrument_sessions (class_id, purpose) where kind = 'ct_test';
create unique index uq_instrument_sessions_questionnaire
  on research.instrument_sessions (class_id, instrument_key) where kind = 'questionnaire';

create table research.test_attempts (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references research.instrument_sessions (id) on delete restrict,
  student_id uuid not null references public.profiles (id) on delete restrict,
  sheet_code text not null unique check (sheet_code ~ '^[A-Z0-9]{6}$'),
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  saved_at timestamptz not null default now(),
  submitted_at timestamptz,
  submit_mode text check (submit_mode in ('student', 'timeout', 'closed')),
  double_scored boolean not null default false,
  constraint uq_test_attempts unique (session_id, student_id),
  constraint ck_test_attempts_submit check ((submitted_at is null) = (submit_mode is null))
);

create table research.raters (
  session_id uuid not null references research.instrument_sessions (id) on delete restrict,
  slot smallint not null check (slot in (1, 2)),
  rater_id uuid not null references public.profiles (id) on delete restrict,
  assigned_by uuid not null references public.profiles (id) on delete restrict,
  assigned_at timestamptz not null default now(),
  primary key (session_id, slot),
  -- Satu dosen tidak boleh menjadi penilai 1 sekaligus penilai 2.
  constraint uq_raters_person unique (session_id, rater_id)
);

create table research.test_scores (
  attempt_id uuid not null references research.test_attempts (id) on delete restrict,
  slot smallint not null check (slot in (1, 2)),
  rater_id uuid not null references public.profiles (id) on delete restrict,
  -- {"1": {"met": ["U1","U2"], "related": true}, ...}
  marking jsonb not null default '{}'::jsonb,
  -- {"1": 2, ...} setelah aturan butir bergantung diterapkan.
  item_scores jsonb not null default '{}'::jsonb,
  flagged smallint[] not null default '{}',
  total smallint check (total between 0 and 48),
  notes text check (length(notes) <= 4000),
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (attempt_id, slot)
);

create table research.score_resolutions (
  attempt_id uuid not null references research.test_attempts (id) on delete restrict,
  item_number smallint not null check (item_number between 1 and 12),
  score smallint not null check (score between 0 and 4),
  method text not null check (method in ('discussion', 'arbiter')),
  reason text not null check (length(btrim(reason)) between 5 and 2000),
  resolved_by uuid not null references public.profiles (id) on delete restrict,
  resolved_at timestamptz not null default now(),
  primary key (attempt_id, item_number)
);

create table research.questionnaire_responses (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references research.instrument_sessions (id) on delete restrict,
  respondent_id uuid not null references public.profiles (id) on delete restrict,
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  open_answer text check (length(open_answer) <= 4000),
  submitted_at timestamptz not null default now(),
  constraint uq_questionnaire_responses unique (session_id, respondent_id)
);

create table research.expert_validators (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete restrict,
  full_name text not null check (length(btrim(full_name)) between 3 and 200),
  expertise text not null check (expertise in ('model', 'material', 'technology', 'practitioner')),
  institution text check (length(institution) <= 200),
  sheets text[] not null check (
    cardinality(sheets) between 1 and 5
    and sheets <@ array['A', 'B', 'C', 'D', 'E']
  ),
  -- Hanya hash SHA-256 token yang disimpan; token asli tampil sekali.
  token_hash text not null unique check (token_hash ~ '^[0-9a-f]{64}$'),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create table research.expert_validation_responses (
  validator_id uuid not null references research.expert_validators (id) on delete restrict,
  sheet text not null check (sheet in ('A', 'B', 'C', 'D', 'E')),
  scores jsonb not null default '{}'::jsonb check (jsonb_typeof(scores) = 'object'),
  suggestion text check (length(suggestion) <= 8000),
  conclusion text check (conclusion in ('a', 'b', 'c', 'd')),
  submitted_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (validator_id, sheet)
);

create table research.interview_notes (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete restrict,
  guide_key text not null check (guide_key ~ '^[a-z0-9_]{3,60}$'),
  interviewer_id uuid not null references public.profiles (id) on delete restrict,
  interviewee text not null check (length(btrim(interviewee)) between 2 and 200),
  answers jsonb not null check (jsonb_typeof(answers) = 'object'),
  summary text check (length(summary) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_instrument_sessions_class on research.instrument_sessions (class_id);
create index idx_test_attempts_session on research.test_attempts (session_id);
create index idx_raters_rater on research.raters (rater_id);
create index idx_questionnaire_responses_session on research.questionnaire_responses (session_id);
create index idx_expert_validators_org on research.expert_validators (organization_id);
create index idx_interview_notes_class on research.interview_notes (class_id);

do $$
declare
  t text;
begin
  foreach t in array array[
    'instrument_sessions',
    'test_attempts',
    'raters',
    'test_scores',
    'score_resolutions',
    'questionnaire_responses',
    'expert_validators',
    'expert_validation_responses',
    'interview_notes'
  ] loop
    execute format('alter table research.%I enable row level security;', t);
    execute format('revoke all on table research.%I from public, anon, authenticated;', t);
  end loop;
end;
$$;

-- === Pembantu internal =====================================================

create or replace function research.can_manage_class(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select auth.uid() is not null
     and (public.is_lecturer_of_class(p_class_id)
          or public.is_admin_of_organization(public.organization_of_class(p_class_id)));
$$;

create or replace function research.is_class_admin(p_class_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public, pg_catalog
as $$
  select auth.uid() is not null
     and public.is_admin_of_organization(public.organization_of_class(p_class_id));
$$;

-- 32 karakter tanpa huruf/angka yang mudah tertukar (I, O, 0, 1).
create or replace function research.new_sheet_code()
returns text
language plpgsql
volatile
set search_path = pg_catalog
as $$
declare
  v_alphabet constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  v_bytes bytea := uuid_send(gen_random_uuid());
  v_code text := '';
begin
  for i in 0..5 loop
    v_code := v_code || substr(v_alphabet, 1 + (get_byte(v_bytes, i) % 32), 1);
  end loop;
  return v_code;
end;
$$;

create or replace function research.valid_test_answers(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  e record;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return false;
  end if;
  for e in select key, value from jsonb_each(p) loop
    if e.key !~ '^(1[0-2]|[1-9])$' or jsonb_typeof(e.value) <> 'string' then
      return false;
    end if;
    if length(e.value #>> '{}') > 6000 then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create or replace function research.valid_marking(p jsonb)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  e record;
  m jsonb;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return false;
  end if;
  for e in select key, value from jsonb_each(p) loop
    if e.key !~ '^(1[0-2]|[1-9])$' or jsonb_typeof(e.value) <> 'object' then
      return false;
    end if;
    if coalesce(jsonb_typeof(e.value -> 'met'), '') <> 'array'
       or coalesce(jsonb_typeof(e.value -> 'related'), '') <> 'boolean' then
      return false;
    end if;
    if jsonb_array_length(e.value -> 'met') > 4 then
      return false;
    end if;
    for m in select x from jsonb_array_elements(e.value -> 'met') as x loop
      if jsonb_typeof(m) <> 'string' or (m #>> '{}') not in ('U1', 'U2', 'U3', 'U4') then
        return false;
      end if;
    end loop;
  end loop;
  return true;
end;
$$;

-- Nilai skala 1–4 dengan kode butir sesuai pola.
create or replace function research.valid_likert(p jsonb, p_pattern text)
returns boolean
language plpgsql
immutable
set search_path = pg_catalog
as $$
declare
  e record;
begin
  if p is null or jsonb_typeof(p) <> 'object' then
    return false;
  end if;
  for e in select key, value from jsonb_each(p) loop
    if e.key !~ p_pattern or jsonb_typeof(e.value) <> 'number' then
      return false;
    end if;
    if (e.value #>> '{}')::numeric not in (1, 2, 3, 4) then
      return false;
    end if;
  end loop;
  return true;
end;
$$;

create or replace function research.item_dimension(p_item integer)
returns public.ct_dimension
language sql
immutable
set search_path = public, pg_catalog
as $$
  select case
    when p_item in (1, 7) then 'interpretation'
    when p_item in (2, 9) then 'analysis'
    when p_item in (3, 8) then 'evaluation'
    when p_item in (4, 11) then 'inference'
    when p_item in (5, 10) then 'explanation'
    when p_item in (6, 12) then 'self_regulation'
  end::public.ct_dimension;
$$;

create or replace function research.validation_item_count(p_sheet text)
returns integer
language sql
immutable
set search_path = pg_catalog
as $$
  select case p_sheet when 'A' then 18 when 'B' then 14 when 'C' then 14
                      when 'D' then 12 when 'E' then 12 end;
$$;

-- Lembar yang belum dikumpulkan ikut terkunci ketika sesi ditutup.
create or replace function research.seal_session(p_session_id uuid)
returns void
language sql
volatile
set search_path = research, pg_catalog
as $$
  update research.test_attempts
  set submitted_at = least(now(), deadline_at),
      submit_mode = case when now() > deadline_at then 'timeout' else 'closed' end
  where session_id = p_session_id
    and submitted_at is null;
$$;

create or replace function research.audit(
  p_action text,
  p_table text,
  p_subject uuid,
  p_after jsonb
)
returns void
language sql
volatile
security definer
set search_path = public, pg_catalog
as $$
  insert into public.audit_logs (actor_id, action, subject_table, subject_id, after)
  values (auth.uid(), p_action, p_table, p_subject, p_after);
$$;

revoke all on all functions in schema research from public, anon, authenticated;

-- === Dosen pengampu: kelompok, sesi, progres ================================

create or replace function public.research_set_class_group(p_class_id uuid, p_group text)
returns void
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
begin
  if not research.can_manage_class(p_class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_group is not null and p_group not in ('experiment', 'control') then
    raise exception 'Kelompok penelitian tidak dikenal.' using errcode = 'PT400';
  end if;
  if exists (
    select 1 from research.instrument_sessions
    where class_id = p_class_id and status <> 'scheduled'
  ) then
    raise exception 'Kelompok tidak dapat diubah setelah ada sesi instrumen yang dibuka.'
      using errcode = 'PT400';
  end if;

  update public.classes set research_group = p_group where id = p_class_id;
  perform research.audit('research_group_set', 'classes', p_class_id,
    jsonb_build_object('group', p_group));
end;
$$;

create or replace function public.research_session_create(
  p_class_id uuid,
  p_kind text,
  p_purpose text default null,
  p_instrument_key text default null
)
returns uuid
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_assessment uuid;
  v_id uuid;
begin
  if not research.can_manage_class(p_class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_kind = 'ct_test' then
    if p_purpose is null or p_purpose not in ('pretest', 'posttest') then
      raise exception 'Tujuan tes harus pratest atau pascates.' using errcode = 'PT400';
    end if;
    if exists (
      select 1 from research.instrument_sessions
      where class_id = p_class_id and kind = 'ct_test' and purpose = p_purpose
    ) then
      raise exception 'Sesi tes ini sudah dibuat untuk kelas ini.' using errcode = 'PT400';
    end if;

    insert into public.assessments (class_id, title, assessment_type, max_score, created_by)
    values (
      p_class_id,
      case p_purpose
        when 'pretest' then 'Pratest berpikir kritis — Perangkat A'
        else 'Pascates berpikir kritis — Perangkat B'
      end,
      p_purpose::public.assessment_type,
      100,
      auth.uid()
    )
    returning id into v_assessment;

    -- Pratest selalu Perangkat A dan pascates Perangkat B (Instrumen 1, Bagian B).
    insert into research.instrument_sessions (
      class_id, kind, instrument_key, form, purpose, duration_minutes,
      assessment_id, created_by
    )
    values (
      p_class_id, 'ct_test', 'ct_test_v2',
      case p_purpose when 'pretest' then 'A' else 'B' end,
      p_purpose, 90, v_assessment, auth.uid()
    )
    returning id into v_id;
  elsif p_kind = 'questionnaire' then
    if p_instrument_key is null
       or p_instrument_key not in ('readability_v1', 'student_response_v1') then
      raise exception 'Angket tidak dikenal.' using errcode = 'PT400';
    end if;
    if exists (
      select 1 from research.instrument_sessions
      where class_id = p_class_id and kind = 'questionnaire'
        and instrument_key = p_instrument_key
    ) then
      raise exception 'Angket ini sudah dibuat untuk kelas ini.' using errcode = 'PT400';
    end if;

    insert into research.instrument_sessions (class_id, kind, instrument_key, created_by)
    values (p_class_id, 'questionnaire', p_instrument_key, auth.uid())
    returning id into v_id;
  else
    raise exception 'Jenis instrumen tidak dikenal.' using errcode = 'PT400';
  end if;

  perform research.audit('research_session_created', 'instrument_sessions', v_id,
    jsonb_build_object('classId', p_class_id, 'kind', p_kind,
                       'purpose', p_purpose, 'instrumentKey', p_instrument_key));
  return v_id;
end;
$$;

create or replace function public.research_session_set_status(p_session_id uuid, p_status text)
returns void
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
begin
  select * into v_session
  from research.instrument_sessions
  where id = p_session_id
  for update;

  if v_session.id is null or not research.can_manage_class(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  if p_status = 'open' and v_session.status = 'scheduled' then
    if v_session.kind = 'ct_test' and (
      select research_group from public.classes where id = v_session.class_id
    ) is null then
      raise exception 'Tetapkan kelompok penelitian kelas (eksperimen atau kontrol) sebelum membuka tes.'
        using errcode = 'PT400';
    end if;
    update research.instrument_sessions
    set status = 'open', opened_at = now()
    where id = v_session.id;
  elsif p_status = 'closed' and v_session.status = 'open' then
    update research.instrument_sessions
    set status = 'closed', closed_at = now()
    where id = v_session.id;
    perform research.seal_session(v_session.id);
  else
    raise exception 'Perubahan status sesi ini tidak diizinkan.' using errcode = 'PT400';
  end if;

  perform research.audit('research_session_status', 'instrument_sessions', v_session.id,
    jsonb_build_object('from', v_session.status, 'to', p_status));
end;
$$;

-- Progres tanpa kode lembar: dosen tidak dapat memetakan lembar ke mahasiswa.
create or replace function public.research_class_overview(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
begin
  if not research.can_manage_class(p_class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'researchGroup', (select research_group from public.classes where id = p_class_id),
    'sessions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'kind', s.kind,
          'instrumentKey', s.instrument_key,
          'form', s.form,
          'purpose', s.purpose,
          'durationMinutes', s.duration_minutes,
          'status', s.status,
          'openedAt', s.opened_at,
          'closedAt', s.closed_at,
          'finalizedAt', s.finalized_at,
          'assessmentId', s.assessment_id,
          'students', (
            select coalesce(jsonb_agg(
              jsonb_build_object(
                'name', p.full_name,
                'status', case
                  when s.kind = 'ct_test' then case
                    when a.id is null then 'not_started'
                    when a.submitted_at is not null
                      or a.deadline_at + interval '2 minutes' < now() then 'submitted'
                    else 'in_progress'
                  end
                  when q.id is null then 'not_started'
                  else 'submitted'
                end
              )
              order by p.full_name
            ), '[]'::jsonb)
            from public.enrollments e
            join public.profiles p on p.id = e.student_id
            left join research.test_attempts a
              on a.session_id = s.id and a.student_id = e.student_id
            left join research.questionnaire_responses q
              on q.session_id = s.id and q.respondent_id = e.student_id
            where e.class_id = s.class_id and e.status = 'active'
          ),
          'responseCount', (
            select count(*) from research.questionnaire_responses q
            where q.session_id = s.id
          ),
          'itemAverages', case when s.kind = 'questionnaire' then (
            select coalesce(jsonb_object_agg(x.key, x.average), '{}'::jsonb)
            from (
              select e.key, round(avg(e.value::numeric), 2) as average
              from research.questionnaire_responses q
              cross join lateral jsonb_each_text(q.answers) e
              where q.session_id = s.id
              group by e.key
            ) x
          ) end
        )
        order by s.created_at
      )
      from research.instrument_sessions s
      where s.class_id = p_class_id
    ), '[]'::jsonb)
  );
end;
$$;

-- === Mahasiswa: tes dan angket ==============================================

create or replace function public.research_student_sessions(p_class_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
begin
  if auth.uid() is null or not public.is_enrolled_in_class(p_class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', s.id,
        'kind', s.kind,
        'instrumentKey', s.instrument_key,
        'form', s.form,
        'purpose', s.purpose,
        'durationMinutes', s.duration_minutes,
        'status', s.status,
        'attempt', case when a.id is null then null else jsonb_build_object(
          'deadlineAt', a.deadline_at,
          'submittedAt', coalesce(
            a.submitted_at,
            case when a.deadline_at + interval '2 minutes' < now() then a.deadline_at end
          )
        ) end,
        'responded', q.id is not null
      )
      order by s.created_at
    )
    from research.instrument_sessions s
    left join research.test_attempts a
      on a.session_id = s.id and a.student_id = auth.uid()
    left join research.questionnaire_responses q
      on q.session_id = s.id and q.respondent_id = auth.uid()
    where s.class_id = p_class_id and s.status <> 'scheduled'
  ), '[]'::jsonb);
end;
$$;

create or replace function public.research_test_start(p_session_id uuid)
returns jsonb
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
  v_attempt research.test_attempts%rowtype;
begin
  select * into v_session from research.instrument_sessions where id = p_session_id;

  if auth.uid() is null or v_session.id is null or v_session.kind <> 'ct_test'
     or not public.is_enrolled_in_class(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_attempt
  from research.test_attempts
  where session_id = v_session.id and student_id = auth.uid();

  if v_attempt.id is null then
    if v_session.status <> 'open' then
      raise exception 'Sesi tes belum dibuka atau sudah ditutup.' using errcode = 'PT400';
    end if;

    loop
      begin
        insert into research.test_attempts (session_id, student_id, sheet_code, deadline_at)
        values (
          v_session.id, auth.uid(), research.new_sheet_code(),
          now() + make_interval(mins => v_session.duration_minutes)
        )
        returning * into v_attempt;
        exit;
      exception when unique_violation then
        -- Kode kembar atau dua permintaan mulai yang bersamaan.
        select * into v_attempt
        from research.test_attempts
        where session_id = v_session.id and student_id = auth.uid();
        exit when v_attempt.id is not null;
      end;
    end loop;
  end if;

  return jsonb_build_object(
    'attemptId', v_attempt.id,
    'form', v_session.form,
    'purpose', v_session.purpose,
    'sessionStatus', v_session.status,
    'deadlineAt', v_attempt.deadline_at,
    'serverNow', now(),
    'answers', v_attempt.answers,
    'submittedAt', coalesce(
      v_attempt.submitted_at,
      case when v_session.status = 'closed'
             or v_attempt.deadline_at + interval '2 minutes' < now()
           then least(now(), v_attempt.deadline_at) end
    )
  );
end;
$$;

-- Batas waktu ditegakkan di server; kelonggaran dua menit untuk simpanan
-- terakhir yang terkirim tepat ketika waktu habis.
create or replace function public.research_test_save(
  p_attempt_id uuid,
  p_answers jsonb,
  p_submit boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_attempt research.test_attempts%rowtype;
  v_status text;
  v_timeout boolean;
begin
  select * into v_attempt from research.test_attempts where id = p_attempt_id for update;

  if auth.uid() is null or v_attempt.id is null or v_attempt.student_id <> auth.uid() then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select status into v_status from research.instrument_sessions where id = v_attempt.session_id;

  if v_attempt.submitted_at is not null then
    raise exception 'Jawaban sudah dikumpulkan dan terkunci.' using errcode = 'PT400';
  end if;
  if v_status <> 'open' then
    raise exception 'Sesi tes sudah ditutup. Jawaban terakhir yang tersimpan dipakai.'
      using errcode = 'PT400';
  end if;
  if now() > v_attempt.deadline_at + interval '2 minutes' then
    raise exception 'Waktu pengerjaan sudah habis. Jawaban terakhir yang tersimpan dipakai.'
      using errcode = 'PT400';
  end if;
  if not research.valid_test_answers(p_answers) then
    raise exception 'Format jawaban tidak valid.' using errcode = 'PT400';
  end if;

  v_timeout := now() > v_attempt.deadline_at;

  update research.test_attempts
  set answers = p_answers,
      saved_at = now(),
      submitted_at = case when p_submit or v_timeout then now() end,
      submit_mode = case when v_timeout then 'timeout' when p_submit then 'student' end
  where id = v_attempt.id
  returning * into v_attempt;

  return jsonb_build_object('savedAt', v_attempt.saved_at, 'submittedAt', v_attempt.submitted_at);
end;
$$;

create or replace function public.research_questionnaire_submit(
  p_session_id uuid,
  p_answers jsonb,
  p_open_answer text
)
returns void
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
begin
  select * into v_session from research.instrument_sessions where id = p_session_id;

  if auth.uid() is null or v_session.id is null or v_session.kind <> 'questionnaire'
     or not public.is_enrolled_in_class(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_session.status <> 'open' then
    raise exception 'Angket belum dibuka atau sudah ditutup.' using errcode = 'PT400';
  end if;
  if not research.valid_likert(p_answers, '^[A-Z][0-9]{1,2}$')
     or (select count(*) from jsonb_object_keys(p_answers)) not between 1 and 40 then
    raise exception 'Format jawaban angket tidak valid.' using errcode = 'PT400';
  end if;
  if length(p_open_answer) > 4000 then
    raise exception 'Jawaban terbuka terlalu panjang.' using errcode = 'PT400';
  end if;

  insert into research.questionnaire_responses (session_id, respondent_id, answers, open_answer)
  values (v_session.id, auth.uid(), p_answers, nullif(btrim(p_open_answer), ''));
exception
  when unique_violation then
    raise exception 'Anda sudah mengisi angket ini.' using errcode = 'PT400';
end;
$$;

-- === Admin: penilai, sampel, rekonsiliasi, finalisasi =======================

create or replace function public.research_rater_assign(
  p_session_id uuid,
  p_slot smallint,
  p_rater_id uuid
)
returns void
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
begin
  select * into v_session from research.instrument_sessions where id = p_session_id;

  if v_session.id is null or not research.is_class_admin(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_session.kind <> 'ct_test' or p_slot not in (1, 2) then
    raise exception 'Penilai hanya untuk sesi tes, slot 1 atau 2.' using errcode = 'PT400';
  end if;
  if v_session.finalized_at is not null then
    raise exception 'Sesi sudah difinalkan.' using errcode = 'PT400';
  end if;
  if not exists (
    select 1
    from public.profiles p
    join public.role_assignments ra on ra.profile_id = p.id and ra.revoked_at is null
    join public.roles r on r.id = ra.role_id and r.key = 'lecturer'
    where p.id = p_rater_id
      and p.is_active
      and p.organization_id = public.organization_of_class(v_session.class_id)
  ) then
    raise exception 'Penilai harus dosen aktif pada organisasi ini.' using errcode = 'PT400';
  end if;
  if exists (
    select 1 from research.raters
    where session_id = p_session_id and rater_id = p_rater_id and slot <> p_slot
  ) then
    raise exception 'Penilai 1 dan penilai 2 harus orang yang berbeda.' using errcode = 'PT400';
  end if;
  if exists (
    select 1
    from research.test_scores sc
    join research.test_attempts a on a.id = sc.attempt_id
    where a.session_id = p_session_id and sc.slot = p_slot
  ) then
    raise exception 'Penilai tidak dapat diganti setelah mulai menyekor.' using errcode = 'PT400';
  end if;

  insert into research.raters (session_id, slot, rater_id, assigned_by)
  values (p_session_id, p_slot, p_rater_id, auth.uid())
  on conflict (session_id, slot)
  do update set rater_id = excluded.rater_id,
                assigned_by = excluded.assigned_by,
                assigned_at = now();

  perform research.audit('research_rater_assigned', 'instrument_sessions', p_session_id,
    jsonb_build_object('slot', p_slot, 'raterId', p_rater_id));
end;
$$;

create or replace function public.research_draw_sample(p_session_id uuid, p_percent smallint)
returns integer
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
  v_total integer;
  v_sample integer;
begin
  select * into v_session from research.instrument_sessions where id = p_session_id for update;

  if v_session.id is null or not research.is_class_admin(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_session.kind <> 'ct_test' or v_session.status <> 'closed' then
    raise exception 'Sampel hanya dapat diundi setelah sesi tes ditutup.' using errcode = 'PT400';
  end if;
  if v_session.sample_drawn_at is not null then
    raise exception 'Sampel sesi ini sudah diundi.' using errcode = 'PT400';
  end if;
  if p_percent is null or p_percent not between 30 and 100 then
    raise exception 'Persentase sampel minimal 30.' using errcode = 'PT400';
  end if;

  select count(*) into v_total from research.test_attempts where session_id = p_session_id;
  if v_total = 0 then
    raise exception 'Belum ada lembar jawaban pada sesi ini.' using errcode = 'PT400';
  end if;

  v_sample := ceil(v_total * p_percent / 100.0)::integer;

  update research.test_attempts
  set double_scored = true
  where id in (
    select id from research.test_attempts
    where session_id = p_session_id
    order by gen_random_uuid()
    limit v_sample
  );

  update research.instrument_sessions
  set sample_percent = p_percent, sample_drawn_at = now(), sample_drawn_by = auth.uid()
  where id = p_session_id;

  perform research.audit('research_sample_drawn', 'instrument_sessions', p_session_id,
    jsonb_build_object('percent', p_percent, 'total', v_total, 'sample', v_sample));
  return v_sample;
end;
$$;

create or replace function public.research_admin_sessions()
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_org uuid := public.current_organization_id();
begin
  if auth.uid() is null or v_org is null or not public.is_admin_of_organization(v_org) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'sessions', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'id', s.id,
          'classId', cl.id,
          'classCode', cl.code,
          'className', cl.name,
          'researchGroup', cl.research_group,
          'form', s.form,
          'purpose', s.purpose,
          'status', s.status,
          'samplePercent', s.sample_percent,
          'sampleDrawnAt', s.sample_drawn_at,
          'finalizedAt', s.finalized_at,
          'attempts', (select count(*) from research.test_attempts a where a.session_id = s.id),
          'sampled', (
            select count(*) from research.test_attempts a
            where a.session_id = s.id and a.double_scored
          ),
          'raters', (
            select coalesce(jsonb_agg(
              jsonb_build_object(
                'slot', r.slot,
                'raterId', r.rater_id,
                'name', p.full_name,
                'submitted', (
                  select count(*)
                  from research.test_scores sc
                  join research.test_attempts a on a.id = sc.attempt_id
                  where a.session_id = s.id and sc.slot = r.slot
                    and sc.submitted_at is not null
                )
              )
              order by r.slot
            ), '[]'::jsonb)
            from research.raters r
            join public.profiles p on p.id = r.rater_id
            where r.session_id = s.id
          )
        )
        order by cl.code, s.purpose desc
      )
      from research.instrument_sessions s
      join public.classes cl on cl.id = s.class_id
      where s.kind = 'ct_test'
        and public.organization_of_class(s.class_id) = v_org
    ), '[]'::jsonb),
    'lecturers', coalesce((
      select jsonb_agg(jsonb_build_object('id', p.id, 'name', p.full_name) order by p.full_name)
      from public.profiles p
      where p.organization_id = v_org
        and p.is_active
        and exists (
          select 1
          from public.role_assignments ra
          join public.roles r on r.id = ra.role_id and r.key = 'lecturer'
          where ra.profile_id = p.id and ra.revoked_at is null
        )
    ), '[]'::jsonb)
  );
end;
$$;

-- Pasangan skor lembar sampel. Tanpa nama mahasiswa; admin memegang kunci
-- kode lembar tetapi tidak perlu melihat identitas untuk rekonsiliasi.
create or replace function public.research_scoring_detail(p_session_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
begin
  select * into v_session from research.instrument_sessions where id = p_session_id;

  if v_session.id is null or not research.is_class_admin(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return jsonb_build_object(
    'id', v_session.id,
    'form', v_session.form,
    'purpose', v_session.purpose,
    'status', v_session.status,
    'sampleDrawnAt', v_session.sample_drawn_at,
    'finalizedAt', v_session.finalized_at,
    'attempts', (select count(*) from research.test_attempts where session_id = v_session.id),
    'pairs', coalesce((
      select jsonb_agg(
        jsonb_build_object(
          'attemptId', a.id,
          'sheetCode', a.sheet_code,
          'rater1', s1.item_scores,
          'rater2', s2.item_scores,
          'total1', s1.total,
          'total2', s2.total,
          'resolutions', (
            select coalesce(jsonb_object_agg(
              r.item_number::text,
              jsonb_build_object('score', r.score, 'method', r.method, 'reason', r.reason)
            ), '{}'::jsonb)
            from research.score_resolutions r
            where r.attempt_id = a.id
          )
        )
        order by a.sheet_code
      )
      from research.test_attempts a
      join research.test_scores s1
        on s1.attempt_id = a.id and s1.slot = 1 and s1.submitted_at is not null
      join research.test_scores s2
        on s2.attempt_id = a.id and s2.slot = 2 and s2.submitted_at is not null
      where a.session_id = v_session.id and a.double_scored
    ), '[]'::jsonb)
  );
end;
$$;

create or replace function public.research_resolve_item(
  p_attempt_id uuid,
  p_item smallint,
  p_score smallint,
  p_method text,
  p_reason text
)
returns void
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
  v_first integer;
  v_second integer;
begin
  select s.* into v_session
  from research.test_attempts a
  join research.instrument_sessions s on s.id = a.session_id
  where a.id = p_attempt_id;

  if v_session.id is null or not research.is_class_admin(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_session.finalized_at is not null then
    raise exception 'Sesi sudah difinalkan.' using errcode = 'PT400';
  end if;

  select (s1.item_scores ->> p_item::text)::integer, (s2.item_scores ->> p_item::text)::integer
  into v_first, v_second
  from research.test_scores s1
  join research.test_scores s2 on s2.attempt_id = s1.attempt_id and s2.slot = 2
  where s1.attempt_id = p_attempt_id and s1.slot = 1
    and s1.submitted_at is not null and s2.submitted_at is not null;

  if v_first is null or v_second is null or abs(v_first - v_second) <= 1 then
    raise exception 'Hanya selisih skor butir lebih dari 1 yang perlu diselesaikan.'
      using errcode = 'PT400';
  end if;
  if p_score not between 0 and 4 or p_method not in ('discussion', 'arbiter')
     or length(btrim(coalesce(p_reason, ''))) not between 5 and 2000 then
    raise exception 'Isi skor 0–4, cara penyelesaian, dan alasan (minimal 5 karakter).'
      using errcode = 'PT400';
  end if;

  insert into research.score_resolutions (attempt_id, item_number, score, method, reason, resolved_by)
  values (p_attempt_id, p_item, p_score, p_method, btrim(p_reason), auth.uid())
  on conflict (attempt_id, item_number)
  do update set score = excluded.score, method = excluded.method, reason = excluded.reason,
                resolved_by = excluded.resolved_by, resolved_at = now();

  perform research.audit('research_score_resolved', 'test_attempts', p_attempt_id,
    jsonb_build_object('item', p_item, 'score', p_score, 'method', p_method));
end;
$$;

-- Skor akhir = hasil penyelesaian bila ada, selainnya skor penilai 1.
create or replace function public.research_finalize_session(p_session_id uuid)
returns integer
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_session research.instrument_sessions%rowtype;
  v_rater uuid;
  v_attempt record;
  v_items jsonb;
  v_total integer;
  v_count integer := 0;
begin
  select * into v_session from research.instrument_sessions where id = p_session_id for update;

  if v_session.id is null or not research.is_class_admin(v_session.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_session.kind <> 'ct_test' or v_session.status <> 'closed' then
    raise exception 'Sesi tes harus ditutup lebih dahulu.' using errcode = 'PT400';
  end if;
  if v_session.finalized_at is not null then
    raise exception 'Sesi sudah difinalkan.' using errcode = 'PT400';
  end if;
  if v_session.sample_drawn_at is null then
    raise exception 'Undi sampel skor ganda lebih dahulu.' using errcode = 'PT400';
  end if;

  select rater_id into v_rater from research.raters where session_id = p_session_id and slot = 1;
  if v_rater is null then
    raise exception 'Penilai 1 belum ditetapkan.' using errcode = 'PT400';
  end if;

  if exists (
    select 1 from research.test_attempts a
    where a.session_id = p_session_id
      and not exists (
        select 1 from research.test_scores sc
        where sc.attempt_id = a.id and sc.slot = 1 and sc.submitted_at is not null
      )
  ) then
    raise exception 'Masih ada lembar yang belum dikirim skornya oleh penilai 1.' using errcode = 'PT400';
  end if;

  if exists (
    select 1 from research.test_attempts a
    where a.session_id = p_session_id and a.double_scored
      and not exists (
        select 1 from research.test_scores sc
        where sc.attempt_id = a.id and sc.slot = 2 and sc.submitted_at is not null
      )
  ) then
    raise exception 'Masih ada lembar sampel yang belum dikirim skornya oleh penilai 2.' using errcode = 'PT400';
  end if;

  if exists (
    select 1
    from research.test_attempts a
    join research.test_scores s1 on s1.attempt_id = a.id and s1.slot = 1
    join research.test_scores s2 on s2.attempt_id = a.id and s2.slot = 2
    cross join generate_series(1, 12) as g(item)
    where a.session_id = p_session_id
      and abs((s1.item_scores ->> g.item::text)::integer
              - (s2.item_scores ->> g.item::text)::integer) > 1
      and not exists (
        select 1 from research.score_resolutions r
        where r.attempt_id = a.id and r.item_number = g.item
      )
  ) then
    raise exception 'Masih ada selisih skor butir lebih dari 1 yang belum diselesaikan.' using errcode = 'PT400';
  end if;

  for v_attempt in
    select a.id, a.student_id, s1.item_scores
    from research.test_attempts a
    join research.test_scores s1 on s1.attempt_id = a.id and s1.slot = 1
    where a.session_id = p_session_id
  loop
    select jsonb_object_agg(g.item::text, coalesce(r.score, (v_attempt.item_scores ->> g.item::text)::integer))
    into v_items
    from generate_series(1, 12) as g(item)
    left join research.score_resolutions r
      on r.attempt_id = v_attempt.id and r.item_number = g.item;

    -- Aturan butir bergantung diterapkan ulang setelah penyelesaian.
    if (v_items ->> '5')::integer = 0 then
      v_items := jsonb_set(v_items, '{6}', '0');
    end if;
    if (v_items ->> '11')::integer = 0 then
      v_items := jsonb_set(v_items, '{12}', '0');
    end if;

    select sum(value::integer) into v_total from jsonb_each_text(v_items);

    insert into public.assessment_scores (
      assessment_id, student_id, scored_by, score, criteria_scores, comment, is_final
    )
    values (
      v_session.assessment_id, v_attempt.student_id, v_rater,
      round(v_total * 100.0 / 48, 2),
      jsonb_build_object('items', v_items, 'total', v_total, 'maxTotal', 48),
      'Skor tes berpikir kritis: penyekoran tersamar, difinalkan admin.',
      true
    );

    insert into public.critical_thinking_scores (
      student_id, class_id, dimension, score, measurement_source, assessment_id
    )
    select v_attempt.student_id, v_session.class_id, research.item_dimension(g.item),
           round(sum((v_items ->> g.item::text)::integer) * 100.0 / 8, 2),
           v_session.purpose, v_session.assessment_id
    from generate_series(1, 12) as g(item)
    group by research.item_dimension(g.item);

    v_count := v_count + 1;
  end loop;

  update research.instrument_sessions
  set finalized_at = now(), finalized_by = auth.uid()
  where id = p_session_id;

  perform research.audit('research_session_finalized', 'instrument_sessions', p_session_id,
    jsonb_build_object('attempts', v_count));
  return v_count;
end;
$$;

-- === Penilai: antrean dan lembar tersamar ==================================

create or replace function public.research_rater_queue()
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  -- Dikelompokkan per perangkat dan tujuan, bukan per kelas, supaya
  -- penilai tidak mengetahui kelompok eksperimen atau kontrol.
  return coalesce((
    select jsonb_agg(
      jsonb_build_object('form', g.form, 'purpose', g.purpose, 'slot', g.slot, 'sheets', g.sheets)
      order by g.purpose desc, g.slot
    )
    from (
      select s.form, s.purpose, r.slot,
             jsonb_agg(
               jsonb_build_object(
                 'attemptId', a.id,
                 'sheetCode', a.sheet_code,
                 'status', case
                   when sc.submitted_at is not null then 'submitted'
                   when sc.attempt_id is not null then 'draft'
                   else 'todo'
                 end
               )
               order by a.sheet_code
             ) as sheets
      from research.raters r
      join research.instrument_sessions s on s.id = r.session_id
      join research.test_attempts a on a.session_id = s.id
      left join research.test_scores sc on sc.attempt_id = a.id and sc.slot = r.slot
      where r.rater_id = auth.uid()
        and s.status = 'closed'
        and s.finalized_at is null
        and (r.slot = 1 or a.double_scored)
      group by s.form, s.purpose, r.slot
    ) g
  ), '[]'::jsonb);
end;
$$;

create or replace function research.rater_slot_for(p_attempt_id uuid)
returns smallint
language sql
stable
security definer
set search_path = research, public, pg_catalog
as $$
  select r.slot
  from research.test_attempts a
  join research.instrument_sessions s on s.id = a.session_id
  join research.raters r on r.session_id = s.id and r.rater_id = auth.uid()
  where a.id = p_attempt_id
    and s.status = 'closed'
    and s.finalized_at is null
    and (r.slot = 1 or a.double_scored);
$$;

revoke all on function research.rater_slot_for(uuid) from public, anon, authenticated;

create or replace function public.research_rater_sheet(p_attempt_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_slot smallint := research.rater_slot_for(p_attempt_id);
begin
  if auth.uid() is null or v_slot is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return (
    select jsonb_build_object(
      'attemptId', a.id,
      'sheetCode', a.sheet_code,
      'form', s.form,
      'purpose', s.purpose,
      'slot', v_slot,
      'answers', a.answers,
      'marking', coalesce(sc.marking, '{}'::jsonb),
      'itemScores', coalesce(sc.item_scores, '{}'::jsonb),
      'notes', sc.notes,
      'submittedAt', sc.submitted_at
    )
    from research.test_attempts a
    join research.instrument_sessions s on s.id = a.session_id
    left join research.test_scores sc on sc.attempt_id = a.id and sc.slot = v_slot
    where a.id = p_attempt_id
  );
end;
$$;

create or replace function public.research_rater_save(
  p_attempt_id uuid,
  p_marking jsonb,
  p_notes text,
  p_submit boolean
)
returns jsonb
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_slot smallint := research.rater_slot_for(p_attempt_id);
  v_scores jsonb;
  v_flagged smallint[] := '{}';
  v_total integer;
begin
  if auth.uid() is null or v_slot is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (
    select 1 from research.test_scores
    where attempt_id = p_attempt_id and slot = v_slot and submitted_at is not null
  ) then
    raise exception 'Skor lembar ini sudah dikirim dan terkunci.' using errcode = 'PT400';
  end if;
  if not research.valid_marking(p_marking) then
    raise exception 'Format penandaan unsur tidak valid.' using errcode = 'PT400';
  end if;
  if p_submit and (select count(*) from jsonb_object_keys(p_marking)) <> 12 then
    raise exception 'Tandai kedua belas butir sebelum mengirim skor.' using errcode = 'PT400';
  end if;
  if length(p_notes) > 4000 then
    raise exception 'Catatan terlalu panjang.' using errcode = 'PT400';
  end if;

  -- Tabel konversi Bagian G.
  select coalesce(jsonb_object_agg(t.key, t.score), '{}'::jsonb)
  into v_scores
  from (
    select e.key,
           case
             when c.n >= 2 then least(c.n, 4)
             when c.n = 1 or (e.value ->> 'related')::boolean then 1
             else 0
           end as score
    from jsonb_each(p_marking) e
    cross join lateral (
      select count(distinct x)::integer as n
      from jsonb_array_elements_text(e.value -> 'met') x
    ) c
  ) t;

  -- Aturan butir bergantung (Bagian I): kode K.
  if (v_scores ->> '5')::integer = 0 then
    v_scores := jsonb_set(v_scores, '{6}', '0');
    v_flagged := v_flagged || 6::smallint;
  end if;
  if (v_scores ->> '11')::integer = 0 then
    v_scores := jsonb_set(v_scores, '{12}', '0');
    v_flagged := v_flagged || 12::smallint;
  end if;

  select coalesce(sum(value::integer), 0) into v_total from jsonb_each_text(v_scores);

  insert into research.test_scores (
    attempt_id, slot, rater_id, marking, item_scores, flagged, total, notes, submitted_at
  )
  values (
    p_attempt_id, v_slot, auth.uid(), p_marking, v_scores, v_flagged, v_total,
    nullif(btrim(p_notes), ''), case when p_submit then now() end
  )
  on conflict (attempt_id, slot)
  do update set marking = excluded.marking,
                item_scores = excluded.item_scores,
                flagged = excluded.flagged,
                total = excluded.total,
                notes = excluded.notes,
                submitted_at = excluded.submitted_at,
                updated_at = now();

  return jsonb_build_object('itemScores', v_scores, 'flagged', to_jsonb(v_flagged), 'total', v_total);
end;
$$;

-- === Validasi ahli ==========================================================

create or replace function public.research_validator_create(
  p_full_name text,
  p_expertise text,
  p_institution text,
  p_sheets text[],
  p_token_hash text,
  p_expires_at timestamptz
)
returns uuid
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_org uuid := public.current_organization_id();
  v_id uuid;
begin
  if auth.uid() is null or v_org is null or not public.is_admin_of_organization(v_org) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_expires_at <= now() or p_expires_at > now() + interval '120 days' then
    raise exception 'Masa berlaku tautan 1–120 hari.' using errcode = 'PT400';
  end if;

  insert into research.expert_validators (
    organization_id, full_name, expertise, institution, sheets, token_hash, expires_at, created_by
  )
  values (
    v_org, btrim(p_full_name), p_expertise, nullif(btrim(p_institution), ''),
    p_sheets, p_token_hash, p_expires_at, auth.uid()
  )
  returning id into v_id;

  perform research.audit('research_validator_created', 'expert_validators', v_id,
    jsonb_build_object('sheets', p_sheets, 'expiresAt', p_expires_at));
  return v_id;
end;
$$;

create or replace function public.research_validator_revoke(p_validator_id uuid)
returns void
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_org uuid;
begin
  select organization_id into v_org from research.expert_validators where id = p_validator_id;
  if auth.uid() is null or v_org is null or not public.is_admin_of_organization(v_org) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  update research.expert_validators
  set revoked_at = coalesce(revoked_at, now())
  where id = p_validator_id;

  perform research.audit('research_validator_revoked', 'expert_validators', p_validator_id, null);
end;
$$;

create or replace function public.research_validation_results()
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_org uuid := public.current_organization_id();
begin
  if auth.uid() is null or v_org is null or not public.is_admin_of_organization(v_org) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', v.id,
        'fullName', v.full_name,
        'expertise', v.expertise,
        'institution', v.institution,
        'sheets', to_jsonb(v.sheets),
        'expiresAt', v.expires_at,
        'revokedAt', v.revoked_at,
        'createdAt', v.created_at,
        'responses', (
          select coalesce(jsonb_agg(
            jsonb_build_object(
              'sheet', r.sheet,
              'scores', r.scores,
              'suggestion', r.suggestion,
              'conclusion', r.conclusion,
              'submittedAt', r.submitted_at
            )
            order by r.sheet
          ), '[]'::jsonb)
          from research.expert_validation_responses r
          where r.validator_id = v.id
        )
      )
      order by v.created_at
    )
    from research.expert_validators v
    where v.organization_id = v_org
  ), '[]'::jsonb);
end;
$$;

-- Dua fungsi berikut hanya untuk service role (server PT-AI), dipanggil dari
-- halaman publik /validasi/[token] setelah token di-hash di server.
create or replace function public.research_validation_by_token(p_token_hash text)
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
begin
  return (
    select jsonb_build_object(
      'id', v.id,
      'fullName', v.full_name,
      'institution', v.institution,
      'expertise', v.expertise,
      'sheets', to_jsonb(v.sheets),
      'expiresAt', v.expires_at,
      'responses', (
        select coalesce(jsonb_agg(
          jsonb_build_object(
            'sheet', r.sheet,
            'scores', r.scores,
            'suggestion', r.suggestion,
            'conclusion', r.conclusion,
            'submittedAt', r.submitted_at
          )
        ), '[]'::jsonb)
        from research.expert_validation_responses r
        where r.validator_id = v.id
      )
    )
    from research.expert_validators v
    where v.token_hash = p_token_hash
      and v.revoked_at is null
      and v.expires_at > now()
  );
end;
$$;

create or replace function public.research_validation_save(
  p_token_hash text,
  p_sheet text,
  p_scores jsonb,
  p_suggestion text,
  p_conclusion text,
  p_submit boolean
)
returns void
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_validator research.expert_validators%rowtype;
  v_count integer := research.validation_item_count(p_sheet);
begin
  select * into v_validator
  from research.expert_validators
  where token_hash = p_token_hash and revoked_at is null and expires_at > now();

  if v_validator.id is null or v_count is null or not (p_sheet = any (v_validator.sheets)) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if exists (
    select 1 from research.expert_validation_responses
    where validator_id = v_validator.id and sheet = p_sheet and submitted_at is not null
  ) then
    raise exception 'Lembar ini sudah dikirim dan tidak dapat diubah.' using errcode = 'PT400';
  end if;
  if not research.valid_likert(p_scores, '^' || p_sheet || '([1-9]|1[0-9])$')
     or exists (
       select 1 from jsonb_object_keys(p_scores) k
       where substr(k, 2)::integer > v_count
     ) then
    raise exception 'Format skor tidak valid.' using errcode = 'PT400';
  end if;
  if length(p_suggestion) > 8000 then
    raise exception 'Saran terlalu panjang.' using errcode = 'PT400';
  end if;
  if p_conclusion is not null and p_conclusion not in ('a', 'b', 'c', 'd') then
    raise exception 'Simpulan tidak dikenal.' using errcode = 'PT400';
  end if;
  if p_submit and (
    (select count(*) from jsonb_object_keys(p_scores)) <> v_count or p_conclusion is null
  ) then
    raise exception 'Nilai semua butir dan pilih simpulan sebelum mengirim.' using errcode = 'PT400';
  end if;

  insert into research.expert_validation_responses (
    validator_id, sheet, scores, suggestion, conclusion, submitted_at
  )
  values (
    v_validator.id, p_sheet, p_scores, nullif(btrim(p_suggestion), ''), p_conclusion,
    case when p_submit then now() end
  )
  on conflict (validator_id, sheet)
  do update set scores = excluded.scores,
                suggestion = excluded.suggestion,
                conclusion = excluded.conclusion,
                submitted_at = excluded.submitted_at,
                updated_at = now();
end;
$$;

-- === Catatan wawancara =====================================================

create or replace function public.research_interview_save(
  p_id uuid,
  p_class_id uuid,
  p_guide_key text,
  p_interviewee text,
  p_answers jsonb,
  p_summary text
)
returns uuid
language plpgsql
volatile
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_id uuid;
  e record;
begin
  if not research.can_manage_class(p_class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if p_guide_key not in ('lecturer_short_v1', 'lecturer_final_v1') then
    raise exception 'Pedoman wawancara tidak dikenal.' using errcode = 'PT400';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' then
    raise exception 'Format jawaban wawancara tidak valid.' using errcode = 'PT400';
  end if;
  for e in select key, value from jsonb_each(p_answers) loop
    if e.key !~ '^W[0-9]{1,2}$' or jsonb_typeof(e.value) <> 'string'
       or length(e.value #>> '{}') > 8000 then
      raise exception 'Format jawaban wawancara tidak valid.' using errcode = 'PT400';
    end if;
  end loop;
  if length(btrim(coalesce(p_interviewee, ''))) not between 2 and 200
     or length(p_summary) > 8000 then
    raise exception 'Isi nama narasumber (2–200 karakter) dan ringkasan maksimal 8000 karakter.'
      using errcode = 'PT400';
  end if;

  if p_id is null then
    insert into research.interview_notes (class_id, guide_key, interviewer_id, interviewee, answers, summary)
    values (p_class_id, p_guide_key, auth.uid(), btrim(p_interviewee), p_answers, nullif(btrim(p_summary), ''))
    returning id into v_id;
  else
    update research.interview_notes
    set guide_key = p_guide_key,
        interviewee = btrim(p_interviewee),
        answers = p_answers,
        summary = nullif(btrim(p_summary), ''),
        updated_at = now()
    where id = p_id and class_id = p_class_id and interviewer_id = auth.uid()
    returning id into v_id;

    if v_id is null then
      raise exception 'forbidden' using errcode = '42501';
    end if;
  end if;

  return v_id;
end;
$$;

-- Admin organisasi melihat semua catatan; dosen hanya catatannya sendiri.
create or replace function public.research_interview_list()
returns jsonb
language plpgsql
stable
security definer
set search_path = research, public, pg_catalog
as $$
declare
  v_org uuid := public.current_organization_id();
  v_admin boolean := public.is_admin_of_organization(v_org);
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  return coalesce((
    select jsonb_agg(
      jsonb_build_object(
        'id', n.id,
        'classId', n.class_id,
        'classCode', cl.code,
        'className', cl.name,
        'researchGroup', cl.research_group,
        'guideKey', n.guide_key,
        'interviewee', n.interviewee,
        'answers', n.answers,
        'summary', n.summary,
        'interviewer', p.full_name,
        'mine', n.interviewer_id = auth.uid(),
        'createdAt', n.created_at,
        'updatedAt', n.updated_at
      )
      order by n.created_at desc
    )
    from research.interview_notes n
    join public.classes cl on cl.id = n.class_id
    join public.profiles p on p.id = n.interviewer_id
    where n.interviewer_id = auth.uid()
       or (v_admin and public.organization_of_class(n.class_id) = v_org)
  ), '[]'::jsonb);
end;
$$;

-- === Hak eksekusi ==========================================================

do $$
declare
  f text;
begin
  foreach f in array array[
    'research_set_class_group(uuid, text)',
    'research_session_create(uuid, text, text, text)',
    'research_session_set_status(uuid, text)',
    'research_class_overview(uuid)',
    'research_student_sessions(uuid)',
    'research_test_start(uuid)',
    'research_test_save(uuid, jsonb, boolean)',
    'research_questionnaire_submit(uuid, jsonb, text)',
    'research_rater_assign(uuid, smallint, uuid)',
    'research_draw_sample(uuid, smallint)',
    'research_admin_sessions()',
    'research_scoring_detail(uuid)',
    'research_resolve_item(uuid, smallint, smallint, text, text)',
    'research_finalize_session(uuid)',
    'research_rater_queue()',
    'research_rater_sheet(uuid)',
    'research_rater_save(uuid, jsonb, text, boolean)',
    'research_validator_create(text, text, text, text[], text, timestamptz)',
    'research_validator_revoke(uuid)',
    'research_validation_results()',
    'research_interview_save(uuid, uuid, text, text, jsonb, text)',
    'research_interview_list()'
  ] loop
    execute format('revoke execute on function public.%s from public, anon;', f);
    execute format('grant execute on function public.%s to authenticated;', f);
  end loop;

  foreach f in array array[
    'research_validation_by_token(text)',
    'research_validation_save(text, text, jsonb, text, text, boolean)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon, authenticated;', f);
    execute format('grant execute on function public.%s to service_role;', f);
  end loop;
end;
$$;
