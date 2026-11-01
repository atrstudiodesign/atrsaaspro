create or replace function public.atr_hunter_verify_webhook_signature(p_raw text,p_timestamp text,p_signature text)
returns boolean
language plpgsql
security invoker
set search_path=''
as $$
declare refs jsonb; ref text; secret text; ts bigint; expected text;
begin
 if p_raw is null or p_timestamp is null or p_signature is null then return false; end if;
 if p_timestamp !~ '^[0-9]{10,13}$' then return false; end if;
 ts:=p_timestamp::bigint;
 if ts>1000000000000 then ts:=ts/1000; end if;
 if abs(extract(epoch from now())::bigint-ts)>300 then return false; end if;
 select secret_refs into refs from public.platform_integrations where provider='lead_hunter';
 ref:=refs->>'hunter_webhook_secret';
 if coalesce(ref,'')='' then return false; end if;
 secret:=public.read_integration_secret(ref);
 if coalesce(secret,'')='' then return false; end if;
 expected:=encode(extensions.hmac(convert_to(p_timestamp||'.'||p_raw,'UTF8'),convert_to(secret,'UTF8'),'sha256'),'hex');
 return length(p_signature)=length(expected) and lower(p_signature)=expected;
exception when others then
 return false;
end $$;
revoke all on function public.atr_hunter_verify_webhook_signature(text,text,text) from public,anon,authenticated;
grant execute on function public.atr_hunter_verify_webhook_signature(text,text,text) to service_role;