-- 0044 — Akses dosen ke instrumen penelitian.
--
-- Dosen dapat berperan sebagai validator (Instrumen 3, khususnya Lembar D)
-- dan sebagai penilai (Instrumen 1). Dosen hanya melihat dan mengubah baris
-- miliknya sendiri, sehingga penyekoran dan validasi tetap mandiri. Rekap
-- antarvalidator dan antarpenilai tetap hanya terbaca administrator.

create policy expert_validations_lecturer_select on public.expert_validations
  for select to authenticated
  using (
    public.has_role('lecturer')
    and organization_id = public.current_organization_id()
    and created_by = auth.uid()
  );

create policy expert_validations_lecturer_insert on public.expert_validations
  for insert to authenticated
  with check (
    public.has_role('lecturer')
    and organization_id = public.current_organization_id()
    and created_by = auth.uid()
  );

create policy expert_validations_lecturer_delete on public.expert_validations
  for delete to authenticated
  using (
    public.has_role('lecturer')
    and organization_id = public.current_organization_id()
    and created_by = auth.uid()
  );

create policy ct_test_scores_lecturer on public.ct_test_scores
  for all to authenticated
  using (
    public.has_role('lecturer')
    and organization_id = public.current_organization_id()
    and created_by = auth.uid()
  )
  with check (
    public.has_role('lecturer')
    and organization_id = public.current_organization_id()
    and created_by = auth.uid()
  );
