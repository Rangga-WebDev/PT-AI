-- 0043 — Penyekoran Instrumen 1 (tes berpikir kritis pratest/pascates).
--
-- Satu baris = satu lembar jawaban berkode yang disekor satu penilai.
-- Unsur U1–U4 per butir disimpan apa adanya (jsonb) supaya skor, kode K,
-- Kappa, dan ICC selalu dihitung ulang dari data mentah dan tidak basi.
-- Hanya administrator (peneliti) organisasi yang dapat membaca dan menulis.

create table public.ct_test_scores (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  test_set text not null check (test_set in ('A', 'B')),
  study_group text not null check (study_group in ('eksperimen', 'kontrol', 'uji coba')),
  sheet_code text not null check (sheet_code ~ '^[A-Za-z0-9._-]{1,40}$'),
  rater_no smallint not null check (rater_no in (1, 2)),
  rater_name text not null check (char_length(btrim(rater_name)) between 2 and 120),
  marks jsonb not null check (jsonb_typeof(marks) = 'object'),
  note text not null default '' check (char_length(note) <= 2000),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (organization_id, test_set, sheet_code, rater_no)
);

create index idx_ct_test_scores_org_set on public.ct_test_scores (organization_id, test_set, sheet_code);

alter table public.ct_test_scores enable row level security;

create policy ct_test_scores_admin on public.ct_test_scores
  for all to authenticated
  using (public.is_admin() and organization_id = public.current_organization_id())
  with check (
    public.is_admin()
    and organization_id = public.current_organization_id()
    and created_by = auth.uid()
  );
