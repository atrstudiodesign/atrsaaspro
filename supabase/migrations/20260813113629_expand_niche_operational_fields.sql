alter table public.tasks add column if not exists niche_data jsonb not null default '{}'::jsonb;
alter table public.tickets add column if not exists niche_data jsonb not null default '{}'::jsonb;
alter table public.opportunities add column if not exists niche_data jsonb not null default '{}'::jsonb;
alter table public.service_orders add column if not exists niche_data jsonb not null default '{}'::jsonb;

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'project_fields', jsonb_build_array(
 jsonb_build_object('key','site_address','label','Endereço da obra','type','text'),
 jsonb_build_object('key','engineer','label','Responsável técnico','type','text'),
 jsonb_build_object('key','art_number','label','ART / RRT','type','text'),
 jsonb_build_object('key','measurement_cycle','label','Ciclo de medição','type','text'),
 jsonb_build_object('key','physical_progress','label','Avanço físico (%)','type','number')
),
'task_fields', jsonb_build_array(
 jsonb_build_object('key','work_front','label','Frente de obra','type','text'),
 jsonb_build_object('key','discipline','label','Disciplina','type','select','options',jsonb_build_array('Civil','Elétrica','Hidráulica','Estrutural','Arquitetura','Outra')),
 jsonb_build_object('key','measured_quantity','label','Quantidade executada','type','number'),
 jsonb_build_object('key','measurement_unit','label','Unidade','type','text')
),
'opportunity_fields', jsonb_build_array(
 jsonb_build_object('key','site','label','Obra / local','type','text'),
 jsonb_build_object('key','scope_summary','label','Escopo técnico resumido','type','textarea')
)) where code='engenharia';

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'project_fields', jsonb_build_array(
 jsonb_build_object('key','plant','label','Planta / unidade','type','text'),
 jsonb_build_object('key','production_order','label','Ordem de produção','type','text'),
 jsonb_build_object('key','batch','label','Lote','type','text'),
 jsonb_build_object('key','target_quantity','label','Quantidade planejada','type','number')
),
'task_fields', jsonb_build_array(
 jsonb_build_object('key','operation','label','Operação / posto','type','text'),
 jsonb_build_object('key','batch','label','Lote','type','text'),
 jsonb_build_object('key','planned_qty','label','Quantidade planejada','type','number'),
 jsonb_build_object('key','produced_qty','label','Quantidade produzida','type','number'),
 jsonb_build_object('key','machine','label','Máquina / recurso','type','text')
),
'opportunity_fields', jsonb_build_array(
 jsonb_build_object('key','order_reference','label','Pedido / referência','type','text'),
 jsonb_build_object('key','production_deadline','label','Prazo industrial','type','date')
)) where code='industria';

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'task_fields', jsonb_build_array(
 jsonb_build_object('key','service_type','label','Tipo de serviço','type','text'),
 jsonb_build_object('key','service_location','label','Local de execução','type','text'),
 jsonb_build_object('key','billable_hours','label','Horas faturáveis','type','number')
),
'ticket_fields', jsonb_build_array(
 jsonb_build_object('key','channel','label','Canal de entrada','type','select','options',jsonb_build_array('WhatsApp','Telefone','E-mail','Portal','Presencial')),
 jsonb_build_object('key','service_location','label','Local de atendimento','type','text')
),
'opportunity_fields', jsonb_build_array(jsonb_build_object('key','service_scope','label','Escopo resumido','type','textarea'))
) where code='servicos';

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'client_fields', jsonb_build_array(
 jsonb_build_object('key','equipment','label','Equipamento principal','type','text'),
 jsonb_build_object('key','serial_number','label','Número de série','type','text'),
 jsonb_build_object('key','preferred_technician','label','Técnico preferencial','type','text')
),
'task_fields', jsonb_build_array(
 jsonb_build_object('key','equipment','label','Equipamento','type','text'),
 jsonb_build_object('key','serial_number','label','Número de série','type','text'),
 jsonb_build_object('key','part_needed','label','Peça necessária','type','text')
),
'ticket_fields', jsonb_build_array(
 jsonb_build_object('key','equipment','label','Equipamento','type','text'),
 jsonb_build_object('key','serial_number','label','Número de série','type','text'),
 jsonb_build_object('key','symptom','label','Sintoma relatado','type','textarea'),
 jsonb_build_object('key','warranty','label','Em garantia?','type','select','options',jsonb_build_array('Sim','Não','A verificar'))
),
'product_fields', jsonb_build_array(
 jsonb_build_object('key','part_number','label','Código da peça','type','text'),
 jsonb_build_object('key','compatible_models','label','Modelos compatíveis','type','text')
)) where code='assistencia_tecnica';

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'project_fields', jsonb_build_array(
 jsonb_build_object('key','installation_address','label','Local da instalação','type','text'),
 jsonb_build_object('key','crew','label','Equipe','type','text'),
 jsonb_build_object('key','access_window','label','Janela de acesso','type','text'),
 jsonb_build_object('key','material_status','label','Situação dos materiais','type','select','options',jsonb_build_array('Pendente','Parcial','Separado','Entregue'))
),
'task_fields', jsonb_build_array(
 jsonb_build_object('key','crew','label','Equipe','type','text'),
 jsonb_build_object('key','site_contact','label','Contato no local','type','text'),
 jsonb_build_object('key','materials_needed','label','Materiais necessários','type','textarea')
),
'ticket_fields', jsonb_build_array(jsonb_build_object('key','installation_point','label','Ponto / ambiente','type','text'))
) where code='instalacao';

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'client_fields', jsonb_build_array(
 jsonb_build_object('key','brand_contact','label','Contato da marca','type','text'),
 jsonb_build_object('key','approval_flow','label','Fluxo de aprovação','type','text')
),
'project_fields', jsonb_build_array(
 jsonb_build_object('key','campaign','label','Campanha / job','type','text'),
 jsonb_build_object('key','channel','label','Canal principal','type','select','options',jsonb_build_array('Social','Site','Mídia paga','Branding','Vídeo','Multicanal')),
 jsonb_build_object('key','approval_owner','label','Aprovador do cliente','type','text')
),
'task_fields', jsonb_build_array(
 jsonb_build_object('key','deliverable_type','label','Tipo de entregável','type','text'),
 jsonb_build_object('key','channel','label','Canal','type','text'),
 jsonb_build_object('key','approval_status','label','Aprovação','type','select','options',jsonb_build_array('Interna','Enviado ao cliente','Aprovado','Ajustes'))
),
'opportunity_fields', jsonb_build_array(jsonb_build_object('key','campaign_goal','label','Objetivo da campanha','type','textarea'))
) where code='agencias';

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'task_fields', jsonb_build_array(
 jsonb_build_object('key','order_number','label','Pedido','type','text'),
 jsonb_build_object('key','route','label','Rota','type','text'),
 jsonb_build_object('key','delivery_window','label','Janela de entrega','type','text')
),
'opportunity_fields', jsonb_build_array(
 jsonb_build_object('key','order_number','label','Pedido / orçamento','type','text'),
 jsonb_build_object('key','price_table','label','Tabela de preço','type','text'),
 jsonb_build_object('key','freight','label','Frete','type','currency'),
 jsonb_build_object('key','delivery_route','label','Rota de entrega','type','text')
),
'product_fields', jsonb_build_array(
 jsonb_build_object('key','barcode','label','Código de barras','type','text'),
 jsonb_build_object('key','case_pack','label','Embalagem / caixa','type','number'),
 jsonb_build_object('key','brand','label','Marca','type','text')
)) where code='distribuicao';

update public.niches set field_schema = coalesce(field_schema,'{}'::jsonb) || jsonb_build_object(
'client_fields', jsonb_build_array(
 jsonb_build_object('key','executive_sponsor','label','Sponsor / decisor','type','text'),
 jsonb_build_object('key','meeting_cadence','label','Cadência de reuniões','type','text')
),
'project_fields', jsonb_build_array(
 jsonb_build_object('key','engagement_type','label','Tipo de consultoria','type','text'),
 jsonb_build_object('key','success_metric','label','Métrica de sucesso','type','text'),
 jsonb_build_object('key','meeting_cadence','label','Cadência','type','text')
),
'task_fields', jsonb_build_array(
 jsonb_build_object('key','deliverable','label','Entregável','type','text'),
 jsonb_build_object('key','milestone','label','Marco','type','text'),
 jsonb_build_object('key','billable_hours','label','Horas faturáveis','type','number'),
 jsonb_build_object('key','client_validation','label','Validação do cliente','type','select','options',jsonb_build_array('Não enviado','Em validação','Aprovado','Ajustes'))
),
'opportunity_fields', jsonb_build_array(
 jsonb_build_object('key','diagnosis','label','Diagnóstico inicial','type','textarea'),
 jsonb_build_object('key','expected_outcome','label','Resultado esperado','type','textarea')
)) where code='consultorias';
