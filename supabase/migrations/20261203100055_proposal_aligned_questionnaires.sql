-- Additive upgrade of 0054 (which may already be applied). Exact proposal
-- transcription, not an empirical validation claim. No response/score seeds,
-- CT scheduling, expert A-E, RPS, enrollment, or lecturer-approval changes.
-- 0054 may be run in the same release transaction. Finish its deferred
-- publication checks before ALTER TABLE; restore deferred mode for provisioning.
set constraints public.student_research_builtin_published immediate;
set constraints public.student_research_builtin_published deferred;
-- Two-phase rollout: deploy schema before the UI that understands 1-5 scales,
-- then activate only after that application release is ready (migration 0056).
-- This is a release gate, not a lecturer/administrator gate for each respondent.
create schema if not exists ops;
create table ops.proposal_questionnaire_release (
  singleton boolean primary key default true check (singleton),
  enabled boolean not null default false
);
insert into ops.proposal_questionnaire_release(singleton, enabled) values (true, false);
revoke all on ops.proposal_questionnaire_release from public, anon, authenticated;

alter table public.student_research_forms
  add column audience text not null default 'student'
    check (audience in ('student', 'lecturer')),
  add column source_metadata jsonb,
  drop constraint student_research_forms_system_key_check,
  add constraint student_research_forms_system_key_check check (system_key is null or system_key in (
    'student-platform-feedback-v1', 'proposal-student-needs-v1',
    'proposal-student-response-v1', 'proposal-lecturer-response-v1')),
  add constraint student_research_forms_custom_source_check check (
    system_key is not null or (audience = 'student' and source_metadata is null));

comment on column public.student_research_forms.source_metadata is
  'Immutable proposal provenance for system templates; NULL for custom and historical operational forms. Transcription is not empirical validation.';
comment on column public.student_research_forms.audience is
  'Required authenticated respondent role, independent of enrollment or approval. Never supplied by a respondent.';
comment on column public.student_research_forms.created_by is
  'Authenticated creator for custom forms; NULL only for system-provisioned forms.';

-- Keep the no-argument 0054 definition unchanged for historical verification.
-- This overload contains the exact definitions/metadata from
-- src/lib/research/proposal-questionnaires.ts and questionnaire-source.ts.
create function public.student_research_builtin_definition(p_system_key text)
returns jsonb language sql immutable set search_path = '' as $$
  select definition from jsonb_array_elements($proposal$[
    {
      "system_key":"proposal-student-needs-v1","audience":"student",
      "title":"Angket Analisis Kebutuhan Mahasiswa",
      "instructions":"Lampiran 11 · Tahap analisis kebutuhan, bukan penilaian kepraktisan setelah penggunaan. Semua mahasiswa aktif dapat mengisi, termasuk yang belum memakai PINTARA dan belum bergabung kelas; tidak perlu persetujuan dosen. Skala: 1 = sangat tidak setuju, 2 = tidak setuju, 3 = ragu-ragu, 4 = setuju, 5 = sangat setuju. Tidak ada pilihan yang terisi otomatis. Jawaban ini bukan nilai akademik. Penamaan kategori tengah mengikuti skala Likert pada Lampiran 9; Lampiran 11 menyebut batas 1 dan 5. Keikutsertaan bersifat sukarela. Anda dapat menolak atau menarik persetujuan tanpa akibat terhadap nilai atau kedudukan akademik. Admin institusi dapat melihat identitas untuk administrasi; gunakan ekspor tersamar untuk berkas analisis. Isi sesuai keadaan sendiri, bukan untuk mengejar penilaian positif. Butir ditranskripsikan dari REVISI PROPOSAL GUSTAF SETELAH SEMPRO (2).docx. Kesesuaian dengan naskah tidak membuktikan validitas atau reliabilitas empiris instrumen.",
      "source_metadata":{"document":"REVISI PROPOSAL GUSTAF SETELAH SEMPRO (2).docx","sha256":"e150b41d84070060aca13beb01c69a64527b74c54ce30896a93410c2983afbd0","appendix":"11","table":"T035","paragraphRange":"P2138–P2219","purpose":"student_needs","phase":"analysis","ratedItems":10,"ratingMax":5,"validationStatus":"transcribed_from_proposal_not_empirical_validation"},
      "questions":[
        {"id":"q1","text":"Saya membutuhkan materi yang disajikan secara bertahap dari yang sederhana menuju yang kompleks.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2149","sourceItem":1},
        {"id":"q2","text":"Saya membutuhkan pembelajaran yang dapat menyesuaikan dengan kecepatan belajar saya.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2156","sourceItem":2},
        {"id":"q3","text":"Saya membutuhkan umpan balik yang dapat saya terima segera setelah mengerjakan tugas.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2163","sourceItem":3},
        {"id":"q4","text":"Saya membutuhkan umpan balik yang menjelaskan alasan, bukan sekadar menyatakan benar atau salah.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2170","sourceItem":4},
        {"id":"q5","text":"Saya membutuhkan latihan menganalisis isu kebangsaan berdasarkan data dan bukti.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2177","sourceItem":5},
        {"id":"q6","text":"Saya membutuhkan latihan menilai kesahihan informasi yang beredar di media sosial.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2184","sourceItem":6},
        {"id":"q7","text":"Saya membutuhkan ruang diskusi untuk menguji argumen bersama teman sekelas.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2191","sourceItem":7},
        {"id":"q8","text":"Saya membutuhkan panduan penggunaan kecerdasan artifisial secara bertanggung jawab dalam perkuliahan.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2198","sourceItem":8},
        {"id":"q9","text":"Saya memiliki perangkat dan akses internet yang memadai untuk pembelajaran daring.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2205","sourceItem":9},
        {"id":"q10","text":"Saya bersedia mengikuti pembelajaran yang menuntut verifikasi atas setiap informasi yang saya gunakan.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2212","sourceItem":10}
      ]
    },
    {
      "system_key":"proposal-student-response-v1","audience":"student",
      "title":"Angket Respons Mahasiswa",
      "instructions":"Lampiran 9 · Tahap implementasi, diisi berdasarkan pengalaman setelah mengikuti pembelajaran dengan model. Angket tersedia untuk setiap mahasiswa aktif tanpa persetujuan dosen atau syarat keanggotaan kelas. Bila belum menggunakan model, isi Angket Analisis Kebutuhan terlebih dahulu; jangan mengarang pengalaman atau memilih nilai untuk fitur yang belum dicoba. Skala: 1 = sangat tidak setuju, 2 = tidak setuju, 3 = ragu-ragu, 4 = setuju, 5 = sangat setuju. Tidak ada pilihan yang terisi otomatis. Jawaban ini bukan nilai akademik. Butir 1–4: kognitif; 5–7: afektif; 8–10: konatif. Saran tidak diberi skor. Keikutsertaan bersifat sukarela. Anda dapat menolak atau menarik persetujuan tanpa akibat terhadap nilai atau kedudukan akademik. Admin institusi dapat melihat identitas untuk administrasi; gunakan ekspor tersamar untuk berkas analisis. Isi sesuai keadaan sendiri, bukan untuk mengejar penilaian positif. Butir ditranskripsikan dari REVISI PROPOSAL GUSTAF SETELAH SEMPRO (2).docx. Kesesuaian dengan naskah tidak membuktikan validitas atau reliabilitas empiris instrumen.",
      "source_metadata":{"document":"REVISI PROPOSAL GUSTAF SETELAH SEMPRO (2).docx","sha256":"e150b41d84070060aca13beb01c69a64527b74c54ce30896a93410c2983afbd0","appendix":"9","table":"T034","paragraphRange":"P2030–P2122","purpose":"student_response","phase":"implementation","ratedItems":10,"ratingMax":5,"validationStatus":"transcribed_from_proposal_not_empirical_validation"},
      "questions":[
        {"id":"q1","text":"Materi disajikan bertahap sehingga saya mudah mengikutinya.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2042","sourceItem":1,"indicator":"Kognitif"},
        {"id":"q2","text":"Umpan balik yang saya terima menjelaskan letak kekeliruan penalaran saya.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2050","sourceItem":2,"indicator":"Kognitif"},
        {"id":"q3","text":"Saya dapat belajar sesuai kecepatan saya sendiri.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2058","sourceItem":3,"indicator":"Kognitif"},
        {"id":"q4","text":"Kasus kewarganegaraan yang disajikan sesuai dengan persoalan nyata.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2066","sourceItem":4,"indicator":"Kognitif"},
        {"id":"q5","text":"Saya merasa tertarik mengikuti pembelajaran dengan model ini.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2074","sourceItem":5,"indicator":"Afektif"},
        {"id":"q6","text":"Saya merasa lebih percaya diri menilai kesahihan informasi kebangsaan.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2082","sourceItem":6,"indicator":"Afektif"},
        {"id":"q7","text":"Saya tidak merasa tertekan ketika jawaban saya dinyatakan belum tepat.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2090","sourceItem":7,"indicator":"Afektif"},
        {"id":"q8","text":"Saya terbiasa memeriksa kembali keluaran kecerdasan artifisial sebelum menggunakannya.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2098","sourceItem":8,"indicator":"Konatif"},
        {"id":"q9","text":"Saya terdorong mencari bukti tambahan sebelum menyimpulkan suatu isu.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2106","sourceItem":9,"indicator":"Konatif"},
        {"id":"q10","text":"Saya bersedia mengikuti pembelajaran dengan model ini pada pokok bahasan berikutnya.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2114","sourceItem":10,"indicator":"Konatif"},
        {"id":"q11","type":"text","required":false,"text":"Saran perbaikan","sourceParagraph":"P2122"}
      ]
    },
    {
      "system_key":"proposal-lecturer-response-v1","audience":"lecturer",
      "title":"Angket Respons Dosen",
      "instructions":"Lampiran 8 · Diisi dosen setelah menerapkan model pada pembelajaran. Ini respons pengguna untuk kepraktisan, bukan lembar ahli A–E dan bukan penilaian mahasiswa. Skala: 1 = sangat tidak setuju, 2 = tidak setuju, 3 = ragu-ragu, 4 = setuju, 5 = sangat setuju. Tidak ada pilihan yang terisi otomatis. Jawaban ini bukan nilai akademik. Saran tidak diberi skor. Keikutsertaan bersifat sukarela. Anda dapat menolak atau menarik persetujuan tanpa akibat terhadap nilai atau kedudukan akademik. Admin institusi dapat melihat identitas untuk administrasi; gunakan ekspor tersamar untuk berkas analisis. Isi sesuai keadaan sendiri, bukan untuk mengejar penilaian positif. Butir ditranskripsikan dari REVISI PROPOSAL GUSTAF SETELAH SEMPRO (2).docx. Kesesuaian dengan naskah tidak membuktikan validitas atau reliabilitas empiris instrumen.",
      "source_metadata":{"document":"REVISI PROPOSAL GUSTAF SETELAH SEMPRO (2).docx","sha256":"e150b41d84070060aca13beb01c69a64527b74c54ce30896a93410c2983afbd0","appendix":"8","table":"T033","paragraphRange":"P1940–P2028","purpose":"lecturer_response","phase":"implementation","ratedItems":11,"ratingMax":5,"validationStatus":"transcribed_from_proposal_not_empirical_validation"},
      "questions":[
        {"id":"q1","text":"Sintaks model mudah dipahami dan dapat saya laksanakan sesuai panduan.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P1951","sourceItem":1},
        {"id":"q2","text":"Alokasi waktu setiap fase sintaks sesuai dengan durasi perkuliahan yang tersedia.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P1958","sourceItem":2},
        {"id":"q3","text":"Perangkat lunak model mudah dioperasikan tanpa memerlukan latar belakang teknologi khusus.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P1965","sourceItem":3},
        {"id":"q4","text":"Umpan balik yang dihasilkan sistem membantu saya mengenali kesulitan mahasiswa lebih awal.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P1972","sourceItem":4},
        {"id":"q5","text":"Pembagian peran antara sistem dan dosen dalam memberikan respons sudah jelas.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P1979","sourceItem":5},
        {"id":"q6","text":"Model ini membantu saya memfasilitasi kegiatan analisis dan evaluasi argumen kewarganegaraan.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P1986","sourceItem":6},
        {"id":"q7","text":"Bahan ajar berbasis kasus sesuai dengan capaian pembelajaran mata kuliah.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P1993","sourceItem":7},
        {"id":"q8","text":"Panduan dosen memuat petunjuk yang lengkap dan tidak menimbulkan tafsir ganda.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2000","sourceItem":8},
        {"id":"q9","text":"Penilaian akhir atas mutu argumentasi mahasiswa tetap berada dalam kendali saya.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2007","sourceItem":9},
        {"id":"q10","text":"Model ini dapat saya terapkan kembali pada kelas lain tanpa pendampingan peneliti.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2014","sourceItem":10},
        {"id":"q11","text":"Saya menilai model ini layak dipergunakan pada pembelajaran Pendidikan Kewarganegaraan.","type":"rating","required":true,"ratingMax":5,"sourceParagraph":"P2021","sourceItem":11},
        {"id":"q12","type":"text","required":false,"text":"Saran perbaikan","sourceParagraph":"P2028"}
      ]
    }
  ]$proposal$::jsonb) as templates(definition)
  where definition->>'system_key' = p_system_key;
$$;

create or replace function public.student_research_validate_questions(p_questions jsonb)
returns void language plpgsql set search_path = '' as $$
declare q jsonb; seen text[] := '{}'; k text;
begin
  if p_questions is null or jsonb_typeof(p_questions) <> 'array' then
    raise exception 'Pertanyaan harus berupa daftar.' using errcode = '22023';
  end if;
  if jsonb_array_length(p_questions) not between 1 and 100 then
    raise exception 'Gunakan 1–100 pertanyaan.' using errcode = '22023';
  end if;
  for q in select value from jsonb_array_elements(p_questions) loop
    if jsonb_typeof(q) <> 'object' or jsonb_typeof(q->'id') is distinct from 'string'
       or (q->>'id') !~ '^q[1-9][0-9]{0,2}$' or (q->>'id') = any(seen)
       or jsonb_typeof(q->'text') is distinct from 'string'
       or length(btrim(q->>'text')) not between 1 and 2000
       or (q->>'text') !~ '[^[:space:]]'
       or coalesce(q->>'type', '') not in ('rating', 'text')
       or jsonb_typeof(q->'required') is distinct from 'boolean' then
      raise exception 'Definisi pertanyaan tidak valid.' using errcode = '22023';
    end if;
    -- Missing means 4, never a global upgrade of historical scales to 5.
    if q ? 'ratingMax' and (jsonb_typeof(q->'ratingMax') is distinct from 'number'
      or q->'ratingMax' not in ('4'::jsonb, '5'::jsonb)) then
      raise exception 'Batas penilaian harus 4 atau 5.' using errcode = '22023';
    end if;
    foreach k in array array['indicator', 'sourceParagraph'] loop
      if q ? k and (jsonb_typeof(q->k) is distinct from 'string'
        or length(btrim(q->>k)) not between 1 and (case when k = 'indicator' then 200 else 60 end)
        or (q->>k) !~ '[^[:space:]]') then
        raise exception 'Metadata pertanyaan tidak valid.' using errcode = '22023';
      end if;
    end loop;
    if q ? 'sourceItem' then
      if jsonb_typeof(q->'sourceItem') is distinct from 'number' then
        raise exception 'Nomor butir sumber tidak valid.' using errcode = '22023';
      end if;
      if (q->>'sourceItem')::numeric not between 1 and 100
        or trunc((q->>'sourceItem')::numeric) <> (q->>'sourceItem')::numeric then
        raise exception 'Nomor butir sumber tidak valid.' using errcode = '22023';
      end if;
    end if;
    seen := array_append(seen, q->>'id');
  end loop;
end;
$$;

create or replace function public.student_research_builtin_integrity()
returns trigger language plpgsql set search_path = '' as $$
declare v_definition jsonb;
begin
  if tg_op = 'UPDATE' then
    if (new.system_key, new.audience, new.source_metadata) is distinct from
       (old.system_key, old.audience, old.source_metadata) then
      raise exception 'Identitas, sasaran, dan sumber formulir terkunci.' using errcode = '23514';
    end if;
    if old.system_key is not null then
      if (new.title, new.instructions, new.questions, new.version, new.created_by, new.published_at)
        is distinct from
        (old.title, old.instructions, old.questions, old.version, old.created_by, old.published_at) then
        raise exception 'Definisi dan versi angket bawaan terkunci.' using errcode = '23514';
      end if;
      if old.system_key = 'student-platform-feedback-v1' then
        if new.status is distinct from 'closed' then
          raise exception 'Angket operasional lama telah diarsipkan.' using errcode = '23514';
        end if;
      elsif new.status is distinct from 'published' then
        raise exception 'Angket bawaan harus selalu dipublikasikan.' using errcode = '23514';
      end if;
    end if;
  elsif new.system_key is not null then
    v_definition := public.student_research_builtin_definition(new.system_key);
    if v_definition is null or new.created_by is not null or new.version is distinct from 1
      or jsonb_build_object('system_key', new.system_key, 'title', new.title,
        'instructions', new.instructions, 'questions', new.questions,
        'audience', new.audience, 'source_metadata', new.source_metadata) is distinct from v_definition then
      raise exception 'Definisi angket bawaan harus sesuai templat sistem.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.student_research_form_integrity()
returns trigger language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'Formulir penelitian tidak dapat dihapus.' using errcode = '23514';
  end if;
  perform public.student_research_validate_questions(new.questions);
  if length(btrim(new.title)) not between 3 and 200 or length(btrim(new.instructions)) not between 1 and 10000
     or new.title !~ '[^[:space:]]' or new.instructions !~ '[^[:space:]]' then
    raise exception 'Judul atau petunjuk tidak valid.' using errcode = '22023';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then raise exception 'Buat draft sebelum publikasi.' using errcode = '23514'; end if;
    new.version := 1;
    new.published_at := null;
  else
    if (new.id, new.organization_id, new.created_by, new.created_at) is distinct from
       (old.id, old.organization_id, old.created_by, old.created_at) then
      raise exception 'Identitas formulir terkunci.' using errcode = '23514';
    end if;
    if old.status = 'draft' and new.status = 'closed' then
      raise exception 'Publikasikan draft sebelum menutup penerimaan.' using errcode = '23514';
    end if;
    if old.status <> 'draft' and ((new.title, new.instructions, new.questions) is distinct from
       (old.title, old.instructions, old.questions) or new.status = 'draft') then
      raise exception 'Definisi terpublikasi terkunci; buat formulir baru untuk revisi.' using errcode = '23514';
    end if;
    new.version := old.version + case when (new.title, new.instructions, new.questions) is distinct from
      (old.title, old.instructions, old.questions) then 1 else 0 end;
    new.published_at := coalesce(old.published_at, case when new.status = 'published' then clock_timestamp() end);
  end if;
  -- Archival changes only status: preserve ALL historical form timestamps.
  if tg_op = 'UPDATE' and old.system_key = 'student-platform-feedback-v1' then
    new.updated_at := old.updated_at;
  else
    new.updated_at := clock_timestamp();
  end if;
  return new;
end;
$$;

create or replace function public.student_research_builtin_published()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if exists (select 1 from public.student_research_forms where id = new.id and system_key is not null
    and (published_at is null or status <> case when system_key = 'student-platform-feedback-v1'
      then 'closed' else 'published' end)) then
    raise exception 'Angket bawaan harus dipublikasikan, kecuali arsip operasional lama.' using errcode = '23514';
  end if;
  return null;
end;
$$;

create or replace function public.student_research_provision_builtin(p_organization_id uuid)
returns void language plpgsql security definer set search_path = '' as $$
declare v_definition jsonb; v_id uuid; v_key text;
begin
  if not exists (select 1 from ops.proposal_questionnaire_release where singleton and enabled) then
    return;
  end if;
  if not exists (select 1 from public.organizations where id = p_organization_id and is_active) then
    return;
  end if;
  foreach v_key in array array['proposal-student-needs-v1', 'proposal-student-response-v1', 'proposal-lecturer-response-v1'] loop
    v_definition := public.student_research_builtin_definition(v_key);
    insert into public.student_research_forms
      (organization_id, system_key, title, instructions, questions, created_by, audience, source_metadata)
    values (p_organization_id, v_key, v_definition->>'title', v_definition->>'instructions',
      v_definition->'questions', null, v_definition->>'audience', v_definition->'source_metadata')
    on conflict (organization_id, system_key) where system_key is not null do nothing returning id into v_id;
    if v_id is not null then
      update public.student_research_forms set status = 'published' where id = v_id;
    end if;
  end loop;
end;
$$;

-- No updates to historical responses, consent, snapshots, or 1-4 values.
update public.student_research_forms set status = 'closed'
where system_key = 'student-platform-feedback-v1' and status <> 'closed';
do $$
begin
  perform public.student_research_provision_builtin(id) from public.organizations where is_active;
end;
$$;

alter table public.student_research_responses add column withdrawn_at timestamptz;
comment on column public.student_research_responses.withdrawn_at is
  'First authenticated withdrawal of a final response; answers and historical snapshots remain unchanged. Excluded from administrator reads and future exports.';
-- 0051 used an automatically named table CHECK. Locate just that consent check,
-- without depending on PostgreSQL-generated names or touching other constraints.
do $$
declare c record;
begin
  for c in select conname from pg_constraint
    where conrelid = 'public.student_research_responses'::regclass and contype = 'c'
      and pg_get_constraintdef(oid) like '%identified-export-v1%'
  loop
    execute format('alter table public.student_research_responses drop constraint %I', c.conname);
  end loop;
end;
$$;
alter table public.student_research_responses add constraint student_research_responses_consent_check check (
  (status = 'draft' and submitted_at is null and attested_at is null and identity_snapshot is null
    and consent_version is null and consent_statement is null and withdrawn_at is null)
  or (status = 'submitted' and submitted_at is not null and attested_at is not null
    and identity_snapshot is not null and consent_version is not null
    and consent_version in ('identified-export-v1', 'identified-export-v2-proposal') and consent_statement is not null));

create or replace function public.student_research_response_integrity()
returns trigger language plpgsql set search_path = '' as $$
declare v_audience text;
begin
  if tg_op = 'DELETE' then
    raise exception 'Jawaban penelitian tidak dapat dihapus.' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' then
    if new.withdrawn_at is not null then
      raise exception 'Penarikan hanya berlaku untuk jawaban yang sudah final.' using errcode = '23514';
    end if;
  elsif old.status = 'submitted' then
    -- Only the first withdrawal is mutable. Compare the entire row, including
    -- revision and updated_at, to reject any answer/metadata co-edit.
    if old.withdrawn_at is null and new.withdrawn_at is not null
      and (to_jsonb(new) - 'withdrawn_at') = (to_jsonb(old) - 'withdrawn_at')
      and old.student_id = auth.uid() then
      select audience into v_audience from public.student_research_forms where id = old.form_id;
      if public.student_research_has_role(old.organization_id, case v_audience
        when 'student' then 'student'::public.role_key when 'lecturer' then 'lecturer'::public.role_key end) then
        return new;
      end if;
    end if;
    raise exception 'Jawaban final tidak dapat diubah.' using errcode = '23514';
  else
    if new.withdrawn_at is not null then
      raise exception 'Penarikan hanya berlaku untuk jawaban yang sudah final.' using errcode = '23514';
    end if;
    if (new.id, new.organization_id, new.form_id, new.student_id, new.created_at, new.form_snapshot) is distinct from
       (old.id, old.organization_id, old.form_id, old.student_id, old.created_at, old.form_snapshot) then
      raise exception 'Kepemilikan dan versi jawaban terkunci.' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;
drop trigger student_research_response_integrity on public.student_research_responses;
create trigger student_research_response_integrity before insert or update or delete
  on public.student_research_responses for each row execute function public.student_research_response_integrity();

-- Only these questionnaire policies change; unrelated admin-read policies stay
-- untouched. Resolve respondent roles from forms, including old snapshots that
-- do not have audience/source metadata. No arbitrary text-to-enum casts.
alter policy student_research_forms_read on public.student_research_forms using (
  public.student_research_has_role(organization_id, 'admin') or
  (status <> 'draft' and public.student_research_has_role(organization_id, case audience
    when 'student' then 'student'::public.role_key when 'lecturer' then 'lecturer'::public.role_key end))
);
alter policy student_research_responses_read on public.student_research_responses using (
  (student_id = auth.uid() and exists (select 1 from public.student_research_forms f
    where f.id = form_id and f.organization_id = student_research_responses.organization_id
      and public.student_research_has_role(f.organization_id, case f.audience
        when 'student' then 'student'::public.role_key when 'lecturer' then 'lecturer'::public.role_key end)))
  or (status = 'submitted' and withdrawn_at is null
    and consent_version in ('identified-export-v1', 'identified-export-v2-proposal')
    and public.student_research_has_role(organization_id, 'admin'))
);

create or replace function public.student_research_save_response(
  p_form_id uuid, p_expected_revision integer, p_answers jsonb, p_affiliation jsonb,
  p_submit boolean, p_attested boolean
) returns public.student_research_responses language plpgsql security definer set search_path = '' as $$
declare
  v_org uuid; v_form public.student_research_forms; v_row public.student_research_responses;
  q jsonb; a jsonb; k text; v_max integer; v_affiliation jsonb; v_identity jsonb; v_now timestamptz;
  v_statement constant text := 'Saya telah memperoleh penjelasan penelitian dan mengisi secara sukarela. Saya menyetujui admin institusi melihat identitas akun, afiliasi yang saya laporkan, dan jawaban untuk administrasi penelitian; berkas analisis menggunakan kode, bukan nama atau NIM. Saya dapat menolak atau menarik persetujuan tanpa akibat terhadap nilai atau kedudukan akademik. Jawaban final tidak dapat diedit; penarikan persetujuan menghentikan penyertaannya dalam rekap dan ekspor berikutnya.';
begin
  select organization_id into v_org from public.profiles where id = auth.uid();
  -- Same form -> response lock order as 0051; serializes first-save and close.
  select * into v_form from public.student_research_forms where id = p_form_id and organization_id = v_org for update;
  if not found then raise exception 'Formulir tidak ditemukan.' using errcode = '42501'; end if;
  if not public.student_research_has_role(v_org, case v_form.audience
    when 'student' then 'student'::public.role_key when 'lecturer' then 'lecturer'::public.role_key end) then
    raise exception 'Peran responden tidak sesuai sasaran formulir.' using errcode = '42501';
  end if;
  select * into v_row from public.student_research_responses where form_id = p_form_id and student_id = auth.uid() for update;
  -- Retries, including withdrawn/archived submissions, return the original.
  if v_row.status = 'submitted' then return v_row; end if;
  if v_form.status <> 'published' then raise exception 'Formulir belum dibuka atau telah ditutup.' using errcode = '22023'; end if;
  if p_expected_revision is distinct from coalesce(v_row.revision, 0) then
    raise exception 'Draft telah berubah. Muat ulang sebelum menyimpan.' using errcode = '40001';
  end if;
  if p_submit is null or p_attested is null or (p_submit and not p_attested) then
    raise exception 'Persetujuan ekspor beridentitas wajib diberikan saat kirim final.' using errcode = '22023';
  end if;
  if p_answers is null or jsonb_typeof(p_answers) <> 'object' or octet_length(p_answers::text) > 600000 then
    raise exception 'Jawaban tidak valid.' using errcode = '22023';
  end if;
  for k in select jsonb_object_keys(p_answers) loop
    if not exists (select 1 from jsonb_array_elements(v_form.questions) e where e->>'id' = k) then
      raise exception 'Jawaban memuat pertanyaan yang tidak dikenal.' using errcode = '22023';
    end if;
  end loop;
  for q in select value from jsonb_array_elements(v_form.questions) loop
    a := p_answers -> (q->>'id');
    if a is null then
      if p_submit and (q->>'required')::boolean then
        raise exception 'Semua pertanyaan wajib harus dijawab.' using errcode = '22023';
      end if;
    elsif q->>'type' = 'rating' then
      v_max := coalesce((q->>'ratingMax')::numeric, 4)::integer;
      if jsonb_typeof(a) <> 'number' then
        raise exception 'Penilaian harus bilangan bulat 1–%.', v_max using errcode = '22023';
      end if;
      if a::numeric not between 1 and v_max or trunc(a::numeric) <> a::numeric then
        raise exception 'Penilaian harus bilangan bulat 1–%.', v_max using errcode = '22023';
      end if;
    elsif jsonb_typeof(a) <> 'string' or length(a #>> '{}') > 5000 or
      (p_submit and (q->>'required')::boolean and (a #>> '{}') !~ '[^[:space:]]') then
      raise exception 'Jawaban teks wajib tidak boleh kosong dan maksimal 5000 karakter.' using errcode = '22023';
    end if;
  end loop;
  if p_affiliation is null or jsonb_typeof(p_affiliation) <> 'object' then
    raise exception 'Afiliasi tidak valid.' using errcode = '22023';
  end if;
  foreach k in array array['university', 'faculty', 'program'] loop
    if jsonb_typeof(p_affiliation->k) is distinct from 'string' or length(p_affiliation->>k) > 300
      or (p_submit and (p_affiliation->>k) !~ '[^[:space:]]') then
      raise exception 'Universitas, fakultas, dan program studi wajib diisi saat kirim final (maksimal 300 karakter).' using errcode = '22023';
    end if;
  end loop;
  v_affiliation := jsonb_build_object('university', btrim(p_affiliation->>'university'), 'faculty', btrim(p_affiliation->>'faculty'),
    'program', btrim(p_affiliation->>'program'), 'provenance', 'respondent_reported');
  v_now := clock_timestamp();
  if p_submit then
    select jsonb_build_object('profile_id', p.id, 'full_name', p.full_name, 'identifier', p.identifier,
      'account_institution_id', o.id, 'account_institution_name', o.name, 'provenance', 'authenticated_profile')
    into v_identity from public.profiles p join public.organizations o on o.id = p.organization_id where p.id = auth.uid();
  end if;
  if v_row.id is null then
    insert into public.student_research_responses(organization_id, form_id, student_id, answers, affiliation, form_snapshot,
      status, identity_snapshot, consent_version, consent_statement, attested_at, submitted_at)
    values (v_org, p_form_id, auth.uid(), p_answers, v_affiliation,
      jsonb_build_object('form_id', v_form.id, 'version', v_form.version, 'title', v_form.title,
        'instructions', v_form.instructions, 'questions', v_form.questions, 'audience', v_form.audience,
        'system_key', v_form.system_key, 'source_metadata', v_form.source_metadata),
      case when p_submit then 'submitted' else 'draft' end, v_identity,
      case when p_submit then 'identified-export-v2-proposal' end, case when p_submit then v_statement end,
      case when p_submit then v_now end, case when p_submit then v_now end) returning * into v_row;
  else
    -- Existing drafts keep their complete original snapshot, including v1 shape.
    update public.student_research_responses set answers = p_answers, affiliation = v_affiliation, revision = revision + 1,
      status = case when p_submit then 'submitted' else 'draft' end, identity_snapshot = v_identity,
      consent_version = case when p_submit then 'identified-export-v2-proposal' end, consent_statement = case when p_submit then v_statement end,
      attested_at = case when p_submit then v_now end, submitted_at = case when p_submit then v_now end, updated_at = v_now
      where id = v_row.id returning * into v_row;
  end if;
  return v_row;
end;
$$;

create function public.student_research_withdraw_response(p_response_id uuid)
returns public.student_research_responses language plpgsql security definer set search_path = '' as $$
declare v_org uuid; v_row public.student_research_responses; v_audience text;
begin
  select organization_id into v_org from public.profiles where id = auth.uid();
  select * into v_row from public.student_research_responses
    where id = p_response_id and organization_id = v_org and student_id = auth.uid() for update;
  if not found then raise exception 'Jawaban tidak ditemukan.' using errcode = '42501'; end if;
  -- No form lock needed: audience is immutable. Avoid inverting save lock order.
  select audience into v_audience from public.student_research_forms where id = v_row.form_id;
  if not public.student_research_has_role(v_org, case v_audience
    when 'student' then 'student'::public.role_key when 'lecturer' then 'lecturer'::public.role_key end) then
    raise exception 'Akses responden aktif diperlukan.' using errcode = '42501';
  end if;
  if v_row.status <> 'submitted' then
    raise exception 'Penarikan hanya berlaku untuk jawaban yang sudah final.' using errcode = '22023';
  end if;
  if v_row.withdrawn_at is not null then return v_row; end if;
  update public.student_research_responses set withdrawn_at = clock_timestamp()
    where id = v_row.id returning * into v_row;
  return v_row;
end;
$$;

-- Stable, complete membership and ordering retained; RLS also excludes rows
-- withdrawn after capture when the administrator fetches subsequent batches.
create or replace function public.student_research_export_manifest()
returns jsonb language plpgsql stable security invoker set search_path = '' as $$
declare v_org uuid; v_result jsonb;
begin
  select organization_id into v_org from public.profiles where id = auth.uid();
  if not public.student_research_has_role(v_org, 'admin') then
    raise exception 'Akses administrator diperlukan.' using errcode = '42501';
  end if;
  select jsonb_build_object('captured_at', statement_timestamp(), 'ids', coalesce(jsonb_agg(id order by submitted_at, id), '[]'::jsonb))
  into v_result from public.student_research_responses
  where organization_id = v_org and status = 'submitted' and withdrawn_at is null
    and consent_version in ('identified-export-v1', 'identified-export-v2-proposal');
  return v_result;
end;
$$;

revoke all on function public.student_research_builtin_definition(text) from public, anon, authenticated;
revoke all on function public.student_research_withdraw_response(uuid) from public, anon;
grant execute on function public.student_research_withdraw_response(uuid) to authenticated;
-- CREATE OR REPLACE preserves all prior function ACLs. No direct API writes.
revoke insert, update, delete on public.student_research_forms, public.student_research_responses from public, anon, authenticated;