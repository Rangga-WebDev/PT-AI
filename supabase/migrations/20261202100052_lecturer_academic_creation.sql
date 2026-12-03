-- 0052 — Layanan mandiri akademik dosen. Tidak memberi peran/hak tulis admin.
-- Seluruh identitas pelaku dan institusi berasal dari sesi, bukan parameter.
create or replace function public.lecturer_academic_organization()
returns uuid
language sql stable security definer
set search_path = pg_catalog, public
as $$
  select p.organization_id
  from public.profiles p
  join auth.users u on u.id = p.id
  join public.organizations o on o.id = p.organization_id and o.is_active
  where p.id = auth.uid() and p.is_active
    and coalesce(u.raw_app_meta_data ->> 'must_change_password', 'false') <> 'true'
    and exists (
      select 1 from public.role_assignments ra
      join public.roles r on r.id = ra.role_id
      where ra.profile_id = p.id and ra.organization_id = p.organization_id
        and ra.revoked_at is null and r.key = 'lecturer'
    );
$$;

-- Pembantu internal: juga validasi pemanggilan REST/RPC tanpa Server Action.
create function public.validate_lecturer_academic_identity(p_name text, p_code text)
returns void language plpgsql immutable
set search_path = pg_catalog, public
as $$
begin
  if p_name is null or length(btrim(p_name)) not between 1 and 200
    or p_code is null or length(btrim(p_code)) not between 1 and 32
    or btrim(p_code) !~ '^[A-Za-z0-9._-]+$' then
    raise exception 'invalid_academic_identity' using errcode = '22023';
  end if;
end;
$$;

create function public.create_lecturer_faculty(p_name text, p_code text)
returns uuid language plpgsql volatile security definer
set search_path = pg_catalog, public
as $$
declare
  v_org uuid := public.lecturer_academic_organization();
  v_id uuid;
begin
  if v_org is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public.validate_lecturer_academic_identity(p_name, p_code);
  insert into public.faculties (organization_id, name, code)
  values (v_org, btrim(p_name), btrim(p_code)) returning id into v_id;
  insert into public.audit_logs (actor_id, actor_role, action, subject_table, subject_id)
  values (auth.uid(), 'lecturer', 'academic_created', 'faculties', v_id);
  return v_id;
end;
$$;

create function public.create_lecturer_study_program(
  p_faculty_id uuid, p_name text, p_code text, p_degree_level text
)
returns uuid language plpgsql volatile security definer
set search_path = pg_catalog, public
as $$
declare
  v_org uuid := public.lecturer_academic_organization();
  v_id uuid;
begin
  if v_org is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public.validate_lecturer_academic_identity(p_name, p_code);
  if p_degree_level is null or p_degree_level not in ('d3', 's1', 's2', 's3') then
    raise exception 'invalid_degree_level' using errcode = '22023';
  end if;
  perform 1 from public.faculties f
  where f.id = p_faculty_id and f.organization_id = v_org for share;
  if not found then raise exception 'faculty_not_found' using errcode = 'P0002'; end if;
  insert into public.study_programs (faculty_id, name, code, degree_level)
  values (p_faculty_id, btrim(p_name), btrim(p_code), p_degree_level) returning id into v_id;
  insert into public.audit_logs (actor_id, actor_role, action, subject_table, subject_id)
  values (auth.uid(), 'lecturer', 'academic_created', 'study_programs', v_id);
  return v_id;
end;
$$;

create function public.create_lecturer_academic_period(
  p_name text, p_code text, p_start_date date, p_end_date date, p_is_active boolean default false
)
returns uuid language plpgsql volatile security definer
set search_path = pg_catalog, public
as $$
declare
  v_org uuid := public.lecturer_academic_organization();
  v_id uuid;
begin
  if v_org is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public.validate_lecturer_academic_identity(p_name, p_code);
  if p_start_date is null or p_end_date is null or p_end_date <= p_start_date then
    raise exception 'invalid_period_dates' using errcode = '22023';
  end if;
  insert into public.academic_periods (organization_id, name, code, start_date, end_date, is_active)
  values (v_org, btrim(p_name), btrim(p_code), p_start_date, p_end_date, coalesce(p_is_active, false))
  returning id into v_id;
  insert into public.audit_logs (actor_id, actor_role, action, subject_table, subject_id)
  values (auth.uid(), 'lecturer', 'academic_created', 'academic_periods', v_id);
  return v_id;
end;
$$;

create function public.create_lecturer_course(
  p_study_program_id uuid, p_name text, p_code text, p_credits smallint, p_description text default null
)
returns uuid language plpgsql volatile security definer
set search_path = pg_catalog, public
as $$
declare
  v_org uuid := public.lecturer_academic_organization();
  v_id uuid;
begin
  if v_org is null then raise exception 'forbidden' using errcode = '42501'; end if;
  perform public.validate_lecturer_academic_identity(p_name, p_code);
  if p_credits is null or p_credits not between 1 and 8 or length(p_description) > 2000 then
    raise exception 'invalid_course_details' using errcode = '22023';
  end if;
  perform 1 from public.study_programs sp
  join public.faculties f on f.id = sp.faculty_id
  where sp.id = p_study_program_id and f.organization_id = v_org for share of sp, f;
  if not found then raise exception 'program_not_found' using errcode = 'P0002'; end if;
  insert into public.courses (organization_id, study_program_id, name, code, credits, description, created_by)
  values (v_org, p_study_program_id, btrim(p_name), btrim(p_code), p_credits, btrim(p_description), auth.uid())
  returning id into v_id;
  insert into public.audit_logs (actor_id, actor_role, action, subject_table, subject_id)
  values (auth.uid(), 'lecturer', 'academic_created', 'courses', v_id);
  return v_id;
end;
$$;

-- Memperkuat RPC 0030, bukan jalur kedua. Tidak menerima class_id, lecturer_id,
-- organization_id, created_by, status, ataupun role_in_class dari pemanggil.
create or replace function public.create_lecturer_class(
  p_course_id uuid, p_academic_period_id uuid, p_code text, p_capacity smallint default null
)
returns uuid language plpgsql volatile security definer
set search_path = pg_catalog, public
as $$
declare
  v_actor uuid := auth.uid();
  v_org uuid := public.lecturer_academic_organization();
  v_course_name text;
  v_code text := btrim(p_code);
  v_class uuid;
begin
  if v_actor is null or v_org is null then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if v_code is null or length(v_code) not between 1 and 32 or v_code !~ '^[A-Za-z0-9._-]+$' then
    raise exception 'invalid_code' using errcode = '22023';
  end if;
  if p_capacity is not null and p_capacity not between 1 and 500 then
    raise exception 'invalid_capacity' using errcode = '22023';
  end if;
  select c.name into v_course_name from public.courses c
  join public.study_programs sp on sp.id = c.study_program_id
  join public.faculties f on f.id = sp.faculty_id
  where c.id = p_course_id and c.deleted_at is null
    and c.organization_id = v_org and f.organization_id = v_org
  for share of c, sp, f;
  if not found then raise exception 'course_not_found' using errcode = 'P0002'; end if;
  perform 1 from public.academic_periods ap
  where ap.id = p_academic_period_id and ap.organization_id = v_org for share;
  if not found then raise exception 'period_not_found' using errcode = 'P0002'; end if;

  -- join_code memakai default acak unik dari 0036, bukan kode dari formulir.
  insert into public.classes (course_id, academic_period_id, code, name, capacity, created_by, status)
  values (p_course_id, p_academic_period_id, v_code, v_course_name || ' ' || v_code, p_capacity, v_actor, 'draft')
  returning id into v_class;
  insert into public.class_lecturers (class_id, lecturer_id, role_in_class, assigned_by)
  values (v_class, v_actor, 'coordinator', v_actor);
  insert into public.audit_logs (actor_id, actor_role, action, subject_table, subject_id, after)
  values (v_actor, 'lecturer', 'class_created', 'classes', v_class,
    jsonb_build_object('courseId', p_course_id, 'academicPeriodId', p_academic_period_id, 'code', v_code));
  return v_class;
end;
$$;

-- WITH CHECK harus memeriksa FK pada baris BARU, bukan organisasi lewat id
-- kelas lama. Perubahan status/nama/konten yang sah tetap diperbolehkan.
drop policy classes_lecturer_update on public.classes;
create policy classes_lecturer_update on public.classes
  for update to authenticated
  using (
    public.is_lecturer_of_class(id)
    and public.organization_of_course(course_id) = public.lecturer_academic_organization()
  )
  with check (
    public.is_lecturer_of_class(id)
    and exists (
      select 1 from public.courses c
      join public.study_programs sp on sp.id = c.study_program_id
      join public.faculties f on f.id = sp.faculty_id
      join public.academic_periods ap on ap.id = classes.academic_period_id
      where c.id = classes.course_id and c.deleted_at is null
        and c.organization_id = public.lecturer_academic_organization()
        and f.organization_id = c.organization_id and ap.organization_id = c.organization_id
    )
  );

revoke all on function public.validate_lecturer_academic_identity(text, text) from public, anon, authenticated;
revoke all on function public.lecturer_academic_organization() from public, anon, authenticated;
revoke all on function public.create_lecturer_faculty(text, text) from public, anon, authenticated;
revoke all on function public.create_lecturer_study_program(uuid, text, text, text) from public, anon, authenticated;
revoke all on function public.create_lecturer_academic_period(text, text, date, date, boolean) from public, anon, authenticated;
revoke all on function public.create_lecturer_course(uuid, text, text, smallint, text) from public, anon, authenticated;
revoke all on function public.create_lecturer_class(uuid, uuid, text, smallint) from public, anon, authenticated;
grant execute on function public.lecturer_academic_organization() to authenticated;
grant execute on function public.create_lecturer_faculty(text, text) to authenticated;
grant execute on function public.create_lecturer_study_program(uuid, text, text, text) to authenticated;
grant execute on function public.create_lecturer_academic_period(text, text, date, date, boolean) to authenticated;
grant execute on function public.create_lecturer_course(uuid, text, text, smallint, text) to authenticated;
grant execute on function public.create_lecturer_class(uuid, uuid, text, smallint) to authenticated;