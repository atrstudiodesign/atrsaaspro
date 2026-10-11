alter function public.guard_proposal_template_tenant() set search_path = public;
alter function public.guard_proposal_signature_tenant() set search_path = public;

create index if not exists idx_entity_attachments_uploaded_by on public.entity_attachments(uploaded_by);
create index if not exists idx_proposal_signatures_signed_by_user on public.proposal_signatures(signed_by_user_id);
create index if not exists idx_proposal_templates_created_by on public.proposal_templates(created_by);
create index if not exists idx_proposals_template_id on public.proposals(template_id);
create index if not exists idx_service_order_checklist_completed_by on public.service_order_checklist_items(completed_by);
create index if not exists idx_service_order_checklist_order_id on public.service_order_checklist_items(service_order_id);
create index if not exists idx_service_orders_accepted_by_user on public.service_orders(accepted_by_user_id);

drop policy if exists proposal_templates_write on public.proposal_templates;
create policy proposal_templates_insert on public.proposal_templates for insert to authenticated with check (public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposal_templates_update on public.proposal_templates for update to authenticated using (public.tenant_has_permission(tenant_id,'crm.write')) with check (public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposal_templates_delete on public.proposal_templates for delete to authenticated using (public.tenant_has_permission(tenant_id,'crm.write'));

drop policy if exists proposal_signatures_write on public.proposal_signatures;
create policy proposal_signatures_insert on public.proposal_signatures for insert to authenticated with check (public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposal_signatures_update on public.proposal_signatures for update to authenticated using (public.tenant_has_permission(tenant_id,'crm.write')) with check (public.tenant_has_permission(tenant_id,'crm.write'));
create policy proposal_signatures_delete on public.proposal_signatures for delete to authenticated using (public.tenant_has_permission(tenant_id,'crm.write'));
