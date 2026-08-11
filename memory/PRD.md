# ATR SAAS — PRD

## Problema original
Construir o ATR SAAS, posicionado como **Plataforma de Operações Empresariais** (não ERP): "Sua empresa inteira. Um único fluxo de trabalho." CRM, projetos, tarefas, vendas, estoque, atendimento, compras, locação, automação e financeiro conectados. Promessa central: a empresa trabalha em um único fluxo, sem planilhas, sistemas desconectados e retrabalho. Fluxo-âncora: LEAD → PROPOSTA → VENDA → PROJETO → TAREFAS → MATERIAIS → EXECUÇÃO → FATURAMENTO → LUCRO. Estética: azul tecnológico + branco, superfícies limpas, sidebar profissional, dashboards densos, desktop e mobile.

## Escolhas do usuário
- Prioridade da 1ª entrega: Landing + Dashboard + CRM + Projetos/Tarefas + Financeiro
- Auth: JWT próprio com multi-tenant por empresa
- Sem IA nesta fase
- pt-BR, moeda R$
- Tema claro + dark mode

## Arquitetura
- Backend: FastAPI (`/app/backend/server.py`), MongoDB (motor), cookies httpOnly JWT (access 12h / refresh 7d), bcrypt, brute-force lockout, seed idempotente de admin + dados demo. Todas as coleções escopadas por `tenant_id`.
- Frontend: React 19 + Tailwind + shadcn, Recharts, framer-motion, sonner. Contextos: `AuthContext`, `ThemeContext`. Layout com sidebar das 10 áreas.
- Endpoints: `/api/auth/*`, CRUD de `/api/leads|opportunities|projects|tasks|finance`, `/api/opportunities/{id}/convert`, `/api/dashboard`.

## Personas
- Dono/gestor: quer lucro real por projeto, não só faturamento.
- Comercial: pipeline, propostas, conversão em venda.
- Coordenador de operação: projetos, tarefas, prazos, equipe.
- Financeiro: contas a receber/pagar, inadimplência, margem.

## Implementado (11/06/2026 — entrega 1)
- Landing page completa (hero, fluxo LEAD→LUCRO animado, 10 módulos, segmentos, CTAs, dark mode)
- Auth JWT multi-tenant: login, registro de empresa (tenant isolado), logout, rota protegida, refresh
- Dashboard: 12 KPIs, receitas x despesas (6 meses), pipeline por etapa, rentabilidade por projeto, tarefas atrasadas
- CRM: leads (tabela + status) e pipeline de oportunidades em 5 etapas
- Automação-chave: proposta aprovada → cria projeto + 4 tarefas de checklist + conta a receber, etapa vira "venda"
- Projetos: kanban + lista, custos e lucro real por projeto
- Tarefas: kanban 4 colunas, prioridade, prazo com destaque de atraso, vínculo a projeto
- Financeiro: contas a receber/pagar, KPIs, status, vínculo a projeto
- Testes: 14 casos backend + fluxos frontend, 100% aprovados

## Backlog priorizado
- P0: Estoque (produtos, movimentos, material aplicado no projeto virando custo real)
- P0: Construtor visual de Automação (QUANDO → CONDIÇÃO → AÇÕES)
- P1: Propostas em PDF, follow-ups e WhatsApp no CRM
- P1: Gantt / Calendário / Timeline em Projetos; checklists, comentários e anexos em Tarefas
- P1: Help Desk (tickets, SLA, técnicos, base de conhecimento)
- P2: Compras (cotação → pedido → recebimento), Locação (equipamentos, contratos), Planos e cobrança, Área do cliente, usuários e permissões por empresa

## Próximas tarefas
1. Módulo Estoque conectado a projetos (custo automático)
2. Construtor de automações
3. Propostas em PDF a partir da oportunidade
