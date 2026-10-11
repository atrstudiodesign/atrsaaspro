create or replace function public.store_integration_secret(secret_name text, secret_value text)
returns uuid
language plpgsql
security definer
set search_path=public,vault
as $$
declare
  existing_id uuid;
  new_id uuid;
  secret_description text := 'ATR SAAS integration secret';
begin
  if auth.role() <> 'service_role' then
    raise exception 'forbidden';
  end if;

  select id into existing_id
  from vault.secrets
  where name = secret_name
  limit 1;

  if existing_id is not null then
    perform vault.update_secret(existing_id, secret_value, secret_name, secret_description, null);
    return existing_id;
  end if;

  select vault.create_secret(secret_value, secret_name, secret_description, null)
  into new_id;
  return new_id;
end;
$$;

revoke all on function public.store_integration_secret(text,text) from public, anon, authenticated;
grant execute on function public.store_integration_secret(text,text) to service_role;
