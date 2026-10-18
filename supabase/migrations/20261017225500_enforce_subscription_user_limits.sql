-- Enforce subscription seat limits at database level across all membership writers.
-- Customer role does not consume team seats. Existing active staff remain valid.
-- Uses tenant row lock to serialize concurrent membership creation/reactivation.
create or replace function public.enforce_subscription_user_limit()
returns trigger language plpgsql security definer set search_path=public as $$
declare allowed_users integer; current_users integer;
begin
  if new.is_active is distinct from true or new.role='client' then return new; end if;
  if tg_op='UPDATE' and old.tenant_id=new.tenant_id and old.is_active=true and old.role<>'client' then return new; end if;
  perform 1 from public.tenants where id=new.tenant_id for update;
  select (p.limits->>'users')::integer into allowed_users
  from public.subscriptions s join public.subscription_plans p on p.id=s.plan_id
  where s.tenant_id=new.tenant_id and s.status='active' limit 1;
  if allowed_users is null or allowed_users<=0 then return new; end if;
  select count(*) into current_users from public.tenant_memberships m
  where m.tenant_id=new.tenant_id and m.is_active=true and m.role<>'client';
  if current_users>=allowed_users then
    raise exception 'Limite do plano atingido: máximo de % usuários ativos.',allowed_users using errcode='check_violation';
  end if;
  return new;
end;$$;
drop trigger if exists enforce_subscription_user_limit_trigger on public.tenant_memberships;
create trigger enforce_subscription_user_limit_trigger
before insert or update of is_active,role,tenant_id on public.tenant_memberships
for each row execute function public.enforce_subscription_user_limit();
