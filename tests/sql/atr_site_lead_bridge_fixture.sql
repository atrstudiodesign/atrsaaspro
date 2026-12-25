-- Isolated CI-only fixture, never sent to production.
create role anon; create role authenticated; create role service_role;
create table public.tenants(id uuid primary key,name text,status text);
create table public.leads(id uuid primary key default gen_random_uuid(),tenant_id uuid not null references public.tenants(id),name text not null,email text,phone text,source text,status text,notes text,created_at timestamptz default now());
insert into public.tenants values('d400a7f3-caa7-49f8-821d-0ead9302612b','ATR Studio','active'),('00000000-0000-4000-8000-000000000002','Other fixture','active');
insert into public.leads(tenant_id,name,email,phone,source,status,notes) values
 ('00000000-0000-4000-8000-000000000002','Other fixture','test@example.invalid','11987654321','Manual','novo','other'),
 ('d400a7f3-caa7-49f8-821d-0ead9302612b','Existing fixture','existing@example.invalid','11911111111','Manual','contato','preserve me');
grant select,insert,update on public.tenants,public.leads to service_role;
