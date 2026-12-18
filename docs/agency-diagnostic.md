# Diagnóstico de Agência (piloto)

Monte `<AgencyDiagnostic scopeKey={JSON.stringify([user.tenant_id, user.id])} />` de `@/features/agency-diagnostic/AgencyDiagnostic` **somente** se o identificador de usuário e empresa estiver disponível e o mesmo controle de acesso staff/tenant/flag do piloto permitir. Não monte no portal ou PDF.

Histórico durável permanece desativado por padrão. Para validar: aplique a migração somente a projeto de teste, implante a Edge Function `agency-diagnostic-history`, configure nela `AGENCY_DIAGNOSTIC_TEST_TENANT_ID` e ative `REACT_APP_AGENCY_DIAGNOSTIC_HISTORY=true` somente em prévia apontada para esse projeto de teste. A função guarda seis notas, versão e data, nunca respostas brutas. Sem as flags, o histórico é somente em memória.

Aceite: salvar e ler após recarregar com equipe autorizada; negar perfil cliente e outra empresa; negar acesso direto anon/authenticated e respostas inválidas. IA permanece desativada: o assistente atual leva contexto comercial amplo. Não reutilizar o endpoint de conversa; criar fluxo com carga mínima, autorização e cota por empresa antes de qualquer consumo.
