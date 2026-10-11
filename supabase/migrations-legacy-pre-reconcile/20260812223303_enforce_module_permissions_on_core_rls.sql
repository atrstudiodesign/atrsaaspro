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
      'crm.read','crm.write','projects.read','projects.write','tasks.read','tasks.write',
      'finance.read','inventory.read','inventory.write','support.read','support.write',
      'purchases.read','purchases.write','rentals.read','rentals.write','automation.read','automation.write'
    ])
    when 'sales' then permission_key = any(array['crm.read','crm.write','projects.read','tasks.read'])
    when 'operations' then permission_key = any(array[
      'crm.read','projects.read','projects.write','tasks.read','tasks.write','inventory.read','inventory.write',
      'support.read','support.write','purchases.read','purchases.write','rentals.read','rentals.write'
    ])
    when 'finance' then permission_key = any(array['crm.read','projects.read','finance.read','finance.write','purchases.read'])
    when 'support' then permission_key = any(array['crm.read','projects.read','tasks.read','tasks.write','support.read','support.write'])
    when 'member' then permission_key = any(array['projects.read','tasks.read','tasks.write','support.read'])
    else false
  end;
end;
$$;

revoke execute on function public.tenant_has_permission(uuid,text) from public, anon;
grant execute on function public.tenant_has_permission(uuid,text) to authenticated, service_role;

-- Core CRM.
drop policy if exists leads_tenant_access on public.leads;
create policy leads_select on public.leads for select to authenticated using (tenant_has_permission(tenant_id,'crm.read'));
create policy leads_insert on public.leads for insert to authenticated with check (tenant_has_permission(tenant_id,'crm.write'));
create policy leads_update on public.leads for update to authenticated using (tenant_has_permission(tenant_id,'crm.write')) with check (tenant_has_permission(tenant_id,'crm.write'));
create policy leads_delete on public.leads for delete to authenticated using (tenant_has_permission(tenant_id,'crm.write'));

drop policy if exists opportunities_tenant_access on public.opportunities;
create policy opportunities_select on public.opportunities for select to authenticated using (tenant_has_permission(tenant_id,'crm.read'));
create policy opportunities_insert on public.opportunities for insert to authenticated with check (tenant_has_permission(tenant_id,'crm.write'));
create policy opportunities_update on public.opportunities for update to authenticated using (tenant_has_permission(tenant_id,'crm.write')) with check (tenant_has_permission(tenant_id,'crm.write'));
create policy opportunities_delete on public.opportunities for delete to authenticated using (tenant_has_permission(tenant_id,'crm.write'));

-- Projects and tasks.
drop policy if exists projects_tenant_access on public.projects;
create policy projects_select on public.projects for select to authenticated using (tenant_has_permission(tenant_id,'projects.read'));
create policy projects_insert on public.projects for insert to authenticated with check (tenant_has_permission(tenant_id,'projects.write'));
create policy projects_update on public.projects for update to authenticated using (tenant_has_permission(tenant_id,'projects.write')) with check (tenant_has_permission(tenant_id,'projects.write'));
create policy projects_delete on public.projects for delete to authenticated using (tenant_has_permission(tenant_id,'projects.write'));

drop policy if exists tasks_tenant_access on public.tasks;
create policy tasks_select on public.tasks for select to authenticated using (tenant_has_permission(tenant_id,'tasks.read'));
create policy tasks_insert on public.tasks for insert to authenticated with check (tenant_has_permission(tenant_id,'tasks.write'));
create policy tasks_update on public.tasks for update to authenticated using (tenant_has_permission(tenant_id,'tasks.write')) with check (tenant_has_permission(tenant_id,'tasks.write'));
create policy tasks_delete on public.tasks for delete to authenticated using (tenant_has_permission(tenant_id,'tasks.write'));

-- Finance.
drop policy if exists finance_tenant_access on public.finance;
create policy finance_select on public.finance for select to authenticated using (tenant_has_permission(tenant_id,'finance.read'));
create policy finance_insert on public.finance for insert to authenticated with check (tenant_has_permission(tenant_id,'finance.write'));
create policy finance_update on public.finance for update to authenticated using (tenant_has_permission(tenant_id,'finance.write')) with check (tenant_has_permission(tenant_id,'finance.write'));
create policy finance_delete on public.finance for delete to authenticated using (tenant_has_permission(tenant_id,'finance.write'));

-- Inventory.
drop policy if exists products_tenant_access on public.products;
create policy products_select on public.products for select to authenticated using (tenant_has_permission(tenant_id,'inventory.read'));
create policy products_insert on public.products for insert to authenticated with check (tenant_has_permission(tenant_id,'inventory.write'));
create policy products_update on public.products for update to authenticated using (tenant_has_permission(tenant_id,'inventory.write')) with check (tenant_has_permission(tenant_id,'inventory.write'));
create policy products_delete on public.products for delete to authenticated using (tenant_has_permission(tenant_id,'inventory.write'));

drop policy if exists stock_moves_tenant_access on public.stock_moves;
create policy stock_moves_select on public.stock_moves for select to authenticated using (tenant_has_permission(tenant_id,'inventory.read'));
create policy stock_moves_insert on public.stock_moves for insert to authenticated with check (tenant_has_permission(tenant_id,'inventory.write'));
create policy stock_moves_update on public.stock_moves for update to authenticated using (tenant_has_permission(tenant_id,'inventory.write')) with check (tenant_has_permission(tenant_id,'inventory.write'));
create policy stock_moves_delete on public.stock_moves for delete to authenticated using (tenant_has_permission(tenant_id,'inventory.write'));

-- Support.
drop policy if exists tickets_tenant_access on public.tickets;
create policy tickets_select on public.tickets for select to authenticated using (tenant_has_permission(tenant_id,'support.read'));
create policy tickets_insert on public.tickets for insert to authenticated with check (tenant_has_permission(tenant_id,'support.write'));
create policy tickets_update on public.tickets for update to authenticated using (tenant_has_permission(tenant_id,'support.write')) with check (tenant_has_permission(tenant_id,'support.write'));
create policy tickets_delete on public.tickets for delete to authenticated using (tenant_has_permission(tenant_id,'support.write'));

-- Purchases.
drop policy if exists purchases_tenant_access on public.purchases;
create policy purchases_select on public.purchases for select to authenticated using (tenant_has_permission(tenant_id,'purchases.read'));
create policy purchases_insert on public.purchases for insert to authenticated with check (tenant_has_permission(tenant_id,'purchases.write'));
create policy purchases_update on public.purchases for update to authenticated using (tenant_has_permission(tenant_id,'purchases.write')) with check (tenant_has_permission(tenant_id,'purchases.write'));
create policy purchases_delete on public.purchases for delete to authenticated using (tenant_has_permission(tenant_id,'purchases.write'));

-- Rentals and equipment.
drop policy if exists equipments_tenant_access on public.equipments;
create policy equipments_select on public.equipments for select to authenticated using (tenant_has_permission(tenant_id,'rentals.read'));
create policy equipments_insert on public.equipments for insert to authenticated with check (tenant_has_permission(tenant_id,'rentals.write'));
create policy equipments_update on public.equipments for update to authenticated using (tenant_has_permission(tenant_id,'rentals.write')) with check (tenant_has_permission(tenant_id,'rentals.write'));
create policy equipments_delete on public.equipments for delete to authenticated using (tenant_has_permission(tenant_id,'rentals.write'));

drop policy if exists rentals_tenant_access on public.rentals;
create policy rentals_select on public.rentals for select to authenticated using (tenant_has_permission(tenant_id,'rentals.read'));
create policy rentals_insert on public.rentals for insert to authenticated with check (tenant_has_permission(tenant_id,'rentals.write'));
create policy rentals_update on public.rentals for update to authenticated using (tenant_has_permission(tenant_id,'rentals.write')) with check (tenant_has_permission(tenant_id,'rentals.write'));
create policy rentals_delete on public.rentals for delete to authenticated using (tenant_has_permission(tenant_id,'rentals.write'));

-- Legacy/simple automations table.
drop policy if exists automations_tenant_access on public.automations;
create policy automations_select on public.automations for select to authenticated using (tenant_has_permission(tenant_id,'automation.read'));
create policy automations_insert on public.automations for insert to authenticated with check (tenant_has_permission(tenant_id,'automation.write'));
create policy automations_update on public.automations for update to authenticated using (tenant_has_permission(tenant_id,'automation.write')) with check (tenant_has_permission(tenant_id,'automation.write'));
create policy automations_delete on public.automations for delete to authenticated using (tenant_has_permission(tenant_id,'automation.write'));
