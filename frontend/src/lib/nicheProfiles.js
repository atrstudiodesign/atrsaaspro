export const NICHE_PROFILES = {
  engenharia: {
    name: "Engenharia",
    tagline: "Projetos + Gantt + medições",
    modules: ["crm","projetos","tarefas","financeiro","estoque","compras","automacao"],
    terminology: { crm:"CRM e propostas", projetos:"Obras e projetos", tarefas:"Etapas e atividades", estoque:"Materiais", compras:"Suprimentos", atendimento:"Ocorrências" },
    dashboardFocus: ["Obras em andamento", "Medições pendentes", "Margem por projeto"],
    workflows: ["Proposta aprovada cria projeto", "Medição aprovada gera financeiro", "Material aplicado atualiza custo"],
  },
  industria: {
    name: "Indústria",
    tagline: "Produção + estoque + projetos",
    modules: ["crm","projetos","tarefas","financeiro","estoque","compras","automacao"],
    terminology: { crm:"Comercial", projetos:"Projetos e ordens", producao:"Produção", tarefas:"Produção", estoque:"Estoque e insumos", compras:"Suprimentos" },
    dashboardFocus: ["Ordens em produção", "Estoque crítico", "Eficiência operacional"],
    workflows: ["Pedido aprovado cria ordem", "Consumo baixa estoque", "Ordem concluída atualiza financeiro"],
  },
  servicos: {
    name: "Serviços",
    tagline: "CRM + projetos + atendimento",
    modules: ["crm","projetos","tarefas","financeiro","estoque","atendimento","compras","whatsapp","automacao"],
    terminology: { crm:"CRM", projetos:"Projetos e serviços", tarefas:"Tarefas", atendimento:"Atendimento", servicos:"Serviços" },
    dashboardFocus: ["Pipeline", "Projetos ativos", "Tickets abertos"],
    workflows: ["Oportunidade convertida cria projeto", "Ticket resolvido registra histórico", "Projeto concluído gera cobrança"],
  },
  assistencia_tecnica: {
    name: "Assistência técnica",
    tagline: "OS + técnicos + estoque",
    modules: ["crm","tarefas","financeiro","estoque","atendimento","whatsapp","automacao"],
    terminology: { crm:"Clientes e chamados", tarefas:"Agenda técnica", estoque:"Peças e estoque", atendimento:"Ordens de serviço", clientes:"Clientes e equipamentos" },
    dashboardFocus: ["OS abertas", "Técnicos em campo", "Peças críticas"],
    workflows: ["Ticket cria OS", "OS reservada separa peças", "OS concluída gera cobrança"],
  },
  instalacao: {
    name: "Instalação",
    tagline: "Projetos + materiais + equipes",
    modules: ["crm","projetos","tarefas","financeiro","estoque","compras","atendimento","automacao"],
    terminology: { crm:"Comercial", projetos:"Instalações", tarefas:"Etapas e equipes", estoque:"Materiais", compras:"Compras de obra", atendimento:"Ocorrências" },
    dashboardFocus: ["Instalações ativas", "Equipes em campo", "Materiais pendentes"],
    workflows: ["Venda cria instalação", "Instalação reserva materiais", "Conclusão libera faturamento"],
  },
  agencias: {
    name: "Agências",
    tagline: "Clientes + projetos + tarefas",
    modules: ["crm","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
    terminology: { crm:"Comercial", projetos:"Jobs e projetos", tarefas:"Entregas", servicos:"Serviços e pacotes", atendimento:"Atendimento" },
    dashboardFocus: ["Clientes ativos", "Entregas da semana", "Horas por projeto"],
    workflows: ["Proposta aprovada cria job", "Job cria checklist", "Entrega concluída notifica cliente"],
  },
  distribuicao: {
    name: "Distribuidoras",
    tagline: "Vendas + estoque + financeiro",
    modules: ["crm","financeiro","estoque","compras","whatsapp","automacao"],
    terminology: { crm:"Vendas", propostas:"Orçamentos", estoque:"Estoque", compras:"Reposição e compras", financeiro:"Financeiro" },
    dashboardFocus: ["Vendas do dia", "Estoque crítico", "Contas a receber"],
    workflows: ["Venda aprovada baixa estoque", "Estoque mínimo dispara compra", "Pagamento atualiza pedido"],
  },
  consultorias: {
    name: "Consultorias",
    tagline: "CRM + propostas + projetos",
    modules: ["crm","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
    terminology: { crm:"CRM e oportunidades", propostas:"Propostas", projetos:"Projetos de consultoria", tarefas:"Entregáveis", servicos:"Escopos e serviços" },
    dashboardFocus: ["Pipeline", "Propostas abertas", "Projetos em execução"],
    workflows: ["Proposta aprovada cria projeto", "Projeto cria entregáveis", "Marco concluído libera cobrança"],
  },
};

export const LEGACY_NICHE_PROFILES = {
  marketing: { ...NICHE_PROFILES.agencias, name:"Marketing e agências" },
  financeiro: { ...NICHE_PROFILES.consultorias, name:"Financeiro e consultoria" },
  comercio: { ...NICHE_PROFILES.distribuicao, name:"Comércio", modules:["crm","financeiro","estoque","atendimento","compras","whatsapp","automacao"] },
  locacao: { ...NICHE_PROFILES.servicos, name:"Locação", tagline:"Locação + estoque + atendimento", modules:["crm","financeiro","estoque","atendimento","locacao","whatsapp","automacao"] },
};

export const ALL_NICHE_PROFILES = { ...NICHE_PROFILES, ...LEGACY_NICHE_PROFILES };
export const PUBLIC_NICHES = Object.entries(NICHE_PROFILES).map(([code, profile]) => ({ code, ...profile }));
export const nicheProfile = (code) => ALL_NICHE_PROFILES[code] || NICHE_PROFILES.servicos;
export const nicheModules = (code) => nicheProfile(code).modules;
export const nicheLabel = (code, moduleId, fallback) => nicheProfile(code).terminology?.[moduleId] || fallback;
