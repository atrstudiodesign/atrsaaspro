# Piloto do histórico de diagnóstico e IA da auditoria

Escopo: somente a empresa ATR Studio, com concessão vigente e sessão válida. Não aplicar a migração de IA do **diagnóstico** para liberar o **histórico**; são recursos distintos.

## Histórico (sem provedor externo)

1. Execute o workflow **Agency Authenticated Sandbox** na revisão candidata. Exija sessão real no Supabase local, armazenamento e releitura, rejeição de portal e de outra empresa mesmo com assinatura, e esquema sem acesso direto à tabela.
2. Confirme a migração `20261218013900_agency_diagnostic_history.sql` no destino ATR SaaS antes de ativar. Este histórico grava somente versão, horário e seis notas agregadas; não grava respostas individuais, texto livre, nomes ou contatos.
3. Publique somente `agency-diagnostic-history` com JWT ligado e dependências `_shared/agency-access.ts` e `_shared/agency-pilot-rollout.mjs`. Não é necessário ligar `AGENCY_ACCESS_MODE` nem o ramo legado. O acesso permanece limitado ao piloto no Edge Function mesmo que a build seja publicada.
4. Configure `REACT_APP_AGENCY_DIAGNOSTIC_HISTORY=true` somente na build do piloto e conserve `REACT_APP_AGENCY_PREMIUM_TENANT_ID`. A consulta só começa quando a aba está visível. Com login próprio da ATR Studio, peça ao operador para completar uma avaliação marcada como teste e verificar a persistência após reabrir. Não escrever com usuário real sem autorização.

## IA comercial opcional (não ativar sem autorização de custo)

- Mantenha `REACT_APP_AGENCY_COMMERCIAL_AUDIT_AI` e `AGENCY_COMMERCIAL_AUDIT_AI` desligados até confirmar modelo, credencial separada no servidor, limite de cobrança e autorização.
- Depois de homologar: publicar `agency-commercial-audit-ai` com JWT ligado, dependências compartilhadas e `model.mjs`. Definir modelo e chave Gemini apenas no servidor (`AGENCY_COMMERCIAL_AUDIT_GEMINI_MODEL` / `AGENCY_COMMERCIAL_AUDIT_GEMINI_KEY`). A função não exige liberação de entitlement geral, mas exige concessão do piloto, `crm.write`, rate limit, confirmação por clique e quota por empresa/dia.
- O único payload ao Gemini é uma lista de códigos permitidos e categoria de gravidade agregada. Nenhum registro, nome, texto de usuário, contato ou identificação da empresa é enviado. Falha do provedor preserva a auditoria manual.
- Não confundir com `agency-diagnostic-ai`, que permanece desligada e não faz parte desta liberação.

Reversão: desabilitar a flag da build do histórico; para barrar também chamadas do servidor, revogar a concessão temporária ou remover a função. Para a IA, primeiro desligar a flag do servidor; não é preciso remover ou apagar históricos.
