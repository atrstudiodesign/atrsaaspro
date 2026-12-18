-- Manual Agency access only. No subscription, plan, add-on purchase or seed is changed.
create table public.agency_admin_request_limits (
  actor_id uuid not null,
  is_write boolean not null,
  window_at timestamptz not null,
  used integer not null check (used>0),
  primary key(actor_id,is_write)
);
alter table public.agency_admin_request_limits enable row level security;
revoke all on table public.agency_admin_request_limits from public, anon, authenticated, service_role;

create function public.agency_admin_manual_v1(
 p_actor uuid,p_tenant uuid,p_command text,p_expected text default null,
 p_expiry timestamptz default null,p_reason text default null
)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare
 actor uuid := p_actor;
 bucket timestamptz := date_trunc('minute',clock_timestamp());
 now_at timestamptz := clock_timestamp();
 accepted integer;
 write_call boolean;
 current_grant public.agency_entitlement_grants%rowtype;
 old_state jsonb;
 new_state jsonb;
 tenant_state text;
 expected text;
 result jsonb;
begin
 if actor is null or not exists(
  select 1 from public.profiles p where p.id=actor and p.is_super_admin is true
  and lower(p.email)='tramposshop@gmail.com'
 ) then return jsonb_build_object('status',403); end if;
 if p_tenant is null or p_command is null or p_command not in ('read','grant','revoke') then
  return jsonb_build_object('status',400);
 end if;
 write_call := p_command<>'read';
 insert into public.agency_admin_request_limits as b(actor_id,is_write,window_at,used)
 values(actor,write_call,bucket,1)
 on conflict(actor_id,is_write) do update set
  window_at=excluded.window_at,used=case when b.window_at<excluded.window_at then 1 else b.used+1 end
 where b.window_at<excluded.window_at or
  (b.window_at=excluded.window_at and b.used<case when write_call then 5 else 30 end)
 returning used into accepted;
 if accepted is null then return jsonb_build_object('status',429); end if;

 if write_call then
  if p_expected is null or (p_expected<>'none' and p_expected !~ '^[a-f0-9]{32}$')
    or p_reason is null or p_reason not in ('verified_request','review','end_access')
    or (p_command='grant' and (p_expiry is null or p_expiry<=now_at or p_expiry>now_at+interval '365 days'))
    or (p_command='revoke' and p_expiry is not null)
  then return jsonb_build_object('status',400); end if;
  -- Serialize manual actions for a company and ensure it stays present through audit.
  select t.status into tenant_state from public.tenants t where t.id=p_tenant for update;
 else
  if p_expected is not null or p_expiry is not null or p_reason is not null then return jsonb_build_object('status',400); end if;
  select t.status into tenant_state from public.tenants t where t.id=p_tenant;
 end if;
 if not found then return jsonb_build_object('status',404); end if;
 if p_command='grant' and tenant_state<>'active' then return jsonb_build_object('status',409); end if;
 select * into current_grant from public.agency_entitlement_grants g
  where g.tenant_id=p_tenant and g.source='manual';
 old_state := case when found then jsonb_build_object(
  'valid_from',current_grant.valid_from,'expires_at',current_grant.expires_at,'revoked_at',current_grant.revoked_at
 ) end;
 -- Epoch form keeps the state tag independent of client or SQL timezone choices.
 expected := coalesce(md5(concat(extract(epoch from current_grant.valid_from),'|',
  extract(epoch from current_grant.expires_at),'|',extract(epoch from current_grant.revoked_at))), 'none');
 if old_state is null then expected:='none'; end if;
 if write_call and expected<>p_expected then return jsonb_build_object('status',409); end if;

 if p_command='grant' then
  insert into public.agency_entitlement_grants(tenant_id,source,valid_from,expires_at,revoked_at)
  values(p_tenant,'manual',now_at,p_expiry,null)
  on conflict(tenant_id,source) do update set valid_from=excluded.valid_from,
   expires_at=excluded.expires_at,revoked_at=null
  returning * into current_grant;
 elsif p_command='revoke' then
  if old_state is null or current_grant.revoked_at is not null or current_grant.expires_at<=now_at then
   return jsonb_build_object('status',409);
  end if;
  update public.agency_entitlement_grants set revoked_at=now_at where tenant_id=p_tenant and source='manual'
  returning * into current_grant;
 end if;
 new_state := case when current_grant.source='manual' then jsonb_build_object(
  'valid_from',current_grant.valid_from,'expires_at',current_grant.expires_at,'revoked_at',current_grant.revoked_at
 ) end;
 if write_call then
  insert into public.audit_logs(tenant_id,actor_id,action,entity_type,entity_id,metadata)
  values(p_tenant,actor,'agency.manual.'||p_command,'agency_entitlement',p_tenant::text,
   jsonb_build_object('source','manual','previous',old_state,'current',new_state,'reason_code',p_reason,'billing_changed',false));
 end if;
 result := jsonb_build_object(
  'status',200,'tenant_id',p_tenant,'tenant_active',tenant_state='active','grant',new_state,
  'active',coalesce(current_grant.revoked_at is null and current_grant.valid_from<=now_at and current_grant.expires_at>now_at,false),
  'version',case when new_state is null then 'none' else md5(concat(extract(epoch from current_grant.valid_from),'|',
   extract(epoch from current_grant.expires_at),'|',extract(epoch from current_grant.revoked_at))) end
 );
 return result;
end;
$$;
revoke all on function public.agency_admin_manual_v1(uuid,uuid,text,text,timestamptz,text) from public, anon, authenticated;
grant execute on function public.agency_admin_manual_v1(uuid,uuid,text,text,timestamptz,text) to service_role;
