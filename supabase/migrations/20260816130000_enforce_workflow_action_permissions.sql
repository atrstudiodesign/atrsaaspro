create or replace function public.validate_workflow_rule_actions()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  action jsonb;
  action_type text;
  required_permission text;
begin
  -- Trusted backend/migration calls remain allowed; authenticated users are checked below.
  if auth.uid() is null then
    return new;
  end if;

  if new.tenant_id is null or new.tenant_id <> public.current_tenant_id() then
    raise exception 'Empresa inválida para a automação' using errcode='42501';
  end if;

  if not public.tenant_has_permission(new.tenant_id,'automation.write') then
    raise exception 'Sem permissão para configurar automações' using errcode='42501';
  end if;

  if jsonb_typeof(coalesce(new.actions,'[]'::jsonb)) <> 'array' then
    raise exception 'Ações da automação precisam ser uma lista';
  end if;

  for action in select value from jsonb_array_elements(coalesce(new.actions,'[]'::jsonb))
  loop
    action_type := coalesce(action->>'type','');
    required_permission := case action_type
      when 'notify' then 'automation.write'
      when 'create_task' then 'tasks.write'
      when 'create_project' then 'projects.write'
      when 'create_finance' then 'finance.write'
      when 'create_service_order' then 'support.write'
      when 'send_whatsapp' then 'whatsapp.write'
      else null
    end;

    if required_permission is null then
      raise exception 'Ação de automação não suportada: %', action_type;
    end if;

    if not public.tenant_has_permission(new.tenant_id,required_permission) then
      raise exception 'Sem permissão % para configurar a ação %', required_permission, action_type using errcode='42501';
    end if;
  end loop;

  return new;
end;
$$;

revoke execute on function public.validate_workflow_rule_actions() from public, anon, authenticated;

drop trigger if exists workflow_rules_validate_actions on public.workflow_rules;
create trigger workflow_rules_validate_actions
before insert or update of tenant_id, actions
on public.workflow_rules
for each row
execute function public.validate_workflow_rule_actions();
