# Diagnóstico de Agência (piloto)

Monte `<AgencyDiagnostic scopeKey={JSON.stringify([user.tenant_id, user.id])} />` de `@/features/agency-diagnostic/AgencyDiagnostic` **somente** se o identificador de usuário e empresa estiver disponível e o mesmo controle de acesso staff/tenant/flag do piloto permitir. Não monte no portal ou PDF.

O histórico (até 12 resultados) é privado à instância atual do componente e reinicia ao trocar identidade, empresa ou sair da tela. Não há gravação, chave no navegador, chamada de IA ou vazamento de respostas. Para histórico durável, acrescentar endpoint e tabela versionada com isolamento de empresa no servidor e no banco, e testar com dois tenants. Para IA opcional, aprovar antes payload anonimizado, autorização e limite no servidor; não implementado nesta fase.
