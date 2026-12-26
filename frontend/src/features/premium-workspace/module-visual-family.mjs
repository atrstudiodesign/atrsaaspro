// Decorative theme for each authenticated module. Never used for permissions or data.
export const moduleFamilies = {
  "commercial": [
    "crm",
    "follow-up",
    "propostas",
    "contratos",
    "clientes",
    "servicos",
    "atr-shop",
    "cacador-leads",
    "engajar"
  ],
  "operations": [
    "agenda",
    "projetos",
    "producao",
    "tarefas",
    "capacidade",
    "estoque",
    "atendimento",
    "compras",
    "locacao",
    "whatsapp",
    "documentos",
    "relatorios-servicos"
  ],
  "finance": [
    "cobranca",
    "financeiro",
    "planos"
  ],
  "marketing": [
    "conta-google",
    "seo",
    "trafego-pago",
    "contas-ads",
    "campanhas",
    "social-studio",
    "gestao-agencia"
  ],
  "intelligence": [
    "inteligencia",
    "assistente-ia",
    "automacao",
    "auditor-site"
  ],
  "admin": [
    "saude-integracoes",
    "integracoes",
    "webhooks",
    "seguranca-acessos",
    "equipe",
    "configuracoes",
    "super-admin"
  ],
  "portal": [
    "portal-cliente"
  ]
};
const byModule = Object.fromEntries(Object.entries(moduleFamilies).flatMap(([family, modules]) => modules.map(module => [module, family])));
export function moduleVisualFamily(pathname) {
  const segment = String(pathname || "").split("/").filter(Boolean)[1];
  return segment ? (byModule[segment] || "admin") : "overview";
}
