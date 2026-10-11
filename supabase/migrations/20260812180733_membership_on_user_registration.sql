create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
declare
  new_tenant_id uuid;
  company_name text;
  person_name text;
  niche text;
begin
  company_name := coalesce(nullif(new.raw_user_meta_data->>'company',''), 'Minha empresa');
  person_name := coalesce(nullif(new.raw_user_meta_data->>'name',''), split_part(coalesce(new.email,''),'@',1), 'Usuário');
  niche := coalesce(nullif(new.raw_user_meta_data->>'niche_code',''), 'servicos');

  insert into public.tenants(name,niche_code,status,email)
  values(company_name,niche,'trial',coalesce(new.email,''))
  returning id into new_tenant_id;

  insert into public.profiles(id,tenant_id,name,email,role,is_super_admin,permissions)
  values(new.id,new_tenant_id,person_name,coalesce(new.email,''),'admin',false,'{}'::jsonb);

  insert into public.tenant_memberships(tenant_id,user_id,role,is_active,permissions)
  values(new_tenant_id,new.id,'owner',true,'{}'::jsonb)
  on conflict(tenant_id,user_id) do update set role='owner',is_active=true;

  return new;
end;$$;

-- Repair memberships for any existing profile that does not yet have one.
insert into public.tenant_memberships(tenant_id,user_id,role,is_active,permissions)
select p.tenant_id,p.id,case when p.role='admin' then 'owner' else 'member' end,true,p.permissions
from public.profiles p
where not exists(select 1 from public.tenant_memberships m where m.tenant_id=p.tenant_id and m.user_id=p.id)
on conflict(tenant_id,user_id) do nothing;
