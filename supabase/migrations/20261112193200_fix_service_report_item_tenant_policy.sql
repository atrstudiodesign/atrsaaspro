drop policy if exists service_report_items_insert on public.service_report_items;
create policy service_report_items_insert on public.service_report_items
for insert to authenticated
with check (
 tenant_id=public.current_tenant_id()
 and public.service_reports_can_write(tenant_id)
 and exists (
  select 1 from public.service_reports r
  where r.id=service_report_items.report_id
    and r.tenant_id=service_report_items.tenant_id
    and r.client_id=service_report_items.client_id
 )
);
