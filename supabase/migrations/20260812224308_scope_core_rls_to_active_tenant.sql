-- A user with memberships in multiple companies must only see/write the currently selected company.
-- Keep permission evaluation, but add strict active-tenant equality to every core operational policy.

alter policy leads_select on public.leads
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.read'));
alter policy leads_insert on public.leads
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
alter policy leads_update on public.leads
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
alter policy leads_delete on public.leads
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));

alter policy opportunities_select on public.opportunities
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.read'));
alter policy opportunities_insert on public.opportunities
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
alter policy opportunities_update on public.opportunities
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
alter policy opportunities_delete on public.opportunities
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));

alter policy projects_select on public.projects
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'projects.read'));
alter policy projects_insert on public.projects
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'projects.write'));
alter policy projects_update on public.projects
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'projects.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'projects.write'));
alter policy projects_delete on public.projects
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'projects.write'));

alter policy tasks_select on public.tasks
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'tasks.read'));
alter policy tasks_insert on public.tasks
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'tasks.write'));
alter policy tasks_update on public.tasks
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'tasks.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'tasks.write'));
alter policy tasks_delete on public.tasks
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'tasks.write'));

alter policy finance_select on public.finance
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'finance.read'));
alter policy finance_insert on public.finance
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'finance.write'));
alter policy finance_update on public.finance
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'finance.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'finance.write'));
alter policy finance_delete on public.finance
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'finance.write'));

alter policy products_select on public.products
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.read'));
alter policy products_insert on public.products
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'));
alter policy products_update on public.products
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'));
alter policy products_delete on public.products
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'));

alter policy stock_moves_select on public.stock_moves
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.read'));
alter policy stock_moves_insert on public.stock_moves
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'));
alter policy stock_moves_update on public.stock_moves
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'));
alter policy stock_moves_delete on public.stock_moves
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'inventory.write'));

alter policy tickets_select on public.tickets
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.read'));
alter policy tickets_insert on public.tickets
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'));
alter policy tickets_update on public.tickets
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'));
alter policy tickets_delete on public.tickets
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'support.write'));

alter policy purchases_select on public.purchases
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'purchases.read'));
alter policy purchases_insert on public.purchases
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'purchases.write'));
alter policy purchases_update on public.purchases
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'purchases.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'purchases.write'));
alter policy purchases_delete on public.purchases
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'purchases.write'));

alter policy equipments_select on public.equipments
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.read'));
alter policy equipments_insert on public.equipments
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'));
alter policy equipments_update on public.equipments
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'));
alter policy equipments_delete on public.equipments
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'));

alter policy rentals_select on public.rentals
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.read'));
alter policy rentals_insert on public.rentals
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'));
alter policy rentals_update on public.rentals
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'));
alter policy rentals_delete on public.rentals
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'rentals.write'));

alter policy automations_select on public.automations
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.read'));
alter policy automations_insert on public.automations
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));
alter policy automations_update on public.automations
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'))
with check (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));
alter policy automations_delete on public.automations
using (tenant_id = public.current_tenant_id() and public.tenant_has_permission(tenant_id,'automation.write'));
