alter table public.proposals
  add column if not exists document_kind text not null default 'proposal',
  add column if not exists archived_at timestamptz,
  add column if not exists accepted_at timestamptz,
  add column if not exists acceptance_name text not null default '',
  add column if not exists acceptance_tax_id text not null default '',
  add column if not exists acceptance_source text not null default '';

do $$ begin
  alter table public.proposals add constraint proposals_document_kind_check check (document_kind in ('proposal','budget'));
exception when duplicate_object then null; end $$;

create index if not exists proposals_tenant_archived_idx on public.proposals(tenant_id, archived_at, created_at desc);

alter table public.proposal_templates
  add column if not exists site_url text not null default '',
  add column if not exists contract_title text not null default '',
  add column if not exists contract_terms text not null default '',
  add column if not exists acceptance_terms text not null default '';

update public.proposal_templates pt
set
  site_url = v.site_url,
  contract_title = v.contract_title,
  contract_terms = v.contract_terms,
  acceptance_terms = v.acceptance_terms,
  updated_at = now()
from public.tenants t
cross join (values
('Site Institucional','https://atrstudio.com.br/web-sites','Contrato de Prestação de Serviços de Desenvolvimento de Site','Objeto: planejamento, design e desenvolvimento do site conforme escopo aprovado. O cliente deverá fornecer conteúdos, acessos, dados e aprovações necessários. Alterações fora do escopo, integrações não previstas e novas páginas poderão ser objeto de orçamento adicional. O prazo começa após recebimento do briefing, materiais e pagamento inicial. A publicação depende da aprovação do cliente e das credenciais de domínio/hospedagem. Garantias cobrem correções de defeitos do escopo entregue, não novas funcionalidades, conteúdo de terceiros ou alterações externas.','Ao aprovar e assinar, o cliente declara que leu o escopo, valores, prazo, responsabilidades, condições de pagamento e política de alterações.'),
('Site Premium + E-commerce','https://atrstudio.com.br/ecommerce','Contrato de Desenvolvimento de E-commerce e Integrações','Objeto: desenvolvimento de loja virtual conforme plataforma, catálogo, layout, checkout e integrações descritos na proposta. O cliente é responsável por dados comerciais, produtos, preços, políticas, meios de pagamento, logística e credenciais. Taxas de plataforma, gateway, domínio, aplicativos e serviços de terceiros não estão incluídas salvo indicação expressa. Integrações dependem das APIs e regras dos respectivos fornecedores. Alterações de escopo e carga adicional de catálogo poderão ser orçadas separadamente.','O aceite confirma ciência sobre escopo, dependências de plataformas terceiras, valores, prazos, integrações e responsabilidades operacionais após a entrega.'),
('SEO Profissional Mensal','https://atrstudio.com.br/seo','Contrato de Serviços de SEO e Otimização Orgânica','Objeto: diagnóstico, SEO técnico, conteúdo, arquitetura, recomendações e acompanhamento conforme plano contratado. Não existe garantia de posição específica, volume de tráfego ou prazo de indexação, pois mecanismos de busca e concorrência são fatores externos. O cliente autoriza alterações previamente acordadas e deve fornecer acessos necessários. O serviço recorrente cobre o ciclo mensal contratado e atividades fora do escopo serão tratadas separadamente.','O aceite confirma ciência de que SEO é processo contínuo, sem promessa de posição garantida, e que resultados dependem de fatores técnicos, concorrenciais e dos mecanismos de busca.'),
('Meta Ads — Campanhas','https://atrstudio.com.br/gestao-de-trafego','Contrato de Gestão de Tráfego Pago e Meta Ads','Objeto: planejamento, configuração, acompanhamento e otimização das campanhas previstas. A verba de mídia é paga diretamente às plataformas e não integra os honorários, salvo indicação expressa. O cliente é responsável por oferta, atendimento, estoque, preços, políticas e veracidade das informações. Bloqueios, reprovações, disponibilidade de conta e mudanças de plataforma são fatores externos.','O aceite confirma ciência sobre separação entre honorários e verba de mídia, ausência de garantia de vendas e dependência das políticas das plataformas.'),
('Identidade Visual Completa','https://atrstudio.com.br/servicos/branding-identidade','Contrato de Branding e Identidade Visual','Objeto: criação de identidade visual e aplicações definidas no escopo. O número de conceitos, revisões e peças é o indicado na proposta. Solicitações após aprovação ou fora do escopo podem gerar novo orçamento. Arquivos finais serão entregues após a quitação das condições contratadas. Materiais de terceiros, fontes pagas e registros de marca não estão incluídos salvo indicação expressa.','O aceite confirma aprovação do escopo criativo, quantidade de revisões, cronograma, valores e regras de entrega dos arquivos finais.'),
('Google Maps / Business','https://atrstudio.com.br/servicos/google-maps-business','Contrato de Otimização de Perfil da Empresa no Google','Objeto: configuração, organização e otimização do Perfil da Empresa no Google conforme escopo. Aprovação, suspensão, verificação, exibição e posicionamento dependem das políticas e sistemas do Google. O cliente deverá fornecer dados empresariais verdadeiros, comprovantes e acessos quando necessários.','O aceite confirma ciência de que verificações, publicação e posicionamento dependem do Google e não podem ser garantidos pela prestadora.'),
('Gestão de Redes Sociais','https://atrstudio.com.br/social-media','Contrato de Gestão de Redes Sociais e Conteúdo','Objeto: planejamento editorial, produção e gestão dos canais definidos na proposta. Volume de peças, formatos, aprovações, captação e atendimento ao público seguem o escopo contratado. O cliente responde pela veracidade das informações, promoções, direitos de imagem e aprovações. Conteúdos não utilizados no ciclo não se acumulam salvo previsão expressa.','O aceite confirma o calendário, volume de entregas, fluxo de aprovação, canais atendidos e responsabilidades sobre informações e direitos de uso.'),
('Edição de Vídeos','https://atrstudio.com.br/servicos/edicao-de-videos','Contrato de Edição e Pós-Produção de Vídeo','Objeto: edição e pós-produção a partir dos materiais fornecidos pelo cliente. Prazo começa após recebimento de arquivos utilizáveis e briefing completo. Refação por mudança de briefing, substituição extensa de material ou novas versões fora do escopo poderá ser cobrada separadamente. O cliente responde pelos direitos de uso dos materiais enviados.','O aceite confirma briefing, formatos, duração, revisões previstas, prazo e responsabilidade pelos direitos dos materiais fornecidos.'),
('Consultoria Digital Estratégica','https://atrstudio.com.br/consultoria-digital','Contrato de Consultoria Digital Estratégica','Objeto: diagnóstico, recomendações, plano de ação e orientação estratégica conforme escopo. A consultoria não implica execução de serviços não contratados nem garantia de resultado comercial específico. O cliente deve fornecer informações corretas e implementar ou contratar as ações necessárias após as recomendações.','O aceite confirma ciência de que a consultoria entrega análise e direcionamento, enquanto implementação e resultados dependem das decisões e execuções subsequentes.')
) as v(name,site_url,contract_title,contract_terms,acceptance_terms)
where pt.tenant_id=t.id and t.name='ATR Studio' and pt.name=v.name;


insert into public.proposal_templates
  (tenant_id,name,category,description,default_items,default_terms,default_notes,payment_method,delivery_days,warranty_days,active,site_url,contract_title,contract_terms,acceptance_terms)
select
  t.id,v.name,v.category,v.description,v.default_items::jsonb,v.default_terms,v.default_notes,v.payment_method,v.delivery_days,v.warranty_days,true,v.site_url,v.contract_title,v.contract_terms,v.acceptance_terms
from public.tenants t
cross join (values
('Google Ads — Gestão de Campanhas','Mídia paga','Planejamento, configuração, gestão e otimização de campanhas Google Ads.','[{"description":"Gestão de Google Ads","quantity":1,"unit_price":0}]','Verba de mídia, taxas e cobranças da plataforma não estão incluídas nos honorários, salvo indicação expressa.','','Mensal antecipado',5,30,'https://atrstudio.com.br/google-ads','Contrato de Gestão de Google Ads','Objeto: planejamento, configuração, acompanhamento e otimização de campanhas Google Ads conforme escopo. A verba é paga diretamente à plataforma. O cliente responde por oferta, atendimento, preços, estoque, políticas e veracidade dos dados. Suspensões, reprovações, concorrência e mudanças de plataforma são fatores externos.','O aceite confirma ciência sobre honorários separados da verba de mídia, políticas do Google e ausência de garantia de vendas ou posição específica.'),
('Gestão de Tráfego Pago','Mídia paga','Gestão de aquisição paga em Google, Meta e canais previstos no plano.','[{"description":"Gestão de Tráfego Pago","quantity":1,"unit_price":0}]','Canais, verba, criativos, páginas e metas devem ser definidos no escopo aprovado.','','Mensal antecipado',5,30,'https://atrstudio.com.br/gestao-de-trafego','Contrato de Gestão de Tráfego Pago','Objeto: gestão dos canais de mídia definidos na proposta, com planejamento, mensuração e otimização. Verba de mídia é separada dos honorários. Criativos, landing pages e integrações somente estão incluídos quando expressamente descritos.','O aceite confirma os canais contratados, metas operacionais, verba separada, responsabilidades do cliente e ausência de garantia de resultado comercial específico.'),
('Landing Page de Conversão','Sites','Landing page focada em campanha, oferta, geração de leads e mensuração.','[{"description":"Landing Page de Conversão","quantity":1,"unit_price":0}]','Copy, seções, integrações e tracking seguem o escopo aprovado. Alterações estruturais posteriores podem gerar orçamento adicional.','','50% na aprovação e 50% na entrega',10,90,'https://atrstudio.com.br/landing-pages-conversao','Contrato de Desenvolvimento de Landing Page','Objeto: planejamento, design e desenvolvimento da landing page descrita na proposta. Conteúdo, oferta, integrações, formulários e tracking seguem o escopo aprovado. O cliente deve fornecer materiais, acessos e aprovações. Alterações de objetivo, estrutura ou integrações após aprovação poderão ser orçadas separadamente.','O aceite confirma escopo, oferta, integrações, prazo, valores e responsabilidade do cliente pelos dados e conteúdo fornecidos.'),
('Marketing Digital Integrado','Marketing','Operação integrada de presença, aquisição, conteúdo e mensuração conforme escopo.','[{"description":"Marketing Digital Integrado","quantity":1,"unit_price":0}]','Somente os canais e entregas expressamente descritos estão incluídos. Serviços de terceiros e verba de mídia são separados quando aplicável.','','Mensal antecipado',10,30,'https://atrstudio.com.br/servicos/marketing-digital','Contrato de Serviços de Marketing Digital','Objeto: execução integrada dos serviços de marketing especificados na proposta. O cronograma e volume de entregas seguem o plano contratado. Plataformas de terceiros, verba de mídia, produção externa e demandas fora do escopo não estão incluídas salvo indicação expressa.','O aceite confirma os canais, entregas, responsabilidades, prazos, condições financeiras e limites do escopo mensal ou de projeto.'),
('Consultoria CNPJ e Abertura de Empresa','Consultoria','Orientação e acompanhamento de abertura ou regularização empresarial conforme escopo.','[{"description":"Consultoria para abertura / regularização empresarial","quantity":1,"unit_price":0}]','Taxas públicas, honorários contábeis externos, certificados e exigências de órgãos não estão incluídos salvo indicação expressa.','','À vista',10,0,'https://atrstudio.com.br/consultoria-cnpj','Contrato de Consultoria para Abertura e Regularização Empresarial','Objeto: orientação e acompanhamento das etapas definidas na proposta. Prazos dependem de documentação, atividade, município, juntas, Receita Federal e demais órgãos. Taxas e serviços de terceiros são cobrados separadamente salvo previsão expressa.','O aceite confirma ciência sobre dependências documentais e de órgãos públicos, custos externos e ausência de garantia de prazo quando a etapa depende de terceiros.')
) as v(name,category,description,default_items,default_terms,default_notes,payment_method,delivery_days,warranty_days,site_url,contract_title,contract_terms,acceptance_terms)
where t.name='ATR Studio'
and not exists (
  select 1 from public.proposal_templates pt where pt.tenant_id=t.id and pt.name=v.name
);


create table if not exists public.commercial_contracts (
  id uuid primary key default gen_random_uuid(),
  tenant_id uuid not null references public.tenants(id) on delete cascade,
  proposal_id uuid not null references public.proposals(id) on delete restrict,
  client_id uuid references public.clients(id) on delete set null,
  template_id uuid references public.proposal_templates(id) on delete set null,
  contract_number text not null,
  version integer not null check (version > 0),
  title text not null,
  client_name text not null,
  contract_type text not null default 'Prestação de Serviços',
  service_category text not null default '',
  scope text not null default '',
  contract_terms text not null default '',
  acceptance_terms text not null default '',
  payment_method text not null default '',
  payment_terms text not null default '',
  delivery_days integer,
  start_forecast date,
  warranty_days integer,
  valid_until date,
  items jsonb not null default '[]'::jsonb,
  subtotal numeric not null default 0,
  discount numeric not null default 0,
  total numeric not null default 0,
  notes text not null default '',
  status text not null default 'draft',
  signer_name text not null default '',
  signer_tax_id text not null default '',
  signature_data text not null default '',
  signed_at timestamptz,
  acceptance_source text not null default '',
  archived_at timestamptz,
  source_snapshot jsonb not null default '{}'::jsonb,
  created_by uuid references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (tenant_id, proposal_id, version),
  unique (tenant_id, contract_number)
);

alter table public.commercial_contracts enable row level security;
drop policy if exists commercial_contracts_select on public.commercial_contracts;
create policy commercial_contracts_select on public.commercial_contracts
  for select to authenticated
  using (public.user_can_access_tenant(tenant_id));
drop policy if exists commercial_contracts_write on public.commercial_contracts;
create policy commercial_contracts_write on public.commercial_contracts
  for all to authenticated
  using (public.tenant_has_permission(tenant_id,'crm.write'))
  with check (public.tenant_has_permission(tenant_id,'crm.write'));

create index if not exists commercial_contracts_tenant_status_idx
  on public.commercial_contracts(tenant_id,status,archived_at,created_at desc);
create index if not exists commercial_contracts_client_idx
  on public.commercial_contracts(tenant_id,client_id,created_at desc);

create or replace function public.create_contract_snapshot(p_proposal_id uuid)
returns public.commercial_contracts
language plpgsql
security definer
set search_path=public
as $contract$
declare
  tid uuid := public.current_tenant_id();
  p public.proposals%rowtype;
  tpl public.proposal_templates%rowtype;
  v_version integer;
  v_items jsonb;
  v_contract public.commercial_contracts%rowtype;
begin
  if tid is null then raise exception 'Empresa ativa não encontrada.'; end if;
  if not public.tenant_has_permission(tid,'crm.write') then
    raise exception 'Sem permissão para gerar contrato.' using errcode='42501';
  end if;

  select * into p from public.proposals
  where id=p_proposal_id and tenant_id=tid;
  if p.id is null then raise exception 'Proposta não encontrada.'; end if;

  if p.template_id is not null then
    select * into tpl from public.proposal_templates
    where id=p.template_id and tenant_id=tid;
  end if;

  perform pg_advisory_xact_lock(hashtextextended(p_proposal_id::text, 0));
  select coalesce(max(version),0)+1 into v_version
  from public.commercial_contracts
  where tenant_id=tid and proposal_id=p_proposal_id;

  select coalesce(jsonb_agg(
    jsonb_build_object(
      'service_id',pi.service_id,
      'description',pi.description,
      'quantity',pi.quantity,
      'unit_price',pi.unit_price,
      'total',pi.total,
      'sort_order',pi.sort_order
    ) order by pi.sort_order,pi.id
  ),'[]'::jsonb) into v_items
  from public.proposal_items pi
  where pi.tenant_id=tid and pi.proposal_id=p_proposal_id;

  insert into public.commercial_contracts(
    tenant_id,proposal_id,client_id,template_id,contract_number,version,title,client_name,
    contract_type,service_category,scope,contract_terms,acceptance_terms,payment_method,
    payment_terms,delivery_days,start_forecast,warranty_days,valid_until,items,subtotal,
    discount,total,notes,status,source_snapshot,created_by
  ) values (
    tid,p.id,p.client_id,p.template_id,
    concat('CTR-',coalesce(p.number::text,upper(substr(replace(p.id::text,'-',''),1,8))),'-V',v_version),
    v_version,p.title,p.client_name,
    coalesce(nullif(tpl.contract_title,''),'Contrato de Prestação de Serviços'),
    coalesce(tpl.category,''),p.scope,
    coalesce(nullif(tpl.contract_terms,''),p.terms),
    coalesce(nullif(tpl.acceptance_terms,''),'O aceite confirma ciência e concordância com o escopo, valores, prazos e condições deste instrumento.'),
    p.payment_method,p.payment_terms,p.delivery_days,p.start_forecast,p.warranty_days,p.valid_until,
    v_items,p.subtotal,p.discount,p.total,p.notes,'draft',
    jsonb_build_object(
      'proposal',to_jsonb(p),
      'template',case when tpl.id is null then null else to_jsonb(tpl) end,
      'captured_at',now()
    ),
    auth.uid()
  )
  returning * into v_contract;

  return v_contract;
end;
$contract$;
revoke all on function public.create_contract_snapshot(uuid) from public,anon;
grant execute on function public.create_contract_snapshot(uuid) to authenticated;

comment on column public.proposals.document_kind is 'Tipo comercial de origem: proposal ou budget.';
comment on column public.proposals.archived_at is 'Arquivamento reversível; registros assinados/aprovados devem ser preservados.';
