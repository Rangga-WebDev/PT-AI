-- 0041 — Validasi ahli (Instrumen 3).
--
-- Satu baris = satu lembar validasi (A–E) yang diisi satu validator.
-- Skor butir disimpan sebagai objek jsonb {kode_butir: 1..4}; daftar butir
-- tetap berada di kode aplikasi (src/lib/research/expert-validation.ts)
-- karena merupakan isi instrumen, bukan data. Koefisien Aiken, Gregory, dan
-- rerata dihitung saat dibaca sehingga tidak ada nilai turunan yang basi.
-- Hanya administrator (peneliti) organisasi yang dapat membaca dan menulis.

create table public.expert_validations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null references public.organizations (id) on delete cascade,
  sheet text not null check (sheet in ('A', 'B', 'C', 'D', 'E')),
  validator_name text not null check (char_length(btrim(validator_name)) between 3 and 200),
  expertise text not null check (char_length(expertise) <= 200),
  institution text not null check (char_length(institution) <= 300),
  validated_on date not null,
  scores jsonb not null check (jsonb_typeof(scores) = 'object'),
  suggestions text not null default '' check (char_length(suggestions) <= 5000),
  conclusion text not null check (
    conclusion in ('no_revision', 'minor_revision', 'major_revision', 'not_usable')
  ),
  created_by uuid not null references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now()
);

create index idx_expert_validations_org_sheet
  on public.expert_validations (organization_id, sheet, created_at);

alter table public.expert_validations enable row level security;

create policy expert_validations_admin on public.expert_validations
  for all to authenticated
  using (public.is_admin() and organization_id = public.current_organization_id())
  with check (
    public.is_admin()
    and organization_id = public.current_organization_id()
    and created_by = auth.uid()
  );
