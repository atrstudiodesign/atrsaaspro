create or replace function public.audit_business_change()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  row_before jsonb;
  row_after jsonb;
  target_tenant uuid;
  target_id uuid;
  payload jsonb;
begin
  row_before := case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) else null end;
  row_after := case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) else null end;
  target_tenant := coalesce((row_after->>'tenant_id')::uuid, (row_before->>'tenant_id')::uuid);
  target_id := coalesce((row_after->>'id')::uuid, (row_before->>'id')::uuid);

  -- Keep audit records useful without duplicating large or secret-bearing payload fields.
  if row_before is not null then
    row_before := row_before - array['payload','settings','brand','metadata','description','notes'];
  end if;
  if row_after is not null then
    row_after := row_after - array['payload','settings','brand','metadata','description','notes'];
  end if;

  payload := jsonb_strip_nulls(jsonb_build_object(
    'operation', lower(tg_op),
    'before', row_before,
    'after', row_after
  ));

  insert into public.audit_logs(tenant_id,actor_id,action,entity_type,entity_id,metadata)
  values(target_tenant,auth.uid(),lower(tg_table_name)||'.'||lower(tg_op),tg_table_name,target_id,payload);

  return case when tg_op='DELETE' then old else new end;
end;
$$;

revoke execute on function public.audit_business_change() from public, anon, authenticated;

do $$
declare tbl text;
begin
  foreach tbl in array array['opportunities','projects','finance','purchases','rentals','subscriptions','tenant_memberships'] loop
    execute format('drop trigger if exists trg_audit_business_change on public.%I', tbl);
    execute format('create trigger trg_audit_business_change after insert or update or delete on public.%I for each row execute function public.audit_business_change()', tbl);
  end loop;
end $$;
