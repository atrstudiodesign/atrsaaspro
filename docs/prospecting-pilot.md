# Painel de Prospecção ATR Studio

## Onde fica e como liberar
- Interface: `/app/prospeccao`; acesso pelo menu Comercial, como parte do ATR SaaS e da mesma sessão autenticada.
- Leitura exige `crm.read`; escrita, `crm.write`. Apenas owner/superadmin faz a importação inicial. O portal de clientes não acessa este módulo.
- Antes de qualquer liberação, testar visual e fluxo com uma identidade de teste da empresa em ambiente isolado. Não misturar dados reais ao fixture.
- Para o piloto, configurar `REACT_APP_PROSPECTING_PILOT=true` e `REACT_APP_PROSPECTING_PILOT_TENANT_ID` no frontend e `PROSPECTING_PILOT_TENANT_ID` na Edge Function, todos para a mesma empresa. Sem configuração, a rota e a API ficam bloqueadas. Não ativar para outros tenants.
- A API usa os RPCs `prospecting_snapshot_v1` e `prospecting_apply_v1` e as tabelas `prospecting_records` (dados + autoria) e `prospecting_imports` (versões por empresa). A migração não inclui nenhum contato real.
- Antes de ativar, aplicar a migration e publicar `prospecting-api` apenas no projeto Supabase homologado; não desabilitar validação de usuário da função. A volta segura é desligar os flags, sem apagar dados.

## Base privada
No módulo, um owner/superadmin seleciona o `dados-iniciais.json` do ZIP, confere a contagem e confirma a importação. A versão `atr-studio-2026-12-17-v1` entra uma vez por empresa; registros iguais, inclusive registros removidos, não são sobrescritos nem reativados. O JSON original com contatos não fica no Git ou no bundle.
- 9 leads, 10 posts, 4 agendamentos, 7 dias do sprint, 1 medição histórica, baseline/metas e 5 produtos.
- O ZIP recebido não contém scripts de DM. Não foram inventados. Campos sem medição permanecem vazios, incluindo Views do dia da baseline. As 737 Views são do período de 30 dias. O gráfico de posts registra os valores aproximados do pacote.
- Bella original e barbearia reutilizada têm o mesmo horário em 19/12. O aviso considera `cancelar_no_app` ativo até o cancelamento manual ser confirmado. O painel não altera nada no Instagram.
- O preço inicial do ATR OS é de catálogo, não a promoção encerrada dos demais produtos. Não há cobrança, checkout ou mensagens automáticas no módulo.

## API e integração futura
`GET /functions/v1/prospecting-api` devolve as coleções da empresa selecionada na sessão. `POST` com ações `upsert`, `delete` e `seed` exige sessão autenticada e as permissões correspondentes. A resposta não é armazenada em cache.
A atualização externa fica desligada até configurar `PROSPECTING_SYNC_ENABLED=true`. Ela exige uma sessão válida com `crm.write` e acesso à empresa piloto. O nome da fonte não autentica a chamada. Não colocar segredos no frontend, nem usar service role em clientes.
```json
{"action":"sync","source":"ceu","records":{"metrics":[],"posts":[],"tasks":[]}}
```
Envie pelo menos um registro. Métricas são identificadas pela data; posts e tarefas precisam de `externalId` estável (posts aceitam permalink canônico do Instagram). O lote é atômico; a origem fica registrada. Edições manuais, registros da base inicial e exclusões são preservados. Se houver conflito, consulte as contagens `applied` e `protected`.
Não existe job ativo, envio de DM, edição de legenda externa, publicação automática nem cancelamento no Instagram. Para ligar a rotina de 3h, homologar o cliente, intervalo e credenciais antes.

## Evidência
Suite Node de input/seed, PostgreSQL isolado, e navegador Chromium com sessão e registros sintéticos. Nenhum dado real usado no CI. CI aprovado não equivale a homologação com conta real ou publicação.
