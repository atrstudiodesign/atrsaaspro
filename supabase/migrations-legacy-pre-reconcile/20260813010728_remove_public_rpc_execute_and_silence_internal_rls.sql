revoke execute on function public.create_structured_proposal(text,text,uuid,uuid,date,numeric,text,text,jsonb) from public;
grant execute on function public.create_structured_proposal(text,text,uuid,uuid,date,numeric,text,text,jsonb) to authenticated;
revoke execute on function public.recalculate_measurement_amount() from public;

drop policy if exists auth_login_limits_no_direct_access on public.auth_login_limits;
create policy auth_login_limits_no_direct_access
  on public.auth_login_limits
  for all
  to authenticated
  using (false)
  with check (false);
