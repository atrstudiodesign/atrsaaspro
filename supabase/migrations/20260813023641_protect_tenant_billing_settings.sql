create or replace function public.protect_tenant_managed_settings()
returns trigger
language plpgsql
security definer
set search_path=public
as $$
begin
  if auth.role()='authenticated' and not public.is_super_admin() then
    new.settings := jsonb_set(coalesce(new.settings,'{}'::jsonb),'{subscription_required}',coalesce(old.settings->'subscription_required','false'::jsonb),true);
  end if;
  return new;
end;
$$;

drop trigger if exists trg_protect_tenant_managed_settings on public.tenants;
create trigger trg_protect_tenant_managed_settings
before update of settings on public.tenants
for each row execute function public.protect_tenant_managed_settings();
