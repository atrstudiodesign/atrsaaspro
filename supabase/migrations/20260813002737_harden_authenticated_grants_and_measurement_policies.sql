-- Authenticated users only need row-level DML privileges; administrative table privileges are unnecessary.
revoke truncate, trigger, references on all tables in schema public from authenticated;
revoke all on all sequences in schema public from anon;

-- Avoid overlapping permissive SELECT policies on measurement tables.
drop policy if exists project_measurements_write on public.project_measurements;
create policy project_measurements_insert on public.project_measurements
for insert to authenticated
with check (public.tenant_has_permission(tenant_id, 'projects.write'));
create policy project_measurements_update on public.project_measurements
for update to authenticated
using (public.tenant_has_permission(tenant_id, 'projects.write'))
with check (public.tenant_has_permission(tenant_id, 'projects.write'));
create policy project_measurements_delete on public.project_measurements
for delete to authenticated
using (public.tenant_has_permission(tenant_id, 'projects.write'));

drop policy if exists measurement_items_write on public.measurement_items;
create policy measurement_items_insert on public.measurement_items
for insert to authenticated
with check (public.tenant_has_permission(tenant_id, 'projects.write'));
create policy measurement_items_update on public.measurement_items
for update to authenticated
using (public.tenant_has_permission(tenant_id, 'projects.write'))
with check (public.tenant_has_permission(tenant_id, 'projects.write'));
create policy measurement_items_delete on public.measurement_items
for delete to authenticated
using (public.tenant_has_permission(tenant_id, 'projects.write'));

-- Cover recently-added foreign keys used by tenant/document workflows.
create index if not exists idx_billing_events_tenant_id on public.billing_events(tenant_id);
create index if not exists idx_measurement_items_measurement_id on public.measurement_items(measurement_id);
create index if not exists idx_measurement_items_source_task_id on public.measurement_items(source_task_id) where source_task_id is not null;
create index if not exists idx_measurement_items_source_product_id on public.measurement_items(source_product_id) where source_product_id is not null;
create index if not exists idx_project_measurements_client_id on public.project_measurements(client_id) where client_id is not null;
create index if not exists idx_project_measurements_created_by on public.project_measurements(created_by) where created_by is not null;
create index if not exists idx_project_measurements_finance_id on public.project_measurements(finance_id) where finance_id is not null;
create index if not exists idx_project_measurements_project_id on public.project_measurements(project_id);
