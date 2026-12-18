# Trilha comercial verificável da Agência

Somente leitura, com autenticação, permissão e concessão da ATR Studio. A projeção responde com contagens, não com nomes, IDs de pagamentos, dados de clientes ou valores. Não gera contratos, cobrança ou eventos.

Considera propostas não arquivadas criadas nos últimos 90 dias; verifica vínculos com oportunidades e contratos assinados da mesma empresa. O último número só aparece se a sessão também tiver `finance.read` e `projects.read`. Um recebimento exige exatamente um contrato assinado para a oportunidade, projeto vinculado, receita marcada paga no financeiro, status Asaas RECEIVED e sincronização conhecida, sem duplicidade de pagamento. Confirmação, reembolso, lançamentos manuais e vínculos ambíguos não entram. Não se soma dinheiro: a origem financeira não guarda moeda por linha. Zero no recorte não é caixa zerado.

Homologar PR, PostgreSQL e Deno. Aplicar a migração da função de consulta antes de implantar agency-flow-evidence com verificação JWT. O botão só consulta por ação do usuário e apenas na aba Auditoria da Gestão da Agência Premium.
