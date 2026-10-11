create table if not exists public.entity_attachments (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  entity_type text not null check (entity_type in ('project','service_order','proposal','client','ticket','measurement','rental')),
  entity_id uuid not null,
  file_name text not null,
  storage_path text not null,
  mime_type text not null default 'application/octet-stream',
  size_bytes bigint not null default 0 check (size_bytes >= 0),
  uploaded_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  unique (tenant_id, storage_path)
);
create index if not exists idx_entity_attachments_entity on public.entity_attachments(tenant_id, entity_type, entity_id, created_at desc);
alter table public.entity_attachments enable row level security;
drop policy if exists entity_attachments_tenant_select on public.entity_attachments;
create policy entity_attachments_tenant_select on public.entity_attachments for select to authenticated using (tenant_id = public.current_tenant_id() and public.user_can_access_tenant(tenant_id));
drop policy if exists entity_attachments_tenant_insert on public.entity_attachments;
create policy entity_attachments_tenant_insert on public.entity_attachments for insert to authenticated with check (tenant_id = public.current_tenant_id() and public.user_can_access_tenant(tenant_id));
drop policy if exists entity_attachments_tenant_delete on public.entity_attachments;
create policy entity_attachments_tenant_delete on public.entity_attachments for delete to authenticated using (tenant_id = public.current_tenant_id() and public.user_can_access_tenant(tenant_id));

create table if not exists public.service_order_checklist_items (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  service_order_id uuid not null references public.service_orders(id) on delete cascade,
  label text not null,
  notes text not null default '',
  is_done boolean not null default false,
  sort_order integer not null default 0,
  completed_by uuid references auth.users(id) on delete set null,
  completed_at timestamptz,
  created_at timestamptz not null default now()
);
create index if not exists idx_os_checklist_order on public.service_order_checklist_items(tenant_id, service_order_id, sort_order, created_at);
alter table public.service_order_checklist_items enable row level security;
drop policy if exists os_checklist_tenant_all on public.service_order_checklist_items;
create policy os_checklist_tenant_all on public.service_order_checklist_items for all to authenticated using (tenant_id = public.current_tenant_id() and public.user_can_access_tenant(tenant_id)) with check (tenant_id = public.current_tenant_id() and public.user_can_access_tenant(tenant_id));

grant select,insert,delete on public.entity_attachments to authenticated;
grant select,insert,update,delete on public.service_order_checklist_items to authenticated;

insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('tenant-files','tenant-files',false,15728640,array['application/pdf','image/png','image/jpeg','image/webp','text/plain','application/vnd.openxmlformats-officedocument.wordprocessingml.document','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

drop policy if exists tenant_files_select on storage.objects;
create policy tenant_files_select on storage.objects for select to authenticated using (bucket_id='tenant-files' and (storage.foldername(name))[1] = public.current_tenant_id()::text and public.user_can_access_tenant(public.current_tenant_id()));
drop policy if exists tenant_files_insert on storage.objects;
create policy tenant_files_insert on storage.objects for insert to authenticated with check (bucket_id='tenant-files' and (storage.foldername(name))[1] = public.current_tenant_id()::text and public.user_can_access_tenant(public.current_tenant_id()));
drop policy if exists tenant_files_delete on storage.objects;
create policy tenant_files_delete on storage.objects for delete to authenticated using (bucket_id='tenant-files' and (storage.foldername(name))[1] = public.current_tenant_id()::text and public.user_can_access_tenant(public.current_tenant_id()));
