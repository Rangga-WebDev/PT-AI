-- Always-available operational feedback, NOT scientifically validated Instrument 2
-- or expert sheets A-E. No respondents, answers, scores, identities, or CT changes.
alter table public.student_research_forms
  add column system_key text,
  alter column created_by drop not null,
  add constraint student_research_forms_system_key_check
    check (system_key is null or system_key = 'student-platform-feedback-v1'),
  add constraint student_research_forms_creator_check
    check ((system_key is null and created_by is not null)
      or (system_key is not null and created_by is null));

create unique index student_research_forms_system_key_idx
  on public.student_research_forms (organization_id, system_key)
  where system_key is not null;

comment on column public.student_research_forms.system_key is
  'Immutable built-in operational template identifier; NULL means an administrator-authored custom form. Not a scientific validation claim.';
comment on column public.student_research_forms.created_by is
  'Actual authenticated creator for custom forms; NULL only for the system-provisioned operational questionnaire.';

-- One canonical definition shared by provisioning and insertion validation.
-- No caller-supplied template, author, answers, or favorable defaults.
create function public.student_research_builtin_definition()
returns jsonb language sql immutable set search_path = '' as $$
  select jsonb_build_object(
    'title', 'Angket pengalaman mahasiswa PINTARA',
    'instructions', 'Angket operasional bawaan, bukan Instrumen 2 yang telah tervalidasi ilmiah dan bukan lembar ahli A–E. Setiap akun mahasiswa dapat mengisi tanpa persetujuan dosen dan tanpa bergabung kelas. Isi berdasarkan pengalaman sendiri; belum mencoba = jangan beri nilai, pilih Tidak menjawab. Skala 1 sangat tidak setuju,2 tidak setuju,3 setuju,4 sangat setuju. Jawaban tidak memengaruhi nilai akademik.',
    'questions', '[
      {"id":"q1","type":"text","required":true,"text":"Fitur PINTARA apa yang sudah Anda gunakan? Jika belum, tulis “Belum menggunakan”."},
      {"id":"q2","type":"rating","required":false,"text":"Petunjuk penggunaan PINTARA mudah saya pahami."},
      {"id":"q3","type":"rating","required":false,"text":"Saya mudah menemukan materi dan tugas pada menu PINTARA."},
      {"id":"q4","type":"rating","required":false,"text":"Materi yang saya akses dapat dibaca dengan jelas."},
      {"id":"q5","type":"rating","required":false,"text":"Petunjuk pengerjaan tugas membantu saya memahami apa yang harus dikerjakan."},
      {"id":"q6","type":"rating","required":false,"text":"Proses menyimpan dan mengumpulkan jawaban mudah saya lakukan."},
      {"id":"q7","type":"rating","required":false,"text":"Informasi status pengumpulan dan nilai mudah saya pahami."},
      {"id":"q8","type":"rating","required":false,"text":"Bantuan agen mendorong saya memeriksa alasan dan bukti, bukan hanya menyalin jawaban."},
      {"id":"q9","type":"text","required":false,"text":"Kendala apa yang Anda alami saat menggunakan PINTARA?"},
      {"id":"q10","type":"text","required":false,"text":"Apa saran perbaikan Anda untuk PINTARA?"}
    ]'::jsonb
  );
$$;

-- Alphabetically before student_research_form_integrity: reject attempts to
-- change a built-in version instead of letting the original trigger normalize it.
-- Keep the original draft-first/publication and all custom-form protections.
create function public.student_research_builtin_integrity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'UPDATE' then
    if new.system_key is distinct from old.system_key then
      raise exception 'Identitas formulir bawaan terkunci.' using errcode = '23514';
    end if;
    if old.system_key is not null then
      if (new.title, new.instructions, new.questions, new.version, new.created_by, new.published_at)
        is distinct from
        (old.title, old.instructions, old.questions, old.version, old.created_by, old.published_at) then
        raise exception 'Definisi dan versi angket bawaan terkunci.' using errcode = '23514';
      end if;
      if new.status is distinct from 'published' then
        raise exception 'Angket bawaan harus selalu dipublikasikan.' using errcode = '23514';
      end if;
    end if;
  elsif new.system_key is not null then
    if new.system_key <> 'student-platform-feedback-v1' or new.created_by is not null
      or new.version is distinct from 1
      or jsonb_build_object('title', new.title, 'instructions', new.instructions, 'questions', new.questions)
        is distinct from public.student_research_builtin_definition() then
      raise exception 'Definisi angket bawaan harus sesuai templat sistem.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
create trigger student_research_builtin_integrity before insert or update
  on public.student_research_forms for each row
  execute function public.student_research_builtin_integrity();

-- Draft insertion and publication occur in the same transaction. Even a
-- privileged insertion cannot commit an unpublished built-in. Check the stored
-- row at transaction end, not the initial INSERT event's draft NEW record.
create function public.student_research_builtin_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.student_research_forms
    where id = new.id and system_key is not null
      and (status <> 'published' or published_at is null)) then
    raise exception 'Angket bawaan harus selalu dipublikasikan.' using errcode = '23514';
  end if;
  return null;
end;
$$;
create constraint trigger student_research_builtin_published
  after insert or update on public.student_research_forms
  deferrable initially deferred for each row when (new.system_key is not null)
  execute function public.student_research_builtin_published();

-- INTERNAL ONLY. Never grant this arbitrary-tenant entry point to API callers.
-- The unique partial index serializes concurrent provisioning; a losing insert
-- is a no-op, never an overwrite of the existing definition or publication date.
create function public.student_research_provision_builtin(p_organization_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_definition jsonb; v_id uuid;
begin
  if not exists (select 1 from public.organizations where id = p_organization_id and is_active) then
    return;
  end if;
  v_definition := public.student_research_builtin_definition();
  insert into public.student_research_forms
    (organization_id, system_key, title, instructions, questions, created_by)
  values (p_organization_id, 'student-platform-feedback-v1', v_definition->>'title',
    v_definition->>'instructions', v_definition->'questions', null)
  on conflict (organization_id, system_key) where system_key is not null do nothing
  returning id into v_id;
  if v_id is not null then
    update public.student_research_forms set status = 'published' where id = v_id;
  end if;
end;
$$;

create function public.student_research_provision_organization()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.is_active and (tg_op = 'INSERT' or not old.is_active) then
    perform public.student_research_provision_builtin(new.id);
  end if;
  return new;
end;
$$;

revoke all on function public.student_research_builtin_definition() from public, anon, authenticated;
revoke all on function public.student_research_builtin_integrity() from public, anon, authenticated;
revoke all on function public.student_research_builtin_published() from public, anon, authenticated;
revoke all on function public.student_research_provision_builtin(uuid) from public, anon, authenticated;
revoke all on function public.student_research_provision_organization() from public, anon, authenticated;

create trigger student_research_provision_organization
  after insert or update of is_active on public.organizations for each row
  execute function public.student_research_provision_organization();

-- No GET-side writes, enrollment, lecturer approval, or administrator publication.
do $$
begin
  perform public.student_research_provision_builtin(id) from public.organizations where is_active;
end;
$$;