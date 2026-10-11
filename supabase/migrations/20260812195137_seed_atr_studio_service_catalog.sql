with atr as (
  select tenant_id from public.profiles where lower(email)='tramposshop@gmail.com' limit 1
), seed(code,name,category,description,unit,base_price,recurring,metadata) as (
 values
 ('site_profissional','Criação de Sites','Web & Tecnologia','Sites profissionais, responsivos e preparados para SEO.','projeto',0::numeric,false,'{"source_url":"atrstudio.com.br","scope":"site institucional e landing pages"}'::jsonb),
 ('seo_profissional','SEO & Tráfego Orgânico','Marketing Digital','Estrutura, conteúdo e visibilidade orgânica no Google.','mês',0::numeric,true,'{"source_url":"atrstudio.com.br"}'::jsonb),
 ('google_ads','Google Ads','Mídia Paga','Campanhas orientadas a intenção, oportunidades, leads e vendas.','mês',0::numeric,true,'{"source_url":"atrstudio.com.br"}'::jsonb),
 ('gestao_trafego','Gestão de Tráfego','Mídia Paga','Planejamento, gestão e otimização de campanhas de performance.','mês',0::numeric,true,'{"source_url":"atrstudio.com.br"}'::jsonb),
 ('social_media','Social Media','Conteúdo & Redes Sociais','Gestão estratégica de redes sociais, conteúdo e presença digital.','mês',0::numeric,true,'{"source_url":"atrstudio.com.br"}'::jsonb),
 ('ecommerce','E-commerce','Web & Tecnologia','Lojas virtuais com foco em experiência, operação e conversão.','projeto',0::numeric,false,'{"source_url":"atrstudio.com.br"}'::jsonb),
 ('hosting_essencial','Hospedagem Essencial','Infraestrutura','Hospedagem com suporte, 1 projeto ativo e suporte via WhatsApp.','mês',59::numeric,true,'{"source_url":"atrstudio.com.br","plan":"Essencial"}'::jsonb),
 ('hosting_plus','Hospedagem Plus','Infraestrutura','Hospedagem com suporte, projetos ilimitados, atualizações mensais e suporte prioritário.','mês',79::numeric,true,'{"source_url":"atrstudio.com.br","plan":"Plus"}'::jsonb),
 ('hosting_premium','Hospedagem Premium','Infraestrutura','Hospedagem com suporte, projetos ilimitados, suporte prioritário e backups diários.','mês',97::numeric,true,'{"source_url":"atrstudio.com.br","plan":"Premium"}'::jsonb)
)
insert into public.service_catalog(tenant_id,code,name,category,description,unit,base_price,recurring,active,source,metadata)
select atr.tenant_id,seed.code,seed.name,seed.category,seed.description,seed.unit,seed.base_price,seed.recurring,true,'atrstudio.com.br',seed.metadata from atr cross join seed
on conflict(tenant_id,code) do update set name=excluded.name,category=excluded.category,description=excluded.description,unit=excluded.unit,base_price=excluded.base_price,recurring=excluded.recurring,active=true,source=excluded.source,metadata=excluded.metadata;
