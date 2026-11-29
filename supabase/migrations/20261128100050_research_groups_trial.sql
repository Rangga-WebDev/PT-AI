-- Kelompok penelitian kelas (eksperimen, kontrol, uji coba terbatas) dan mode
-- uji coba instrumen: Perangkat A dan B diberikan kepada kelompok yang sama
-- dengan urutan dipertukarkan pada separuh peserta (Instrumen 1, Bagian D/J).

alter type public.research_group add value if not exists 'limited_trial';

alter table public.ct_test_status drop constraint if exists ct_test_status_open_set_check;
alter table public.ct_test_status
  add constraint ct_test_status_open_set_check check (open_set in ('A', 'B', 'AB'));

create or replace function public.ct_start(p_class_id uuid)
returns public.ct_respondents
language plpgsql security definer
set search_path = public, pg_catalog
as $$
declare
  v_org uuid := public.current_organization_id();
  v_open text;
  v_set text;
  v_first text;
  v_second text;
  v_group text;
  v_row public.ct_respondents;
begin
  if not public.is_enrolled_in_class(p_class_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select open_set into v_open from public.ct_test_status where organization_id = v_org;
  if v_open is null then
    raise exception 'not_open';
  end if;
  select case research_group::text
           when 'experiment' then 'eksperimen'
           when 'control' then 'kontrol'
           when 'limited_trial' then 'uji coba'
           else null end
    into v_group from public.classes where id = p_class_id;

  if v_open = 'AB' then
    -- Urutan A-B atau B-A ditentukan tetap per mahasiswa (separuh-separuh).
    if abs(hashtext(auth.uid()::text)) % 2 = 0 then
      v_first := 'A'; v_second := 'B';
    else
      v_first := 'B'; v_second := 'A';
    end if;
    v_group := coalesce(v_group, 'uji coba');
    select * into v_row from public.ct_respondents
    where organization_id = v_org and student_id = auth.uid() and test_set = v_first;
    if not found then
      v_set := v_first;
    elsif v_row.submitted_at is null then
      return v_row;
    else
      select * into v_row from public.ct_respondents
      where organization_id = v_org and student_id = auth.uid() and test_set = v_second;
      if found then
        return v_row;
      end if;
      v_set := v_second;
    end if;
  else
    v_set := v_open;
    select * into v_row from public.ct_respondents
    where organization_id = v_org and student_id = auth.uid() and test_set = v_set;
    if found then
      return v_row;
    end if;
  end if;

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

revoke execute on function public.ct_start(uuid) from public, anon;
grant execute on function public.ct_start(uuid) to authenticated;
