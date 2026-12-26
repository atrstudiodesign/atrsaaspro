# P1 — Cadastros, empresas e projetos (26/12/2026)
## Resultado da auditoria
- 13 cadastros, todos do tipo empresa, 11 sem CPF/CNPJ/NIF; nenhum grupo duplicado por nome, documento ou e-mail normalizados. Nomes e contatos não são prova de identidade.
- 5 projetos de execução, todos com client_id confirmado no mesmo tenant; 0 vínculos cruzados. Legado separado: 0 clientes e 1 empresa na estrutura de OS (não migrada).
- 38 projetos de infraestrutura Vercel: 5 exclusivos já vinculados, 19 internos, 14 sem atribuição. Infraestrutura não equivale a projeto de trabalho do CRM.
- 9 sites SEO sem client_id e 2 hospedagens sem client_id. Sites/hospedagens próprios podem permanecer sem cliente; nenhum vínculo automático por domínio/texto.
- 2 contratos sem client_id têm proposta com cliente vinculado. Contratos e portal foram preservados; validar o cliente e a consequência de acesso antes de qualquer mudança.

## Implementação
- Novo projeto exige escolha de cliente existente, envia client_id e o nome do mesmo cadastro. Edição de projeto já vinculado não altera seu cliente. Legado sem vínculo pode ser explicitamente associado depois de conferência humana.
- Carteira de clientes mostra vínculos pendentes por fonte; indisponível/sem acesso não vira zero. Projeto só integra a visão Cliente 360° por client_id e tenant_id confirmados.
- O índice único parcial clients_declared_tax_identity_uq protege documento fiscal explicitamente informado, com formato de CPF/CNPJ no Brasil e NIF em Portugal (ignora máscara/pontuação e aliases de país; exclui documentos ausentes, repetição de um único dígito e formato incompatível). Não verifica titularidade externa nem valida todos os dígitos verificadores. Angola e outros formatos devem ser revisados manualmente. Nenhuma fusão/exclusão ou alteração de dados existentes. Testado em tabela temporária com definição do índice real, preservando dados.
- O seletor Vercel em Clientes não permite converter projetos internos/compartilhados em exclusivos por engano; permanece sujeito à validação existente da API. Monitoramento, Asaas, IA, Google e permissões do portal não alterados.

## Pendências
- Revisar documentação ausente e classificação/vínculos realmente necessários, sem deduzir identidade de nome ou e-mail.
- Confirmar manualmente contratos/propostas e dados financeiros históricos sem client_id antes de permitir visibilidade no portal.
- Teste funcional com login real ainda requer sessão autenticada. A API de projetos já valida referências de cliente dentro do tenant via enforce_tenant_references.
