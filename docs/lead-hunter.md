# Caçador de leads · ATR Studio

## Onde acessar

`https://saas.atrstudio.com.br/app/cacador-leads`, no grupo Plataforma.
O menu e a página consultam o servidor. O servidor valida o usuário no Supabase Auth,
consulta `profiles.is_super_admin` no banco e exige empresa principal e ativa iguais à
empresa proprietária em `atr_hunter_config`. Um administrador de cliente não recebe acesso.
Trocar a empresa ativa para uma cliente também bloqueia o super admin.

## Fluxo implementado

1. Selecionar Adega Pro, BellaPDV, ATR SaaS, ATR OS ou ATR TEC Suite; cadastrar outros produtos e nichos.
2. Escolher nicho e região. A busca consulta o fornecedor configurado no servidor.
3. Exibir empresas com fonte e data; reunir duplicatas por identificador comercial/telefone/localização.
4. Separar empresa compatível de contato com intenção confirmada.
5. Registrar oportunidades extras com motivo verificado; site não localizado nunca significa ausência comprovada.
6. Qualificar com necessidade, prazo, evidência, compatibilidade, preço considerado viável e pedido de proposta/demonstração/contratação.
7. Ao receber um sinal assinado e completo, criar lead, oportunidade de software, oportunidades de extras e tarefa no follow-up da ATR Studio, em uma transação idempotente.
8. No atendimento manual, salvar a qualificação e usar Encaminhar ao CRM e follow-up.

O módulo não envia WhatsApp/e-mail, não aciona anúncios e não inicia contratação paga de dados.
O telefone não é marcado como WhatsApp. A pontuação mede critérios preenchidos, não probabilidade de venda.
Recusas bloqueiam qualificação e encaminhamento. Arquivar preserva histórico e permite restauração.

## Conexões necessárias para a operação automática

Configurar **somente no servidor**, no projeto Vercel `atrsaaspro`:

| Variável | Uso |
| --- | --- |
| `SUPABASE_URL` | URL do projeto ATR SAAS já existente |
| `SUPABASE_SERVICE_ROLE_KEY` ou `SUPABASE_SECRET_KEY` | Chave de servidor já utilizada pelas funções do projeto |
| `HUNTER_DISCOVERY_URL` | Endpoint HTTPS do fornecedor de dados empresariais |
| `HUNTER_DISCOVERY_KEY` | Credencial do fornecedor |
| `HUNTER_WEBHOOK_SECRET` | Segredo exclusivo compartilhado com o atendimento/qualificação automático |

Nunca usar prefixo `REACT_APP_` ou `NEXT_PUBLIC_` para as credenciais novas.
Na ausência dessas conexões, a interface informa a pendência; não retorna listas fictícias.
O cadastro manual com URL da fonte funciona independentemente da busca externa.

### Contrato do fornecedor de descoberta

`POST HUNTER_DISCOVERY_URL`, com `Authorization: Bearer <credencial>`.

```json
{"product":"adegapro","niche":"Adegas","region":"Itaim Paulista, São Paulo","cursor":"","limit":20}
```

Resposta esperada (exemplo de formato; não são dados de uma empresa real):

```json
{
  "provider":"nome-do-fornecedor",
  "storage_allowed":true,
  "next_cursor":"cursor-opaco-ou-vazio",
  "results":[{
    "source_id":"identificador-no-fornecedor",
    "name":"Nome real retornado pela fonte",
    "city":"Cidade",
    "address":"Endereço disponível",
    "phone":"Telefone comercial disponível",
    "email":"",
    "website":"",
    "source_url":"https://fonte.example/registro",
    "tax_id":""
  }]
}
```

O fornecedor precisa permitir busca e uso dos registros em CRM. `storage_allowed` é um requisito
do contrato, não substitui a verificação da licença. Este módulo não implementa raspagem ou
importação permanente de dados do Google Maps: a API Places tem restrições específicas de
armazenamento. Usar uma fonte com autorização apropriada para prospecção.

Limites: 20 resultados por consulta; 30 consultas por dia por padrão, controladas atomicamente
no banco pelo dia de São Paulo. Consultas que falham também consomem a cota. Timeout externo de
12 segundos e resposta máxima de 1 MB. Sem redirecionamento de credenciais. Paginação explícita.

### Entrada da automação de qualificação

`POST /api/lead-hunter?path=/webhook` com JSON e estes cabeçalhos:

- `X-Hunter-Timestamp`: Unix timestamp em segundos, janela máxima de cinco minutos.
- `X-Hunter-Signature`: HMAC-SHA256 hexadecimal de `<timestamp>.<corpo-exato>` com o segredo de integração.

```json
{
  "event_id":"id-unico-do-evento-no-atendimento",
  "prospect_id":"uuid-real-da-ficha",
  "qualification":{
    "need":"Necessidade efetivamente informada",
    "timeframe":"Prazo informado pelo contato",
    "evidence":"Resposta real ou referência verificável da conversa",
    "requested_action":"demo",
    "product_fit":true,
    "price_accepted":true
  }
}
```

O atendimento deve interpretar respostas reais e enviar apenas fatos confirmados. Não preencher
campos automaticamente para conseguir pontuação. `requested_action`: `demo`, `proposal` ou
`subscribe`. Eventos incompletos ficam em qualificação. Eventos completos são encaminhados
automaticamente. Repetições do mesmo evento não duplicam registros. Arquivados, recusas e
fichas já encaminhadas bloqueiam novos sinais de atualização.

## Persistência e isolamento

- `atr_hunter_config`: empresa proprietária, produtos/nichos e limite de busca.
- `atr_hunter_prospects`: fichas privadas, produtos, extras, evidências e situação.
- `atr_hunter_events`: histórico e identificadores dos eventos da automação.
- `atr_hunter_searches`: uso da busca e cota diária.

RLS habilitada nas quatro tabelas; leitura apenas pelo super admin proprietário ativo.
Sem escrita direta por `anon`/`authenticated`. RPCs de mutação são SECURITY INVOKER e
executáveis apenas pelo servidor (`service_role`); também verificam o perfil atual do ator.
O encaminhamento explicitamente cria registros no CRM normal da empresa ATR Studio,
sujeitos às permissões já existentes desse CRM; não cria registros nas empresas clientes.
Software e extras têm oportunidades separadas, com valor a orçar, sem inventar preços.

## Validação

```bash
cd frontend
node --test server/tests/lead-hunter.test.mjs
npm run build
```

`supabase/tests/lead_hunter.sql` valida RLS, bloqueio de mutações pelo navegador, importação
sem duplicação, bloqueio de leads não qualificados, replay de webhook e encaminhamento
automático atômico para CRM/extras/follow-up. Todos os registros da prova são revertidos.

Busca real e conversa automática ponta a ponta dependem do fornecedor e do atendimento
conectados. Os testes de contrato usam fixtures; elas não são inseridas na operação.
