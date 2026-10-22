update public.proposal_templates pt
set site_url='https://atrstudio.com.br/servicos/consultoria-estrategica', updated_at=now()
from public.tenants t
where pt.tenant_id=t.id and t.name='ATR Studio' and pt.name='Consultoria Digital Estratégica';

update public.proposal_templates pt
set site_url='https://atrstudio.com.br/servicos/meta-google-ads', updated_at=now()
from public.tenants t
where pt.tenant_id=t.id and t.name='ATR Studio' and pt.name='Meta Ads — Campanhas';

insert into public.proposal_templates
  (tenant_id,name,category,description,default_items,default_terms,default_notes,payment_method,delivery_days,warranty_days,active,site_url,contract_title,contract_terms,acceptance_terms)
select
  t.id,
  'Design Gráfico & Web',
  'Design & Branding',
  'Peças digitais, materiais comerciais, interfaces e aplicações visuais conforme escopo aprovado.',
  '[{"description":"Design Gráfico & Web","quantity":1,"unit_price":0}]'::jsonb,
  'Quantidade de peças, formatos, revisões e aplicações seguem o escopo aprovado. Mudanças de briefing, novas peças ou variações adicionais poderão ser orçadas separadamente.',
  '',
  '50% na aprovação e 50% na entrega',
  10,
  30,
  true,
  'https://atrstudio.com.br/servicos/design-grafico-web',
  'Contrato de Serviços de Design Gráfico e Web',
  'Objeto: criação de peças gráficas, interfaces e aplicações digitais descritas na proposta. O cliente deverá fornecer briefing, conteúdos, referências, materiais e aprovações. A quantidade de conceitos, peças, formatos e revisões é limitada ao escopo contratado. Mudanças de briefing após aprovação, novas variações, adaptações extras ou arquivos não previstos poderão ser objeto de orçamento adicional. Materiais, imagens, fontes e licenças de terceiros somente estão incluídos quando expressamente indicados.',
  'O aceite confirma o briefing, as entregas, formatos, quantidade de revisões, cronograma, valores e responsabilidade do cliente pelos conteúdos e direitos dos materiais fornecidos.'
from public.tenants t
where t.name='ATR Studio'
and not exists (
  select 1 from public.proposal_templates pt
  where pt.tenant_id=t.id and pt.name='Design Gráfico & Web'
);