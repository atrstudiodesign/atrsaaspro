create or replace function public.store_integration_secret(secret_name text, secret_value text)
returns uuid
language plpgsql
security definer
set search_path=public,vault
as $$
declare existing_id uuid; new_id uuid;
begin
  if auth.role() <> 'service_role' then raise exception 'forbidden'; end if;
  select id into existing_id from vault.secrets where name=secret_name limit 1;
  if existing_id is not null then
    perform vault.update_secret(existing_id, secret_value, secret_name, null);
    return existing_id;
  end if;
  select vault.create_secret(secret_value, secret_name, null) into new_id;
  return new_id;
end;$$;

create or replace function public.read_integration_secret(secret_name text)
returns text
language plpgsql
security definer
set search_path=public,vault
as $$
declare result text;
begin
  if auth.role() <> 'service_role' then raise exception 'forbidden'; end if;
  select decrypted_secret into result from vault.decrypted_secrets where name=secret_name limit 1;
  return result;
end;$$;

revoke all on function public.store_integration_secret(text,text) from public, anon, authenticated;
revoke all on function public.read_integration_secret(text) from public, anon, authenticated;
grant execute on function public.store_integration_secret(text,text) to service_role;
grant execute on function public.read_integration_secret(text) to service_role;
