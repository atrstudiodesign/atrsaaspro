-- Trusted enrollments for the direct public signup; existing companies are not backfilled.
create table public.tenant_direct_trial_enrollments (
 tenant_id uuid primary key references public.tenants(id) on delete cascade,
 expires_at timestamptz not null
);
alter table public.tenant_direct_trial_enrollments enable row level security;
revoke all on public.tenant_direct_trial_enrollments from public, anon, authenticated, service_role;

create function public.tenant_demo_expiry(target_tenant uuid)
returns timestamptz language sql stable security definer set search_path = '' as $$
 select coalesce(e.expires_at,t.created_at + interval '168 hours')
   from public.tenants t left join public.tenant_direct_trial_enrollments e on e.tenant_id=t.id
 where t.id=target_tenant and t.status='trial'
   and coalesce((t.settings->>'subscription_required')::boolean,false)
   and t.created_at<=now()
   and coalesce(e.expires_at,t.created_at + interval '168 hours')>now()
   and not exists(select 1 from public.subscriptions s where s.tenant_id=t.id and s.status='active');
$$;
revoke execute on function public.tenant_demo_expiry(uuid) from public, anon, authenticated;
grant execute on function public.tenant_demo_expiry(uuid) to service_role;

create or replace function public.tenant_demo_active(target_tenant uuid)
returns boolean language sql stable security definer set search_path = '' as $$
 select public.tenant_demo_expiry(target_tenant) is not null;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$ declare new_tenant_id uuid; company_name text; person_name text; niche text; begin company_name := coalesce(nullif(new.raw_user_meta_data->>'company',''),'Minha empresa'); person_name := coalesce(nullif(new.raw_user_meta_data->>'name',''),nullif(split_part(coalesce(new.email,''),'@',1),''),'Usuário'); niche := coalesce(nullif(new.raw_user_meta_data->>'niche_code',''),'servicos'); if not exists(select 1 from public.niches where code=niche) then niche := 'servicos'; end if; insert into public.tenants(name,niche_code,status,email,settings,brand) values(company_name,niche,'trial',coalesce(new.email,''),jsonb_build_object('subscription_required',true,'onboarding_completed',false),jsonb_build_object('accent_color','#00C853','logo_url','')) returning id into new_tenant_id; if new.raw_app_meta_data->>'atr_direct_trial'='v30' then insert into public.tenant_direct_trial_enrollments(tenant_id,expires_at) select id,created_at + interval '720 hours' from public.tenants where id=new_tenant_id; end if; insert into public.profiles(id,user_id,tenant_id,active_tenant_id,name,nome,email,role,is_super_admin,permissions) values(new.id,new.id,new_tenant_id,new_tenant_id,person_name,person_name,coalesce(new.email,''),'admin',false,'{}'::jsonb); insert into public.tenant_memberships(tenant_id,user_id,role,is_active,permissions) values(new_tenant_id,new.id,'owner',true,'{}'::jsonb) on conflict(tenant_id,user_id) do update set role='owner',is_active=true; return new; end; $function$;
