-- 0045 — Tugas dan ujian bersesi dengan batas waktu dan pengawasan.
--
-- Dosen menetapkan jendela sesi (opens_at–closes_at) dan durasi pengerjaan.
-- Waktu dihitung di server: deadline_at ditetapkan saat mulai dan hanya dapat
-- berkurang. Keluar halaman memotong deadline sebesar penalty_minutes; salin,
-- tempel, dan klik kanan diblokir di peramban dan dicatat tanpa potongan.
-- Lembar yang melewati deadline dikumpulkan otomatis.
--
-- Kunci jawaban disimpan terpisah dan hanya terbaca dosen pengampu. Mahasiswa
-- tidak dapat menulis langsung ke lembar jawabannya; semua lewat fungsi.

create table public.exams (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 3 and 200),
  kind text not null check (kind in ('tugas', 'ujian')),
  instructions text not null default '' check (char_length(instructions) <= 4000),
  opens_at timestamptz not null,
  closes_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes between 1 and 600),
  penalty_minutes integer not null default 2 check (penalty_minutes between 0 and 60),
  status text not null default 'draft' check (status in ('draft', 'published', 'archived')),
  source_resource_id uuid references public.learning_resources (id) on delete set null,
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint ck_exams_window check (closes_at > opens_at)
);

create index idx_exams_class on public.exams (class_id, opens_at);

create table public.exam_questions (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  position integer not null check (position > 0),
  kind text not null check (kind in ('pilihan_ganda', 'uraian')),
  prompt text not null check (char_length(btrim(prompt)) between 3 and 4000),
  options jsonb not null default '[]'::jsonb check (jsonb_typeof(options) = 'array'),
  points numeric(5, 2) not null default 1 check (points > 0 and points <= 100),
  created_at timestamptz not null default now(),
  unique (exam_id, position),
  constraint ck_exam_questions_options check (
    (kind = 'uraian' and jsonb_array_length(options) = 0)
    or (kind = 'pilihan_ganda' and jsonb_array_length(options) between 2 and 6)
  )
);

create table public.exam_answer_keys (
  question_id uuid primary key references public.exam_questions (id) on delete cascade,
  correct_option integer check (correct_option between 0 and 5),
  guidance text not null default '' check (char_length(guidance) <= 4000)
);

create table public.exam_attempts (
  id uuid primary key default gen_random_uuid(),
  exam_id uuid not null references public.exams (id) on delete cascade,
  student_id uuid not null references public.profiles (id) on delete cascade,
  started_at timestamptz not null default now(),
  deadline_at timestamptz not null,
  submitted_at timestamptz,
  auto_submitted boolean not null default false,
  violations integer not null default 0,
  answers jsonb not null default '{}'::jsonb check (jsonb_typeof(answers) = 'object'),
  objective_score numeric(7, 2),
  essay_scores jsonb not null default '{}'::jsonb check (jsonb_typeof(essay_scores) = 'object'),
  updated_at timestamptz not null default now(),
  unique (exam_id, student_id)
);

create table public.exam_events (
  id bigint generated always as identity primary key,
  attempt_id uuid not null references public.exam_attempts (id) on delete cascade,
  kind text not null check (kind in ('keluar_halaman', 'salin', 'tempel', 'potong', 'klik_kanan')),
  penalty_seconds integer not null default 0,
  created_at timestamptz not null default now()
);

create index idx_exam_events_attempt on public.exam_events (attempt_id, created_at);

alter table public.exams enable row level security;
alter table public.exam_questions enable row level security;
alter table public.exam_answer_keys enable row level security;
alter table public.exam_attempts enable row level security;
alter table public.exam_events enable row level security;

create or replace function public.is_lecturer_of_exam(p_exam_id uuid)
returns boolean
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select exists (
    select 1 from public.exams e
    where e.id = p_exam_id and public.is_lecturer_of_class(e.class_id)
  );
$$;

create policy exams_select on public.exams
  for select to authenticated using (
    public.is_lecturer_of_class(class_id)
    or (status = 'published' and public.is_enrolled_in_class(class_id))
  );
create policy exams_write on public.exams
  for all to authenticated
  using (public.is_lecturer_of_class(class_id))
  with check (public.is_lecturer_of_class(class_id) and created_by = auth.uid());

create policy exam_questions_lecturer on public.exam_questions
  for all to authenticated
  using (public.is_lecturer_of_exam(exam_id))
  with check (public.is_lecturer_of_exam(exam_id));
-- Soal baru terlihat oleh mahasiswa setelah ia memulai pengerjaan.
create policy exam_questions_student on public.exam_questions
  for select to authenticated using (
    exists (
      select 1 from public.exam_attempts a
      where a.exam_id = exam_questions.exam_id and a.student_id = auth.uid()
    )
  );

create policy exam_answer_keys_lecturer on public.exam_answer_keys
  for all to authenticated
  using (exists (
    select 1 from public.exam_questions q
    where q.id = question_id and public.is_lecturer_of_exam(q.exam_id)
  ))
  with check (exists (
    select 1 from public.exam_questions q
    where q.id = question_id and public.is_lecturer_of_exam(q.exam_id)
  ));

create policy exam_attempts_select on public.exam_attempts
  for select to authenticated using (
    student_id = auth.uid() or public.is_lecturer_of_exam(exam_id)
  );
-- Dosen hanya memberi skor uraian; kolom lain dijaga fungsi di bawah.
create policy exam_attempts_lecturer_update on public.exam_attempts
  for update to authenticated
  using (public.is_lecturer_of_exam(exam_id))
  with check (public.is_lecturer_of_exam(exam_id));

create policy exam_events_select on public.exam_events
  for select to authenticated using (
    exists (
      select 1 from public.exam_attempts a
      where a.id = attempt_id
        and (a.student_id = auth.uid() or public.is_lecturer_of_exam(a.exam_id))
    )
  );

-- ---------------------------------------------------------------------------
-- Fungsi pengerjaan (satu-satunya jalan tulis bagi mahasiswa)
-- ---------------------------------------------------------------------------

create or replace function public.exam_finalize(p_attempt_id uuid, p_auto boolean)
returns void
language plpgsql security definer
set search_path = public, pg_catalog
as $$
begin
  update public.exam_attempts a
  set submitted_at = now(),
      auto_submitted = p_auto,
      objective_score = coalesce((
        select sum(q.points)
        from public.exam_questions q
        join public.exam_answer_keys k on k.question_id = q.id
        where q.exam_id = a.exam_id
          and q.kind = 'pilihan_ganda'
          and k.correct_option is not null
          and a.answers ->> q.id::text = k.correct_option::text
      ), 0),
      updated_at = now()
  where a.id = p_attempt_id and a.submitted_at is null;
end;
$$;
revoke execute on function public.exam_finalize(uuid, boolean) from public, anon, authenticated;

create or replace function public.exam_state(p_attempt_id uuid)
returns jsonb
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select jsonb_build_object(
    'attemptId', a.id,
    'deadlineAt', a.deadline_at,
    'submittedAt', a.submitted_at,
    'autoSubmitted', a.auto_submitted,
    'violations', a.violations,
    'serverNow', now()
  )
  from public.exam_attempts a
  where a.id = p_attempt_id;
$$;
revoke execute on function public.exam_state(uuid) from public, anon, authenticated;

/** Ambil lembar milik pemanggil yang masih terbuka; kumpulkan otomatis bila lewat. */
create or replace function public.exam_own_open_attempt(p_attempt_id uuid)
returns public.exam_attempts
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v public.exam_attempts%rowtype;
begin
  select * into v from public.exam_attempts
  where id = p_attempt_id and student_id = auth.uid()
  for update;
  if not found then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v.submitted_at is null and now() >= v.deadline_at then
    perform public.exam_finalize(v.id, true);
    select * into v from public.exam_attempts where id = p_attempt_id;
  end if;
  return v;
end;
$$;
revoke execute on function public.exam_own_open_attempt(uuid) from public, anon, authenticated;

create or replace function public.exam_start(p_exam_id uuid)
returns jsonb
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v_exam public.exams%rowtype;
  v_attempt public.exam_attempts%rowtype;
begin
  if auth.uid() is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_exam from public.exams where id = p_exam_id;
  if not found or v_exam.status <> 'published'
     or not public.is_enrolled_in_class(v_exam.class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select * into v_attempt from public.exam_attempts
  where exam_id = p_exam_id and student_id = auth.uid();
  if found then
    perform public.exam_own_open_attempt(v_attempt.id);
    return public.exam_state(v_attempt.id);
  end if;

  if now() < v_exam.opens_at then
    raise exception 'not_open' using errcode = '22023';
  end if;
  if now() >= v_exam.closes_at then
    raise exception 'closed' using errcode = '22023';
  end if;

  insert into public.exam_attempts (exam_id, student_id, deadline_at)
  values (
    p_exam_id,
    auth.uid(),
    least(now() + make_interval(mins => v_exam.duration_minutes), v_exam.closes_at)
  )
  returning * into v_attempt;

  return public.exam_state(v_attempt.id);
end;
$$;

create or replace function public.exam_save(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v public.exam_attempts%rowtype;
begin
  if jsonb_typeof(p_answers) <> 'object' or length(p_answers::text) > 200000 then
    raise exception 'invalid_answers' using errcode = '22023';
  end if;
  v := public.exam_own_open_attempt(p_attempt_id);
  if v.submitted_at is null then
    update public.exam_attempts
    set answers = p_answers, updated_at = now()
    where id = v.id;
  end if;
  return public.exam_state(v.id);
end;
$$;

create or replace function public.exam_violation(p_attempt_id uuid, p_kind text)
returns jsonb
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v public.exam_attempts%rowtype;
  v_penalty integer := 0;
begin
  if p_kind not in ('keluar_halaman', 'salin', 'tempel', 'potong', 'klik_kanan') then
    raise exception 'invalid_kind' using errcode = '22023';
  end if;
  v := public.exam_own_open_attempt(p_attempt_id);
  if v.submitted_at is not null then
    return public.exam_state(v.id);
  end if;

  if p_kind = 'keluar_halaman' then
    select e.penalty_minutes * 60 into v_penalty from public.exams e where e.id = v.exam_id;
  end if;

  insert into public.exam_events (attempt_id, kind, penalty_seconds)
  values (v.id, p_kind, v_penalty);

  update public.exam_attempts
  set violations = violations + 1,
      deadline_at = deadline_at - make_interval(secs => v_penalty),
      updated_at = now()
  where id = v.id;

  perform public.exam_own_open_attempt(v.id);
  return public.exam_state(v.id);
end;
$$;

create or replace function public.exam_submit(p_attempt_id uuid, p_answers jsonb)
returns jsonb
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v public.exam_attempts%rowtype;
begin
  perform public.exam_save(p_attempt_id, p_answers);
  v := public.exam_own_open_attempt(p_attempt_id);
  if v.submitted_at is null then
    perform public.exam_finalize(v.id, false);
  end if;
  return public.exam_state(v.id);
end;
$$;

/** Dosen menutup lembar yang sudah lewat waktu (misalnya mahasiswa tidak kembali). */
create or replace function public.exam_close_expired(p_exam_id uuid)
returns integer
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  r record;
  n integer := 0;
begin
  if not public.is_lecturer_of_exam(p_exam_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  for r in
    select a.id from public.exam_attempts a
    join public.exams e on e.id = a.exam_id
    where a.exam_id = p_exam_id and a.submitted_at is null
      and (now() >= a.deadline_at or now() >= e.closes_at)
  loop
    perform public.exam_finalize(r.id, true);
    n := n + 1;
  end loop;
  return n;
end;
$$;

revoke execute on function public.exam_start(uuid) from public, anon;
revoke execute on function public.exam_save(uuid, jsonb) from public, anon;
revoke execute on function public.exam_violation(uuid, text) from public, anon;
revoke execute on function public.exam_submit(uuid, jsonb) from public, anon;
revoke execute on function public.exam_close_expired(uuid) from public, anon;
revoke execute on function public.is_lecturer_of_exam(uuid) from public, anon;
grant execute on function public.exam_start(uuid) to authenticated;
grant execute on function public.exam_save(uuid, jsonb) to authenticated;
grant execute on function public.exam_violation(uuid, text) to authenticated;
grant execute on function public.exam_submit(uuid, jsonb) to authenticated;
grant execute on function public.exam_close_expired(uuid) to authenticated;
grant execute on function public.is_lecturer_of_exam(uuid) to authenticated;
