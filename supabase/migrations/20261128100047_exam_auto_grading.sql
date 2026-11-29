-- Agen pemeriksa: nilai uraian otomatis dan umpan baliknya; dosen dapat menimpa.
alter table public.exam_attempts
  add column if not exists essay_feedback jsonb not null default '{}'::jsonb
    check (jsonb_typeof(essay_feedback) = 'object'),
  add column if not exists graded_by text check (graded_by in ('agen', 'dosen')),
  add column if not exists graded_at timestamptz;
