-- Apply after the source-aware, five-point questionnaire UI is deployed.
-- Activation provisions definitions only; no participants, answers, or scores.
update ops.proposal_questionnaire_release set enabled = true where singleton;
do $$
begin
  perform public.student_research_provision_builtin(id)
  from public.organizations where is_active;
end;
$$;
notify pgrst, 'reload schema';