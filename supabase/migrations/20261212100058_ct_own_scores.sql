-- 0058 — Mahasiswa melihat skor tes berpikir kritis miliknya sendiri.
-- Hanya skor penilai 1 (primer) pada lembar yang sudah dikumpulkan; identitas
-- penilai dan skor penilai 2 tidak diperlihatkan.

create or replace function public.ct_own_scores()
returns table (sheet_code text, test_set text, rater_name text, marks jsonb, scored_at timestamptz)
language sql stable security definer
set search_path = public, pg_catalog
as $$
  select r.sheet_code, r.test_set, s.rater_name, s.marks, s.updated_at
  from public.ct_respondents r
  join public.ct_test_scores s
    on s.organization_id = r.organization_id
   and s.test_set = r.test_set
   and upper(s.sheet_code) = upper(r.sheet_code)
   and s.rater_no = 1
  where r.student_id = auth.uid()
    and r.submitted_at is not null
  order by r.test_set;
$$;

revoke execute on function public.ct_own_scores() from public, anon;
grant execute on function public.ct_own_scores() to authenticated;
