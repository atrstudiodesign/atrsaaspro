# Google Marketing: coleta diária privada (proposta em revisão)

Estado: contrato de execução exercitado somente com dados simulados. Não há endpoint público/privado novo, migration aplicada, job ativo nem alteração no JWT de `google-insights`. Não publicar a partir deste rascunho.

## O que já existe
O cron `atr-google-sync-daily-queue` enfileira as empresas habilitadas. A rota legada de execução exige a sessão de um administrador, e o cron não deve possuir senha, JWT humano ou chave de serviço. Não há licença para reler métricas de outras empresas. As cotações Ads históricas já usaram a autorização existente; validar renovação real separadamente.

## Adaptador e gates antes da ativação
1. Criar função **separada**, fechada por configuração: desligada salvo flag explícita, tenant fixo do piloto no servidor e opt-in persistido (sem aceitar tenant, data ou propriedade da requisição). Para execução não humana, o endpoint dedicado valida só um bearer próprio de alta entropia no Vault, gerado de forma independente e nunca devolvido. Replicar a divisão do SEO Monitor, sem compartilhar sua chave e sem alterar o JWT da rota de usuário. GET e entrada inesperada não acionam coleta; resposta sem métricas ou erros upstream. Rejeitar se faltar configuração ou segredo. Não gravar o bearer em logs.
2. Criar migration via CLI e exercitar em Postgres isolado. A reivindicação service-role-only deve adquirir no máximo uma linha por empresa/data UTC em tabela exclusiva para GA4/Ads (não alterar estado da fila antiga, que também inclui Search Console), confirmação atômica e resistente à duplicação com constraint unique, lease de ~2 min e no máximo uma tentativa total por dia. Impedir leitura direta anon/authenticated. Se opt-in desativado, o grant do piloto expirar ou a conta estiver desconectada, não reivindicar.
3. Após a reivindicação, usar apenas OAuth já associado ao tenant e suas propriedades salvas; retain o refresh apenas em memória. Consultar GA4 Data API / Ads SearchStream de forma limitada, sem mutation de Ads, sem solicitar novos scopes, sem fazer chamadas se não houver refresh. Usar prazos de rede inferiores ao lease. Histórico parcial válido é permitido, mas não registrar o erro bruto nem propagar o status de uma origem para a outra.
4. Handler de finalização grava snapshots e resultado em uma transação, validando lease, proprietário, vínculo atual, versão do OAuth, status do opt-in/concessão e IDs atuais sob bloqueio. Rejeitar o resultado se houve desconexão, troca ou revogação durante a coleta, e não deixar uma coleta mais velha sobrescrever recortes iguais mais novos do modo manual. Conservar dinheiro na moeda Wallet/Google Ads da conta; não somar moedas nem tratar conversão como receita. Um status curto por origem, sem snapshot artificial para fonte falha.
5. Só depois de validar concorrência, RLS, relógio e rollback em ambiente isolado, provisionar o segredo no Vault por canal próprio e criar cron privado para o único piloto, com URL do ambiente, chamada por dia e nenhum segredo em migration. Rodar primeiro contra fixtures/staging. Em produção observar uma coleta GA4 e Ads real já autorizada e só então mostrar status automático no Google Hub. Dica de rollback: desativar flag e agendamento; snapshots históricos ficam intactos.

## Cobertura exigida antes de produção
- Sem segredo, com bearer de usuário, opção inativa, grant expirado, configuração ausente e tentativa concorrente: nenhuma consulta Google.
- Mudança de tenant/vínculo/credencial entre claim e finalização: nenhuma gravação.
- Uma origem ativa e outra revogada: preservar só a válida; timeout, quota e erro de autorização sem expor PII, credenciais ou IDs.
- UTC x Brasília, 30 dias, moeda ausente, valor zero honesto, sincronia manual mais nova, falha gravando snapshot, duplicação da mesma chamada, demora após lease e saída explícita do piloto.
- Verificar no navegador que a área de Marketing continua separando dados salvos, CRM, custos e receita conciliada.
