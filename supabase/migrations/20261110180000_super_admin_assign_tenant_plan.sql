create or replace function public.admin_assign_tenant_plan(target_tenant uuid,target_plan uuid,target_status text,change_reason text) returns jsonb language plpgsql security definer set search_path=public as $$
declare actor_id uuid:=auth.uid(); before_sub jsonb; result_sub public.subscriptions;
begin
if not exists(select 1 from public.profiles where id=actor_id and is_super_admin and lower(email)='tramposshop@gmail.com') then raise exception 'Acesso exclusivo do Super Admin autorizado' using errcode='42501'; end if;
if target_status not in ('trial','active','past_due','suspended','cancelled') or length(trim(coalesce(change_reason,'')))<5 then raise exception 'Status ou motivo inválido'; end if;
perform 1 from public.tenants where id=target_tenant for update; if not found then raise exception 'Empresa não encontrada'; end if;
perform 1 from public.subscription_plans where id=target_plan and active; if not found then raise exception 'Plano inválido'; end if;
select to_jsonb(s) into before_sub from public.subscriptions s where tenant_id=target_tenant;
insert into public.subscriptions(tenant_id,plan_id,status,trial_ends_at,updated_at) values(target_tenant,target_plan,target_status,case when target_status='trial' then now()+interval '7 days' else null end,now()) on conflict(tenant_id) do update set plan_id=excluded.plan_id,status=excluded.status,trial_ends_at=case when excluded.status='trial' then coalesce(subscriptions.trial_ends_at,excluded.trial_ends_at) else subscriptions.trial_ends_at end,updated_at=now() returning * into result_sub;
update public.tenants set status=target_status where id=target_tenant;
insert into public.audit_logs(tenant_id,actor_id,action,entity_type,entity_id,metadata) values(target_tenant,actor_id,'subscription.admin_assign','subscription',result_sub.id::text,jsonb_build_object('before',before_sub,'after',to_jsonb(result_sub),'reason',trim(change_reason),'provider_billing_changed',false));
return to_jsonb(result_sub);
end; $$;
revoke all on function public.admin_assign_tenant_plan(uuid,uuid,text,text) from public,anon;
grant execute on function public.admin_assign_tenant_plan(uuid,uuid,text,text) to authenticated;