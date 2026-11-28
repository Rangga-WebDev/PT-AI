-- 0042 — Kelompok penelitian kelas dan fase sintaks aktivitas.
--
-- Objek ini sudah ada di database cloud tetapi belum tercatat di repo.
-- Ditulis idempoten agar aman dijalankan ulang di cloud maupun di lokal.

do $$
begin
  if not exists (select 1 from pg_type where typname = 'research_group' and typnamespace = 'public'::regnamespace) then
    create type public.research_group as enum ('experiment', 'control', 'replication');
  end if;
end $$;

alter table public.classes add column if not exists research_group public.research_group;
comment on column public.classes.research_group is
  'Kelompok penelitian kelas; hanya administrator yang boleh mengubah. Null berarti belum ditetapkan.';

alter table public.activities add column if not exists syntax_phase smallint;
do $$
begin
  if not exists (select 1 from pg_constraint where conname = 'activities_syntax_phase_check') then
    alter table public.activities
      add constraint activities_syntax_phase_check check (syntax_phase between 1 and 8);
  end if;
end $$;
comment on column public.activities.syntax_phase is
  'Fase sintaks model (1–8), terpisah dari tahap kecakapan. Fase 7 berlangsung di luar aplikasi.';

create or replace function public.guard_class_research_group()
returns trigger
language plpgsql
security definer
set search_path = public, pg_catalog
as $$
begin
  if new.research_group is not distinct from old.research_group then
    return new;
  end if;

  if auth.uid() is not null and not public.is_admin() then
    raise exception 'Hanya administrator yang dapat menetapkan kelompok penelitian.'
      using errcode = 'insufficient_privilege';
  end if;

  insert into public.audit_logs (
    actor_id, actor_role, action, subject_table, subject_id, before, after
  ) values (
    auth.uid(),
    case when auth.uid() is null then null else 'admin'::public.role_key end,
    'class_research_group_set',
    'classes',
    new.id,
    jsonb_build_object('research_group', old.research_group),
    jsonb_build_object('research_group', new.research_group)
  );

  return new;
end;
$$;

drop trigger if exists trg_classes_research_group on public.classes;
create trigger trg_classes_research_group
  before update of research_group on public.classes
  for each row execute function public.guard_class_research_group();

create or replace function research.group_label(p_group public.research_group)
returns text
language sql
immutable
set search_path = public, pg_catalog
as $$
  select case p_group
    when 'experiment' then 'eksperimen'
    when 'control' then 'kontrol'
    when 'replication' then 'replikasi'
  end;
$$;

-- Kolom keluaran berubah, sehingga fungsi ekspor dan view harus dibuat ulang.
drop function if exists public.export_ai_usage();
drop function if exists public.export_attempt_metrics();
drop function if exists public.export_ct_scores();
drop function if exists public.export_verification();
drop view if exists research.v_ai_usage;
drop view if exists research.v_attempt_metrics;
drop view if exists research.v_ct_scores;
drop view if exists research.v_verification;
drop view if exists research.v_activity_class;

create view research.v_activity_class with (security_invoker = true) as
  select a.id as activity_id, a.syntax_phase, m.class_id
  from public.activities a
  join public.learning_stages ls on ls.id = a.learning_stage_id
  join public.learning_units lu on lu.id = ls.learning_unit_id
  join public.modules m on m.id = lu.module_id;

create view research.v_ai_usage with (security_invoker = true) as
  select p.pseudonym,
    research.group_label(c.research_group) as research_group,
    ac.class_id, i.function, i.status,
    count(distinct i.id) as interaction_count,
    count(f.id) as suggestion_count,
    count(f.id) filter (where f.student_action = 'accepted') as accepted_count,
    count(f.id) filter (where f.student_action = 'reported') as reported_count
  from research.participants p
  join public.consent_records cr on cr.id = p.consent_record_id and cr.status = 'granted'
  join public.ai_interactions i on i.student_id = p.profile_id
  join research.v_activity_class ac on ac.activity_id = i.activity_id
  join public.classes c on c.id = ac.class_id
  left join public.ai_feedback f on f.ai_interaction_id = i.id
  group by p.pseudonym, c.research_group, ac.class_id, i.function, i.status;

create view research.v_attempt_metrics with (security_invoker = true) as
  select p.pseudonym,
    research.group_label(c.research_group) as research_group,
    ac.class_id, a.activity_id, ac.syntax_phase,
    a.submitted_at as attempt_submitted_at,
    count(r.id) as revision_count,
    min(r.submitted_at) as first_revision_at
  from research.participants p
  join public.consent_records cr on cr.id = p.consent_record_id and cr.status = 'granted'
  join public.attempts a on a.student_id = p.profile_id
  join research.v_activity_class ac on ac.activity_id = a.activity_id
  join public.classes c on c.id = ac.class_id
  left join public.revisions r on r.attempt_id = a.id
  group by p.pseudonym, c.research_group, ac.class_id, a.activity_id, ac.syntax_phase, a.submitted_at;

create view research.v_ct_scores with (security_invoker = true) as
  select p.pseudonym,
    research.group_label(c.research_group) as research_group,
    s.class_id, s.dimension, s.score, s.measurement_source, s.measured_at
  from research.participants p
  join public.consent_records cr on cr.id = p.consent_record_id and cr.status = 'granted'
  join public.critical_thinking_scores s on s.student_id = p.profile_id
  join public.classes c on c.id = s.class_id;

create view research.v_verification with (security_invoker = true) as
  select p.pseudonym,
    research.group_label(c.research_group) as research_group,
    ac.class_id, sv.activity_id, ac.syntax_phase,
    'source'::text as subject_kind,
    sv.source_id as subject_id,
    coalesce(cs.is_required, false) as is_required,
    sv.verdict::text as result,
    (sv.checklist ->> 'credibility')::boolean as credibility,
    (sv.checklist ->> 'relevance')::boolean as relevance,
    (sv.checklist ->> 'sufficiency')::boolean as sufficiency,
    (sv.checklist ->> 'traceability')::boolean as traceability,
    (sv.checklist ->> 'consistency')::boolean as consistency,
    (sv.checklist ->> 'bias')::boolean as bias,
    sv.created_at as verified_at
  from research.participants p
  join public.consent_records cr on cr.id = p.consent_record_id and cr.status = 'granted'
  join public.source_verifications sv on sv.student_id = p.profile_id
  join research.v_activity_class ac on ac.activity_id = sv.activity_id
  join public.classes c on c.id = ac.class_id
  join public.activities act on act.id = sv.activity_id
  join public.learning_stages ls on ls.id = act.learning_stage_id
  left join public.cases k on k.learning_unit_id = ls.learning_unit_id
  left join public.case_sources cs on cs.case_id = k.id and cs.source_id = sv.source_id
  union all
  select p.pseudonym,
    research.group_label(c.research_group) as research_group,
    ac.class_id, v.activity_id, ac.syntax_phase,
    v.subject_kind, v.subject_id,
    false as is_required,
    v.outcome::text as result,
    null::boolean, null::boolean, null::boolean, null::boolean, null::boolean, null::boolean,
    v.created_at as verified_at
  from research.participants p
  join public.consent_records cr on cr.id = p.consent_record_id and cr.status = 'granted'
  join public.verifications v on v.student_id = p.profile_id
  join research.v_activity_class ac on ac.activity_id = v.activity_id
  join public.classes c on c.id = ac.class_id;

create function public.export_ai_usage()
returns table (pseudonym text, research_group text, class_id uuid, function public.ai_function,
  status public.ai_interaction_status, interaction_count bigint, suggestion_count bigint,
  accepted_count bigint, reported_count bigint)
language sql stable security definer
set search_path = research, public, pg_catalog
as $$
  select v.pseudonym, v.research_group, v.class_id, v.function, v.status,
    v.interaction_count, v.suggestion_count, v.accepted_count, v.reported_count
  from research.v_ai_usage v;
$$;

create function public.export_attempt_metrics()
returns table (pseudonym text, research_group text, class_id uuid, activity_id uuid,
  syntax_phase smallint, attempt_submitted_at timestamptz, revision_count bigint,
  first_revision_at timestamptz)
language sql stable security definer
set search_path = research, public, pg_catalog
as $$
  select v.pseudonym, v.research_group, v.class_id, v.activity_id, v.syntax_phase,
    v.attempt_submitted_at, v.revision_count, v.first_revision_at
  from research.v_attempt_metrics v;
$$;

create function public.export_ct_scores()
returns table (pseudonym text, research_group text, class_id uuid, dimension public.ct_dimension,
  score numeric, measurement_source text, measured_at timestamptz)
language sql stable security definer
set search_path = research, public, pg_catalog
as $$
  select v.pseudonym, v.research_group, v.class_id, v.dimension, v.score,
    v.measurement_source, v.measured_at
  from research.v_ct_scores v;
$$;

create function public.export_verification()
returns table (pseudonym text, research_group text, class_id uuid, activity_id uuid,
  syntax_phase smallint, subject_kind text, subject_id uuid, is_required boolean, result text,
  credibility boolean, relevance boolean, sufficiency boolean, traceability boolean,
  consistency boolean, bias boolean, verified_at timestamptz)
language sql stable security definer
set search_path = research, public, pg_catalog
as $$
  select v.pseudonym, v.research_group, v.class_id, v.activity_id, v.syntax_phase,
    v.subject_kind, v.subject_id, v.is_required, v.result, v.credibility, v.relevance,
    v.sufficiency, v.traceability, v.consistency, v.bias, v.verified_at
  from research.v_verification v;
$$;

revoke execute on function public.export_ai_usage() from public, anon, authenticated;
revoke execute on function public.export_attempt_metrics() from public, anon, authenticated;
revoke execute on function public.export_ct_scores() from public, anon, authenticated;
revoke execute on function public.export_verification() from public, anon, authenticated;
grant execute on function public.export_ai_usage() to service_role;
grant execute on function public.export_attempt_metrics() to service_role;
grant execute on function public.export_ct_scores() to service_role;
grant execute on function public.export_verification() to service_role;
