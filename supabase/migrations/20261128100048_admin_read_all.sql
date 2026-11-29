-- Admin dapat MEMBACA seluruh data pembelajaran di organisasinya (hanya baca).
-- Penulisan tetap mengikuti kebijakan yang ada (dosen/mahasiswa pemilik).
do $$
declare
  t record;
  cond text;
begin
  for t in
    select c.relname as name
    from pg_class c
    join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'public'
      and c.relkind = 'r'
      and c.relrowsecurity
      and c.relname not in ('rate_limit_counters', 'registration_rate_limits')
  loop
    if exists (select 1 from information_schema.columns
               where table_schema = 'public' and table_name = t.name and column_name = 'organization_id') then
      cond := 'public.is_admin_of_organization(organization_id)';
    elsif exists (select 1 from information_schema.columns
                  where table_schema = 'public' and table_name = t.name and column_name = 'class_id') then
      cond := 'public.is_admin_of_organization(public.organization_of_class(class_id))';
    else
      cond := 'public.is_admin()';
    end if;
    execute format('drop policy if exists admin_read_all on public.%I', t.name);
    execute format('create policy admin_read_all on public.%I for select to authenticated using (%s)', t.name, cond);
  end loop;
end;
$$;
