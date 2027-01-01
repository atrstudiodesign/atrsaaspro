# Músi — revisão de fidelidade dos módulos
Prévia separada. O feedback de 31/12 foi que a primeira versão mudou o dashboard, mas preservou demasiado da disposição original nas telas internas.
## Estrutura real, por fluxo
- Clientes: composição proporcional da carteira, lista e ficha (master/detail), edição e 360° existentes.
- Comercial: funil interativo por etapa de oportunidades carregadas e Kanban original com ações.
- Financeiro: composição e comparação de períodos diretamente na tela, lançamentos preservados.
- SEO: cobertura técnica derivada dos sites carregados, tabela e auditorias existentes.
- Projetos: ferramentas e visualizações independentes, análise sob controle de abertura, carteira/kanban/lista/Gantt continuam disponíveis.
- Caçador: configuração de busca e resultados em duas colunas, mapa e tabela existentes.
- Atendimento: caixa de chamados com registro selecionável, detalhe, etapa e criação de OS. Sem simular mensagens ou canais; Kanban e lista OS existentes continuam acessíveis.
- Social: calendário mensal navegável, lista de publicações registradas, edição existente e quadro editorial visual.
- Campanhas: cartões de campanhas/contas e modo tabela, ações originais.
- Equipe: cartões de pessoas e vista independente de permissões, controles existentes.
- Engajar: análises em dois painéis; navegação existente mantém seções independentes.
- Integrações e Super Admin: faixa compacta de métricas, proveniência e permissões existentes.
- Todos os módulos autenticados: hierarquia e tipografia ajustadas, métricas compactas, telas responsivas, sem mudanças de dados ou API.
## Validação
Separar sucesso de build/navegação da aprovação visual. Dados de QA isolados e identificados são interceptados em testes; nenhum registro de teste deve ser salvo no Supabase de produção. Comparar a aparência com o HTML original e verificar as 44 rotas; não promover automaticamente.
