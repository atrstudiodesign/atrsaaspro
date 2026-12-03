-- Notify the active tenant only. A notification carries no record identifiers or fields.
drop policy if exists atr_dashboard_receive_updates on realtime.messages;
create policy atr_dashboard_receive_updates on realtime.messages
for select to authenticated using (
  extension = 'broadcast'
  and topic = (select realtime.topic())
  and topic = 'atr-dashboard:' || (select public.current_tenant_id())::text || ':' || split_part(topic, ':', 3)
  and case split_part(topic, ':', 3)
    when 'clients' then public.tenant_has_permission((select public.current_tenant_id()), 'clients.read')
    when 'projects' then public.tenant_has_permission((select public.current_tenant_id()), 'projects.read')
    when 'tasks' then public.tenant_has_permission((select public.current_tenant_id()), 'tasks.read')
    else false end
);

create or replace function public.atr_dashboard_signal_change()
returns trigger
language plpgsql
security definer
set search_path = pg_catalog, pg_temp
as $$
declare
  tenant uuid;
  tenant_query text;
begin
  if tg_table_schema <> 'public' or tg_table_name not in ('clients','projects','tasks') then
    return null;
  end if;
  tenant_query := case tg_op
    when 'INSERT' then 'select distinct tenant_id from dash_new where tenant_id is not null'
    when 'DELETE' then 'select distinct tenant_id from dash_old where tenant_id is not null'
    when 'UPDATE' then 'select tenant_id from dash_new where tenant_id is not null union select tenant_id from dash_old where tenant_id is not null'
  end;
  for tenant in execute tenant_query loop
    perform realtime.send('{}'::jsonb, 'changed', 'atr-dashboard:' || tenant::text || ':' || tg_table_name, true);
  end loop;
  return null;
exception when others then
  -- Realtime is a convenience: a delivery problem must never block core SaaS writes.
  raise warning 'ATR Dashboard notification could not be sent (SQLSTATE %)', sqlstate;
  return null;
end;
$$;

revoke all on function public.atr_dashboard_signal_change() from public, anon, authenticated;

do $$
declare
  relation text;
begin
  foreach relation in array array['clients','projects','tasks'] loop
    execute format('drop trigger if exists atr_dash_notify_insert on public.%I', relation);
    execute format('drop trigger if exists atr_dash_notify_update on public.%I', relation);
    execute format('drop trigger if exists atr_dash_notify_delete on public.%I', relation);
    execute format('create trigger atr_dash_notify_insert after insert on public.%I referencing new table as dash_new for each statement execute function public.atr_dashboard_signal_change()', relation);
    execute format('create trigger atr_dash_notify_update after update on public.%I referencing old table as dash_old new table as dash_new for each statement execute function public.atr_dashboard_signal_change()', relation);
    execute format('create trigger atr_dash_notify_delete after delete on public.%I referencing old table as dash_old for each statement execute function public.atr_dashboard_signal_change()', relation);
  end loop;
end;
$$;
