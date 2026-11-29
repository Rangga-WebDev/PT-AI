-- Agen soal mandiri: asal soal disimpan pada kunci jawaban (tidak terlihat
-- mahasiswa) dan keputusan dosen dicatat sebagai bahan belajar agen.

alter table public.exam_answer_keys
  add column if not exists generator text,
  add column if not exists generator_meta jsonb;

create table if not exists public.exam_agent_feedback (
  id uuid primary key default gen_random_uuid(),
  class_id uuid not null references public.classes (id) on delete cascade,
  pattern text not null,
  term text,
  signal smallint not null check (signal between -5 and 5),
  created_by uuid not null default auth.uid() references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index if not exists exam_agent_feedback_class_idx on public.exam_agent_feedback (class_id);

alter table public.exam_agent_feedback enable row level security;

create policy exam_agent_feedback_lecturer on public.exam_agent_feedback
  for all to authenticated
  using (public.is_lecturer_of_class(class_id))
  with check (public.is_lecturer_of_class(class_id) and created_by = auth.uid());
