create table if not exists public.proposal_images (
 id uuid primary key default gen_random_uuid(),
 tenant_id uuid not null,
 proposal_id uuid not null references public.proposals(id) on delete cascade,
 storage_path text not null,
 filename text not null,
 mime_type text not null check (mime_type in ('image/jpeg','image/png','image/webp')),
 sort_order integer not null default 0,
 created_at timestamptz not null default now()
);
create index if not exists proposal_images_tenant_proposal_idx on public.proposal_images(tenant_id,proposal_id);
alter table public.proposal_images enable row level security;
grant select,insert,update,delete on public.proposal_images to authenticated;
drop policy if exists proposal_images_select on public.proposal_images;
create policy proposal_images_select on public.proposal_images for select to authenticated using (tenant_id=public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.read'));
drop policy if exists proposal_images_write on public.proposal_images;
create policy proposal_images_write on public.proposal_images for all to authenticated using (tenant_id=public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write')) with check (tenant_id=public.current_tenant_id() and public.tenant_has_permission(tenant_id,'crm.write'));
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('proposal-images','proposal-images',false,5242880,array['image/jpeg','image/png','image/webp']) on conflict(id) do update set public=false,file_size_limit=5242880,allowed_mime_types=excluded.allowed_mime_types;
drop policy if exists proposal_images_storage_read on storage.objects;
create policy proposal_images_storage_read on storage.objects for select to authenticated using (bucket_id='proposal-images' and (storage.foldername(name))[1]=public.current_tenant_id()::text and public.tenant_has_permission(public.current_tenant_id(),'crm.read'));
drop policy if exists proposal_images_storage_write on storage.objects;
create policy proposal_images_storage_write on storage.objects for insert to authenticated with check (bucket_id='proposal-images' and (storage.foldername(name))[1]=public.current_tenant_id()::text and public.tenant_has_permission(public.current_tenant_id(),'crm.write'));
drop policy if exists proposal_images_storage_delete on storage.objects;
create policy proposal_images_storage_delete on storage.objects for delete to authenticated using (bucket_id='proposal-images' and (storage.foldername(name))[1]=public.current_tenant_id()::text and public.tenant_has_permission(public.current_tenant_id(),'crm.write'));
