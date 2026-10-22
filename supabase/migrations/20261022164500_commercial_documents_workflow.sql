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

comment on column public.proposals.document_kind is 'Tipo comercial de origem: proposal ou budget.';
comment on column public.proposals.archived_at is 'Arquivamento reversível; registros assinados/aprovados devem ser preservados.';
