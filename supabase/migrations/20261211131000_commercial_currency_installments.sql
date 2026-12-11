-- Keep document values, items and payment metadata in one transaction.
create or replace function public.save_commercial_document(p_document jsonb,p_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
 tid uuid := public.current_tenant_id();
 old_row public.proposals%rowtype;
 saved public.proposals%rowtype;
 result jsonb;
 doc_id uuid;
 curr text;
 parts integer;
 kind text;
begin
 if tid is null or not coalesce(public.tenant_has_permission(tid,'crm.write'),false) then
  raise exception 'Sem permissão para salvar documento.' using errcode='42501';
 end if;
 if jsonb_typeof(p_document) is distinct from 'object' then raise exception 'Documento inválido'; end if;
 if p_id is not null then
  select * into old_row from public.proposals where id=p_id and tenant_id=tid for update;
  if not found then raise exception 'Documento não encontrado'; end if;
 end if;
 curr := case when p_document ? 'currency' then upper(nullif(p_document->>'currency','')) when p_id is null then 'BRL' else old_row.currency end;
 parts := case when p_document ? 'installments' then nullif(p_document->>'installments','')::integer when p_id is null then 1 else old_row.installments end;
 kind := coalesce(p_document->>'document_kind',old_row.document_kind,'proposal');
 if curr is not null and curr not in ('BRL','EUR','USD') then raise exception 'Moeda inválida'; end if;
 if parts is not null and parts not between 1 and 36 then raise exception 'Parcelamento deve estar entre 1 e 36'; end if;
 if kind not in ('budget','proposal') then raise exception 'Tipo inválido'; end if;
 if p_id is not null and (old_row.signed_at is not null or exists(select 1 from public.commercial_contracts c where c.tenant_id=tid and c.proposal_id=p_id and c.status in ('signed','active'))) and
 (curr is distinct from old_row.currency or parts is distinct from old_row.installments) then
  raise exception 'Moeda e parcelamento de documento assinado não podem ser alterados. Crie uma revisão.';
 end if;
 if p_id is null then
  result := public.create_commercial_proposal(coalesce(p_document->>'title',''),coalesce(p_document->>'client_name',''),nullif(p_document->>'client_id','')::uuid,nullif(p_document->>'opportunity_id','')::uuid,nullif(p_document->>'valid_until','')::date,coalesce(nullif(p_document->>'discount','')::numeric,0),coalesce(p_document->>'notes',''),coalesce(p_document->>'terms',''),coalesce(p_document->>'scope',''),coalesce(p_document->>'payment_method',''),nullif(p_document->>'delivery_days','')::integer,nullif(p_document->>'start_forecast','')::date,nullif(p_document->>'warranty_days','')::integer,coalesce(p_document->>'payment_terms',''),coalesce(p_document->>'internal_notes',''),nullif(p_document->>'template_id','')::uuid,coalesce(p_document->'items','[]'::jsonb));
 else
  result := public.update_commercial_proposal(p_id,coalesce(p_document->>'title',''),coalesce(p_document->>'client_name',''),nullif(p_document->>'client_id','')::uuid,nullif(p_document->>'opportunity_id','')::uuid,nullif(p_document->>'valid_until','')::date,coalesce(nullif(p_document->>'discount','')::numeric,0),coalesce(p_document->>'notes',''),coalesce(p_document->>'terms',''),coalesce(p_document->>'scope',''),coalesce(p_document->>'payment_method',''),nullif(p_document->>'delivery_days','')::integer,nullif(p_document->>'start_forecast','')::date,nullif(p_document->>'warranty_days','')::integer,coalesce(p_document->>'payment_terms',''),coalesce(p_document->>'internal_notes',''),nullif(p_document->>'template_id','')::uuid,coalesce(p_document->'items','[]'::jsonb));
 end if;
 doc_id := (result->'proposal'->>'id')::uuid;
 if doc_id is null then raise exception 'Documento não salvo'; end if;
 update public.proposals set
  document_kind=kind,currency=curr,installments=parts,
  exchange_rate=case when currency is distinct from curr then null else exchange_rate end,
  exchange_rate_at=case when currency is distinct from curr then null else exchange_rate_at end,
  exchange_rate_source=case when currency is distinct from curr then null else exchange_rate_source end
 where id=doc_id and tenant_id=tid returning * into saved;
 if not found then raise exception 'Documento não encontrado após gravação'; end if;
 return jsonb_set(result,'{proposal}',to_jsonb(saved),true);
end;
$$;
revoke all on function public.save_commercial_document(jsonb,uuid) from public,anon;
grant execute on function public.save_commercial_document(jsonb,uuid) to authenticated;
