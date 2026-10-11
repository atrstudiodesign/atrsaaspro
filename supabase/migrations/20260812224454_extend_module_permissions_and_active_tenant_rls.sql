create or replace function public.tenant_has_permission(target_tenant uuid, permission_key text)
returns boolean
language plpgsql
stable
security definer
set search_path=public
as $$
declare
  m_role text;
  m_permissions jsonb;
begin
  if public.is_super_admin() then return true; end if;

  select m.role, coalesce(m.permissions,'{}'::jsonb)
    into m_role, m_permissions
  from public.tenant_memberships m
  where m.user_id = auth.uid()
    and m.tenant_id = target_tenant
    and m.is_active = true
  limit 1;

  if not found or m_role = 'client' then return false; end if;
  if m_role in ('owner','admin') then return true; end if;

  if m_permissions ? permission_key then
    return coalesce((m_permissions ->> permission_key)::boolean, false);
  end if;

  return case m_role
    when 'manager' then permission_key = any(array[
      'crm.read','crm.write','clients.read','clients.write','services.read','services.write',
      'projects.read','projects.write','tasks.read','tasks.write','finance.read',
      'inventory.read','inventory.write','support.read','support.write',
      'purchases.read','purchases.write','rentals.read','rentals.write',
      'whatsapp.read','whatsapp.write','automation.read','automation.write','forms.read','forms.write','billing.read'
    ])
    when 'sales' then permission_key = any(array[
      'crm.read','crm.write','clients.read','clients.write','services.read',
      'projects.read','tasks.read','whatsapp.read','whatsapp.write'
    ])
    when 'operations' then permission_key = any(array[
      'crm.read','clients.read','services.read','projects.read','projects.write','tasks.read','tasks.write',
      'inventory.read','inventory.write','support.read','support.write','purchases.read','purchases.write',
      'rentals.read','rentals.write','whatsapp.read'
    ])
    when 'finance' then permission_key = any(array[
      'crm.read','clients.read','services.read','projects.read','finance.read','finance.write','purchases.read','billing.read'
    ])
    when 'support' then permission_key = any(array[
      'crm.read','clients.read','services.read','projects.read','tasks.read','tasks.write',
      'support.read','support.write','whatsapp.read','whatsapp.write'
    ])
    when 'member' then permission_key = any(array['services.read','projects.read','tasks.read','tasks.write','support.read'])
    else false
  end;
end;
$$;

create or replace function public.current_tenant_permissions()
returns jsonb
language sql
stable
security definer
set search_path=public
as $$
  with ctx as (select public.current_tenant_id() as tenant_id),
  keys(permission_key) as (
    values
      ('crm.read'),('crm.write'),
      ('clients.read'),('clients.write'),
      ('services.read'),('services.write'),
      ('projects.read'),('projects.write'),
      ('tasks.read'),('tasks.write'),
      ('finance.read'),('finance.write'),
      ('inventory.read'),('inventory.write'),
      ('support.read'),('support.write'),
      ('purchases.read'),('purchases.write'),
      ('rentals.read'),('rentals.write'),
      ('whatsapp.read'),('whatsapp.write'),
      ('automation.read'),('automation.write'),
      ('forms.read'),('forms.write'),
      ('billing.read'),('billing.write')
  )
  select coalesce(jsonb_object_agg(keys.permission_key, public.tenant_has_permission(ctx.tenant_id, keys.permission_key)), '{}'::jsonb)
  from ctx cross join keys;
$$;

revoke execute on function public.tenant_has_permission(uuid,text) from public, anon;
revoke execute on function public.current_tenant_permissions() from public, anon;
grant execute on function public.tenant_has_permission(uuid,text) to authenticated, service_role;
grant execute on function public.current_tenant_permissions() to authenticated, service_role;

-- Clients.
drop policy if exists clients_tenant on public.clients;
create policy clients_select on public.clients for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.read'));
create policy clients_insert on public.clients for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
create policy clients_update on public.clients for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));
create policy clients_delete on public.clients for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'clients.write'));

-- Service catalog: global rows stay readable, tenant rows are active-tenant scoped.
drop policy if exists services_select on public.service_catalog;
drop policy if exists services_insert on public.service_catalog;
drop policy if exists services_update on public.service_catalog;
drop policy if exists services_delete on public.service_catalog;
create policy services_select on public.service_catalog for select to authenticated
using (tenant_id is null or (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'services.read')));
create policy services_insert on public.service_catalog for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'services.write'));
create policy services_update on public.service_catalog for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'services.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'services.write'));
create policy services_delete on public.service_catalog for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'services.write'));

-- Proposals and proposal items follow CRM permissions.
drop policy if exists proposals_tenant on public.proposals;
create policy proposals_select on public.proposals for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.read'));
create policy proposals_insert on public.proposals for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposals_update on public.proposals for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposals_delete on public.proposals for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));

drop policy if exists proposal_items_tenant on public.proposal_items;
create policy proposal_items_select on public.proposal_items for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.read'));
create policy proposal_items_insert on public.proposal_items for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposal_items_update on public.proposal_items for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposal_items_delete on public.proposal_items for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));

-- Service orders follow Help Desk/support permissions.
drop policy if exists service_orders_tenant on public.service_orders;
create policy service_orders_select on public.service_orders for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.read'));
create policy service_orders_insert on public.service_orders for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'));
create policy service_orders_update on public.service_orders for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'));
create policy service_orders_delete on public.service_orders for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'));

-- Workflow management.
drop policy if exists workflow_rules_tenant on public.workflow_rules;
create policy workflow_rules_select on public.workflow_rules for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.read'));
create policy workflow_rules_insert on public.workflow_rules for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));
create policy workflow_rules_update on public.workflow_rules for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));
create policy workflow_rules_delete on public.workflow_rules for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));

drop policy if exists workflow_runs_tenant on public.workflow_runs;
create policy workflow_runs_select on public.workflow_runs for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.read'));
create policy workflow_runs_insert on public.workflow_runs for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));
create policy workflow_runs_update on public.workflow_runs for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));
create policy workflow_runs_delete on public.workflow_runs for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));

-- Forms.
drop policy if exists custom_forms_tenant on public.custom_forms;
create policy custom_forms_select on public.custom_forms for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.read'));
create policy custom_forms_insert on public.custom_forms for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'));
create policy custom_forms_update on public.custom_forms for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'));
create policy custom_forms_delete on public.custom_forms for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'));

drop policy if exists submissions_tenant on public.form_submissions;
create policy submissions_select on public.form_submissions for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.read'));
create policy submissions_insert on public.form_submissions for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'));
create policy submissions_update on public.form_submissions for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'));
create policy submissions_delete on public.form_submissions for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'forms.write'));

-- WhatsApp: configuration remains owner/admin-only in Edge API; conversations/messages honor module permissions.
drop policy if exists whatsapp_accounts_select on public.whatsapp_accounts;
drop policy if exists whatsapp_accounts_insert on public.whatsapp_accounts;
drop policy if exists whatsapp_accounts_update on public.whatsapp_accounts;
drop policy if exists whatsapp_accounts_delete on public.whatsapp_accounts;
create policy whatsapp_accounts_select on public.whatsapp_accounts for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.read'));
create policy whatsapp_accounts_insert on public.whatsapp_accounts for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));
create policy whatsapp_accounts_update on public.whatsapp_accounts for update to authenticated
using (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id))
with check (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));
create policy whatsapp_accounts_delete on public.whatsapp_accounts for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.can_manage_tenant(tenant_id));

drop policy if exists whatsapp_conversations_tenant on public.whatsapp_conversations;
create policy whatsapp_conversations_select on public.whatsapp_conversations for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.read'));
create policy whatsapp_conversations_insert on public.whatsapp_conversations for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'));
create policy whatsapp_conversations_update on public.whatsapp_conversations for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'));
create policy whatsapp_conversations_delete on public.whatsapp_conversations for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'));

drop policy if exists whatsapp_messages_tenant on public.whatsapp_messages;
create policy whatsapp_messages_select on public.whatsapp_messages for select to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.read'));
create policy whatsapp_messages_insert on public.whatsapp_messages for insert to authenticated
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'));
create policy whatsapp_messages_update on public.whatsapp_messages for update to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'));
create policy whatsapp_messages_delete on public.whatsapp_messages for delete to authenticated
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'whatsapp.write'));
