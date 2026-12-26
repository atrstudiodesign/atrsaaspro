# Caçador de leads · ATR Studio

## Onde acessar

`https://saas.atrstudio.com.br/app/cacador-leads`, no grupo Plataforma.
O menu e a página consultam o servidor. O servidor valida o usuário no Supabase Auth,
consulta `profiles.is_super_admin` no banco e exige empresa principal e ativa iguais à
empresa proprietária em `atr_hunter_config`. Um administrador de cliente não recebe acesso.
Trocar a empresa ativa para uma cliente também bloqueia o super admin.

## Fluxo implementado

1. Selecionar Adega Pro, BellaPDV, ATR SaaS, ATR OS ou ATR TEC Suite; cadastrar outros produtos e nichos.
2. Escolher nicho, região e raio de alcance (Cidade toda / 5 / 10 / 25 / 50 km). No Google Places, o servidor localiza o centro da cidade, aplica o viés circular e descarta por distância Haversine qualquer resultado fora do limite solicitado.
3. Exibir empresas com fonte e data; reunir duplicatas por identificador comercial/telefone/localização.
4. Separar empresa compatível de contato com intenção confirmada.
5. Registrar oportunidades extras com motivo verificado; site não localizado nunca significa ausência comprovada.
6. Qualificar com necessidade, prazo, evidência, compatibilidade, preço considerado viável e pedido de proposta/demonstração/contratação.
7. Ao receber um sinal assinado e completo, aguardar validação técnica recente (30 dias) antes de criar lead, oportunidade de software, extras e follow-up, em transação idempotente. A auditoria concluída retoma automaticamente o sinal qualificado pendente.
8. No atendimento manual, salvar a qualificação e usar Encaminhar ao CRM e follow-up.
9. Visualizar no mapa regional os leads salvos que possuem coordenadas corroboradas por fonte empresarial independente; o mapa respeita os filtros e consulta até 1.000 registros georreferenciados mais recentes, sem limitar-se à página atual.
10. Após encaminhamento e permissão de contato comprovada, registrar WhatsApp somente quando a Meta Cloud API confirmar a mensagem e enviar e-mail somente quando o Resend aceitar a mensagem. Os IDs dos provedores ficam no histórico auditável.

O módulo não aciona anúncios e não inicia contratação paga de dados. O telefone não é marcado como WhatsApp apenas por existir: a disponibilidade/entrega depende do provedor oficial. A pontuação mede critérios preenchidos, não probabilidade de venda.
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
| `RESEND_API_KEY` (opcional) | Envio de e-mail comercial quando não salvo no Vault do Caçador |
| `RESEND_FROM_EMAIL` (opcional) | Remetente autorizado no Resend quando não salvo na configuração |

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
do contrato, não substitui a verificação da licença. Este módulo exibe consultas Places temporariamente, sem raspagem ou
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
`subscribe`. Eventos incompletos ficam em qualificação. Eventos completos com dados corroborados e recentes são encaminhados
automaticamente; os demais aguardam auditoria. Repetições do mesmo evento não duplicam registros. Arquivados, recusas e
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
node --test server/tests/lead-hunter*.test.mjs
npm run build
```

`supabase/tests/lead_hunter.sql` valida RLS, bloqueio de mutações pelo navegador, importação
sem duplicação, bloqueio de leads não qualificados, replay de webhook e encaminhamento
automático atômico para CRM/extras/follow-up. Todos os registros da prova são revertidos.

Busca real e conversa automática ponta a ponta dependem do fornecedor e do atendimento
conectados. Os testes de contrato usam fixtures; elas não são inseridas na operação.


## Conexão direta Gemini + Google Places

No caçador, abrir **Busca e IA · conexões**, selecionar **Google Places + Gemini**,
manter as chaves existentes no cofre e usar **Testar Google Maps sem trocar a fonte**. O teste faz uma consulta isolada, conta no limite e não envolve IA. Só altere a fonte para Google após o teste responder.
Os segredos ficam no Vault já utilizado pelo SaaS, por meio das RPCs service_role existentes.
O navegador recebe apenas indicadores de configuração, nunca valores ou referências dos segredos.
Alternativa de servidor: `GEMINI_API_KEY`, `GOOGLE_PLACES_API_KEY` e `GEMINI_MODEL`.
Modelo configurável; use o Gemini 3.5 Flash-Lite validado se já estiver selecionado.
Places API (New) deve estar habilitada no projeto Google da chave. O sistema não altera
restrições de chaves, faturamento, planos ou créditos.

A busca utiliza Text Search (New), até vinte resultados por página, com field mask explícita. O centro do raio é localizado por uma consulta adicional na própria Places API (New), com a chave somente em cabeçalho; o centro retornado na primeira página é reutilizado. Cada chamada ao Google é reservada atomicamente no limite existente antes da execução, incluindo pesquisa, centro e detalhe individual; falhas consomem a reserva. Com 30 chamadas/dia, o teto estimado da aplicação é US$ 1,05/dia usando a maior tarifa aplicável (US$ 0,035 por Text Search Enterprise), antes de franquias, câmbio e impostos e sem incluir outros produtos ou projetos. Não é uma garantia de faturamento da conta. Nenhuma troca automática para outra busca paga ou geração de IA ocorre.
Resultados Google e atribuições são mostrados temporariamente na ordem retornada, sem classificação derivada, autoimportação, detalhes ou auditorias automáticas, e não são enviados
à IA nem gravados como contatos no CRM. “Validar site e cadastrar” consulta a URL de site
informada no Places e extrai dados publicados nessa fonte independente. Nomes, contatos,
endereços e resumos do Maps não entram no prompt nem no cadastro permanente. A ficha conserva
a URL da fonte independente e evidências verificáveis. Sem site informado, o usuário precisa
fornecer uma fonte empresarial independente; essa ausência não comprova que a empresa não tem site.

Referências: https://developers.google.com/maps/documentation/places/web-service/policies
https://developers.google.com/maps/documentation/places/web-service/text-search
https://developers.google.com/maps/billing-and-pricing/pricing
https://ai.google.dev/gemini-api/docs/models

## Validação e auditoria

- Validação de URL pública com bloqueio de redes privadas, DNS fixado e conferência de redirecionamentos.
- HTML público limitado a 512 KB e dez segundos, sem cookies ou execução de scripts.
- Identidade, contatos publicados, formato CNPJ e situação cadastral BrasilAPI quando informados.
- MX comprova somente configuração do domínio; não valida entrega de e-mail ou WhatsApp.
- Gemini produz relatório consultivo com evidências; não altera contatos, preços ou interesse comercial.
- Sugestões incorporadas explicitamente invalidam a auditoria anterior e exigem nova conferência.
- Auditoria em lote: cinco técnicas ou três com IA. Autoauditoria: cinco técnicas ou duas com IA por busca.
- `atr_hunter_audits` preserva execução, snapshot, evidências e limites (100/dia por padrão), com RLS.

A migração `20261029203120_hunter_data_validation_and_ai_audits.sql` deve ser aplicada antes
de publicar esta atualização. O SQL de regressão depende dela e reverte todas as fixtures.
A alteração não conecta sozinha o atendimento automatizado; o webhook assinado existente
continua sendo a entrada de respostas e pedidos reais do contato.


## Mapa regional e contatos oficiais

- O mapa usa OpenStreetMap para renderização e recebe somente coordenadas persistidas na ficha.
- As coordenadas permanentes são aceitas quando publicadas por fonte empresarial independente estruturada (por exemplo, JSON-LD do site da empresa); conteúdo transitório do Google Maps não é gravado silenciosamente como dado do CRM.
- O endpoint do mapa retorna apenas os campos necessários para os pins e mantém o mesmo isolamento do Caçador.
- O envio de e-mail exige lead encaminhado, permissão de contato `granted`, e-mail existente e conexão Resend válida; o evento só é registrado depois de o provedor devolver um identificador.
- O WhatsApp segue o mesmo princípio: registro apenas após confirmação da integração oficial, sem popup simulado marcado como “enviado”.


### IA sob demanda sem troca automática de provedor

A busca OpenStreetMap pode continuar selecionada com Gemini explícito e `auto_ai=false`.
A auditoria técnica continua determinística, e o botão de IA só consome a cota/créditos
existentes do provedor selecionado quando solicitado. Nenhum fallback automático para
Vercel AI Gateway é executado se Gemini falhar no teste ou na auditoria. Erros preservam
os dados e não confirmam um resultado de IA inexistente. Use um modelo confirmado no
catálogo da conta, como `gemini-3.5-flash-lite`.

O relatório completo permanece no SaaS; a análise por IA usa somente IDs de evidências,
estados dos checks e sinais técnicos resumidos. Não transmite nomes, e-mails, telefones,
CNPJ, URLs completas ou trechos brutos das páginas. Não há compra de créditos, habilitação
de cobrança ou envio de mensagens associado à ativação da IA.
