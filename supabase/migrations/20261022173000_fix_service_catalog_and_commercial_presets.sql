create or replace function public.create_structured_proposal(
  p_title text,
  p_client_name text,
  p_client_id uuid default null,
  p_opportunity_id uuid default null,
  p_valid_until date default null,
  p_discount numeric default 0,
  p_notes text default '',
  p_terms text default '',
  p_items jsonb default '[]'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_tenant uuid := public.current_tenant_id();
  v_proposal public.proposals%rowtype;
  v_item jsonb;
  v_subtotal numeric := 0;
  v_qty numeric;
  v_price numeric;
  v_total numeric;
  v_service_id uuid;
begin
  if v_tenant is null then raise exception 'Empresa ativa não encontrada.'; end if;
  if not public.tenant_has_permission(v_tenant, 'crm.write') then
    raise exception 'Sem permissão para criar propostas.' using errcode='42501';
  end if;
  if nullif(trim(p_title),'') is null or nullif(trim(p_client_name),'') is null then
    raise exception 'Título e cliente são obrigatórios.';
  end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)=0 then
    raise exception 'Adicione pelo menos um item à proposta.';
  end if;
  if p_client_id is not null and not exists (
    select 1 from public.clients where id=p_client_id and tenant_id=v_tenant
  ) then raise exception 'Cliente inválido para esta empresa.'; end if;
  if p_opportunity_id is not null and not exists (
    select 1 from public.opportunities where id=p_opportunity_id and tenant_id=v_tenant
  ) then raise exception 'Oportunidade inválida para esta empresa.'; end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(coalesce(nullif(v_item->>'quantity','')::numeric,1),0);
    v_price := greatest(coalesce(nullif(v_item->>'unit_price','')::numeric,0),0);
    v_service_id := nullif(v_item->>'service_id','')::uuid;
    if v_service_id is not null and not exists (
      select 1 from public.service_catalog where id=v_service_id and tenant_id=v_tenant
    ) then raise exception 'Serviço inválido para esta empresa.'; end if;
    v_subtotal := v_subtotal + (v_qty * v_price);
  end loop;

  insert into public.proposals(tenant_id,client_id,opportunity_id,title,client_name,status,valid_until,subtotal,discount,total,notes,terms)
  values(v_tenant,p_client_id,p_opportunity_id,trim(p_title),trim(p_client_name),'draft',p_valid_until,v_subtotal,greatest(coalesce(p_discount,0),0),greatest(v_subtotal-greatest(coalesce(p_discount,0),0),0),coalesce(p_notes,''),coalesce(p_terms,''))
  returning * into v_proposal;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(coalesce(nullif(v_item->>'quantity','')::numeric,1),0);
    v_price := greatest(coalesce(nullif(v_item->>'unit_price','')::numeric,0),0);
    v_total := v_qty * v_price;
    insert into public.proposal_items(tenant_id,proposal_id,service_id,description,quantity,unit_price,total,sort_order)
    values(v_tenant,v_proposal.id,nullif(v_item->>'service_id','')::uuid,coalesce(nullif(trim(v_item->>'description'),''),'Item'),v_qty,v_price,v_total,coalesce(nullif(v_item->>'sort_order','')::integer,0));
  end loop;

  return jsonb_build_object('proposal',to_jsonb(v_proposal),'items',(
    select coalesce(jsonb_agg(to_jsonb(pi) order by pi.sort_order,pi.id),'[]'::jsonb)
    from public.proposal_items pi
    where pi.proposal_id=v_proposal.id and pi.tenant_id=v_tenant
  ));
end;
$$;

revoke execute on function public.create_structured_proposal(text,text,uuid,uuid,date,numeric,text,text,jsonb) from public, anon;
grant execute on function public.create_structured_proposal(text,text,uuid,uuid,date,numeric,text,text,jsonb) to authenticated;

create or replace function public.update_commercial_proposal(
  p_proposal_id uuid,
  p_title text,
  p_client_name text,
  p_client_id uuid default null,
  p_opportunity_id uuid default null,
  p_valid_until date default null,
  p_discount numeric default 0,
  p_notes text default '',
  p_terms text default '',
  p_scope text default '',
  p_payment_method text default '',
  p_delivery_days integer default null,
  p_start_forecast date default null,
  p_warranty_days integer default null,
  p_payment_terms text default '',
  p_internal_notes text default '',
  p_template_id uuid default null,
  p_items jsonb default '[]'::jsonb
) returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $$
declare
  tid uuid := public.current_tenant_id();
  v_proposal public.proposals%rowtype;
  v_item jsonb;
  v_subtotal numeric := 0;
  v_qty numeric;
  v_price numeric;
  v_total numeric;
  v_discount numeric := greatest(coalesce(p_discount,0),0);
begin
  if tid is null then raise exception 'Empresa ativa não encontrada.'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then raise exception 'Sem permissão para editar propostas.' using errcode='42501'; end if;
  if not exists(select 1 from public.proposals where id=p_proposal_id and tenant_id=tid) then raise exception 'Proposta não encontrada.'; end if;
  if nullif(trim(p_title),'') is null or nullif(trim(p_client_name),'') is null then raise exception 'Título e cliente são obrigatórios.'; end if;
  if jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items)=0 then raise exception 'Adicione pelo menos um item à proposta.'; end if;
  if p_client_id is not null and not exists(select 1 from public.clients where id=p_client_id and tenant_id=tid) then raise exception 'Cliente inválido para esta empresa.'; end if;
  if p_opportunity_id is not null and not exists(select 1 from public.opportunities where id=p_opportunity_id and tenant_id=tid) then raise exception 'Oportunidade inválida para esta empresa.'; end if;
  if p_template_id is not null and not exists(select 1 from public.proposal_templates where id=p_template_id and tenant_id=tid and active=true) then raise exception 'Template de proposta inválido para esta empresa.'; end if;

  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(coalesce(nullif(v_item->>'quantity','')::numeric,1),0);
    v_price := greatest(coalesce(nullif(v_item->>'unit_price','')::numeric,0),0);
    if nullif(v_item->>'service_id','') is not null and not exists(select 1 from public.service_catalog where id=(v_item->>'service_id')::uuid and tenant_id=tid) then raise exception 'Serviço inválido para esta empresa.'; end if;
    v_subtotal := v_subtotal + (v_qty * v_price);
  end loop;

  update public.proposals set
    client_id=p_client_id,
    opportunity_id=p_opportunity_id,
    title=trim(p_title),
    client_name=trim(p_client_name),
    valid_until=p_valid_until,
    subtotal=v_subtotal,
    discount=v_discount,
    total=greatest(v_subtotal-v_discount,0),
    notes=coalesce(p_notes,''),
    terms=coalesce(p_terms,''),
    scope=coalesce(p_scope,''),
    payment_method=coalesce(p_payment_method,''),
    delivery_days=p_delivery_days,
    start_forecast=p_start_forecast,
    warranty_days=p_warranty_days,
    payment_terms=coalesce(p_payment_terms,''),
    internal_notes=coalesce(p_internal_notes,''),
    template_id=p_template_id
  where id=p_proposal_id and tenant_id=tid
  returning * into v_proposal;

  delete from public.proposal_items where proposal_id=p_proposal_id and tenant_id=tid;
  for v_item in select value from jsonb_array_elements(p_items)
  loop
    v_qty := greatest(coalesce(nullif(v_item->>'quantity','')::numeric,1),0);
    v_price := greatest(coalesce(nullif(v_item->>'unit_price','')::numeric,0),0);
    v_total := v_qty * v_price;
    insert into public.proposal_items(tenant_id,proposal_id,service_id,description,quantity,unit_price,total,sort_order)
    values(tid,p_proposal_id,nullif(v_item->>'service_id','')::uuid,coalesce(nullif(trim(v_item->>'description'),''),'Item'),v_qty,v_price,v_total,coalesce(nullif(v_item->>'sort_order','')::integer,0));
  end loop;

  return jsonb_build_object('proposal',to_jsonb(v_proposal),'items',(select coalesce(jsonb_agg(to_jsonb(pi) order by pi.sort_order,pi.id),'[]'::jsonb) from public.proposal_items pi where pi.proposal_id=p_proposal_id and pi.tenant_id=tid));
end;
$$;
revoke all on function public.update_commercial_proposal(uuid,text,text,uuid,uuid,date,numeric,text,text,text,text,integer,date,integer,text,text,uuid,jsonb) from public;
grant execute on function public.update_commercial_proposal(uuid,text,text,uuid,uuid,date,numeric,text,text,text,text,integer,date,integer,text,text,uuid,jsonb) to authenticated;


alter table public.proposal_templates
  add column if not exists default_payment_terms text not null default '',
  add column if not exists validity_days integer not null default 7,
  add column if not exists payment_options jsonb not null default '[]'::jsonb;

update public.proposal_templates pt
set
  payment_method = v.payment_method,
  default_payment_terms = v.payment_terms,
  validity_days = v.validity_days,
  payment_options = v.payment_options::jsonb,
  updated_at = now()
from public.tenants t
cross join (values
('Site Institucional','PIX, boleto ou transferência','50% na aprovação e 50% na entrega',7,'["PIX à vista","50% PIX + 50% na entrega","Boleto à vista","Transferência bancária"]'),
('Site Premium + E-commerce','PIX, boleto ou transferência','50% na aprovação e 50% na entrega',7,'["PIX à vista","50% PIX + 50% na entrega","30% entrada + 70% na entrega","Boleto à vista"]'),
('SEO Profissional Mensal','PIX ou boleto','Mensal antecipado',7,'["PIX mensal antecipado","Boleto mensal antecipado","Trimestral antecipado"]'),
('Meta Ads — Campanhas','PIX ou boleto','Mensal antecipado; verba de mídia paga diretamente à plataforma',7,'["PIX mensal antecipado","Boleto mensal antecipado"]'),
('Google Ads — Gestão de Campanhas','PIX ou boleto','Mensal antecipado; verba de mídia paga diretamente ao Google',7,'["PIX mensal antecipado","Boleto mensal antecipado"]'),
('Gestão de Tráfego Pago','PIX ou boleto','Mensal antecipado; verba de mídia separada dos honorários',7,'["PIX mensal antecipado","Boleto mensal antecipado"]'),
('Gestão de Redes Sociais','PIX ou boleto','Mensal antecipado',7,'["PIX mensal antecipado","Boleto mensal antecipado","Trimestral antecipado"]'),
('Google Maps / Business','PIX ou boleto','À vista para implantação; recorrência mensal quando contratada',7,'["PIX à vista","Boleto à vista","Mensal antecipado"]'),
('Identidade Visual Completa','PIX, boleto ou transferência','50% na aprovação e 50% na entrega',7,'["PIX à vista","50% entrada + 50% na entrega","Boleto à vista"]'),
('Design Gráfico & Web','PIX, boleto ou transferência','50% na aprovação e 50% na entrega',7,'["PIX à vista","50% entrada + 50% na entrega","Boleto à vista"]'),
('Edição de Vídeos','PIX ou transferência','50% na aprovação e 50% na entrega',5,'["PIX à vista","50% entrada + 50% na entrega"]'),
('Consultoria Digital Estratégica','PIX ou transferência','À vista antes do início',5,'["PIX à vista","Transferência à vista"]'),
('Consultoria CNPJ e Abertura de Empresa','PIX ou transferência','À vista antes do protocolo/execução',5,'["PIX à vista","Transferência à vista"]'),
('Landing Page de Conversão','PIX, boleto ou transferência','50% na aprovação e 50% na entrega',7,'["PIX à vista","50% entrada + 50% na entrega","Boleto à vista"]'),
('Marketing Digital Integrado','PIX ou boleto','Mensal antecipado',7,'["PIX mensal antecipado","Boleto mensal antecipado","Trimestral antecipado"]')
) as v(name,payment_method,payment_terms,validity_days,payment_options)
where pt.tenant_id=t.id and t.name='ATR Studio' and pt.name=v.name;

comment on column public.proposal_templates.default_payment_terms is 'Condição comercial padrão aplicada ao orçamento/proposta.';
comment on column public.proposal_templates.validity_days is 'Validade padrão do orçamento/proposta em dias corridos.';
comment on column public.proposal_templates.payment_options is 'Opções de pagamento sugeridas para o serviço.';
