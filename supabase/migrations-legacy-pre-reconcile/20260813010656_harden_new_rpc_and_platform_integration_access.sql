revoke execute on function public.create_structured_proposal(text,text,uuid,uuid,date,numeric,text,text,jsonb) from anon;
revoke execute on function public.recalculate_measurement_amount() from anon, authenticated;

drop policy if exists platform_integrations_no_direct_access on public.platform_integrations;
create policy platform_integrations_no_direct_access
  on public.platform_integrations
  for all
  to authenticated
  using (false)
  with check (false);
