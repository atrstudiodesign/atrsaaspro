create extension if not exists pgcrypto;

create table if not exists public.tenants (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  name text not null,
  email text not null,
  role text not null default 'admin',
  created_at timestamptz not null default now()
);

alter table public.tenants enable row level security;
alter table public.profiles enable row level security;

create policy "profiles_select_own" on public.profiles
for select to authenticated
using (id = auth.uid());

create policy "profiles_update_own" on public.profiles
for update to authenticated
using (id = auth.uid())
with check (id = auth.uid());

create policy "tenants_select_member" on public.tenants
for select to authenticated
using (exists (
  select 1 from public.profiles p
  where p.tenant_id = tenants.id and p.id = auth.uid()
));

create policy "tenants_update_member" on public.tenants
for update to authenticated
using (exists (
  select 1 from public.profiles p
  where p.tenant_id = tenants.id and p.id = auth.uid()
))
with check (exists (
  select 1 from public.profiles p
  where p.tenant_id = tenants.id and p.id = auth.uid()
));

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
declare
  new_tenant_id uuid;
begin
  insert into public.tenants(name)
  values (coalesce(nullif(new.raw_user_meta_data->>'company', ''), 'Minha empresa'))
  returning id into new_tenant_id;

  insert into public.profiles(id, tenant_id, name, email, role)
  values (
    new.id,
    new_tenant_id,
    coalesce(nullif(new.raw_user_meta_data->>'name', ''), split_part(new.email, '@', 1)),
    coalesce(new.email, ''),
    'admin'
  );

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();
