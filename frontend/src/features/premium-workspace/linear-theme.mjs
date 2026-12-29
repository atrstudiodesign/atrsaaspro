// Presentation only. Never use visual roles to authorize routes or records.
export const moduleTones = {
 overview:"#B6E83D", clientes:"#2DD4BF", portal:"#2DD4BF", "portal-cliente":"#2DD4BF",
 crm:"#5B8CFF", propostas:"#5B8CFF", contratos:"#5B8CFF", followup:"#5B8CFF", "follow-up":"#5B8CFF", servicos:"#5B8CFF","atr-shop":"#5B8CFF",
 projetos:"#A78BFA", tarefas:"#A78BFA", agenda:"#A78BFA", producao:"#A78BFA", capacidade:"#A78BFA",
 financeiro:"#34D399", cobranca:"#34D399", planos:"#34D399",
 campanhas:"#F472B6", seo:"#F472B6", "trafego-pago":"#F472B6","contas-ads":"#F472B6",
 "cacador-leads":"#FBBF24",engajar:"#22D3EE","social-studio":"#FB7185",atendimento:"#FB923C",whatsapp:"#FB923C",
 relatorios:"#818CF8","relatorios-servicos":"#818CF8",documentos:"#818CF8",equipe:"#94A3B8",
 inteligencia:"#A78BFA","assistente-ia":"#22D3EE","auditor-site":"#A78BFA",
 "super-admin":"#B6E83D","command-center":"#B6E83D","central-aquisicao":"#B6E83D",
 integracoes:"#4ADE80",saude:"#4ADE80","saude-integracoes":"#4ADE80",webhooks:"#4ADE80",
 "conta-google":"#4285F4","gestao-agencia":"#EAB308",automacao:"#A78BFA",
 compras:"#94A3B8",estoque:"#94A3B8",locacao:"#94A3B8",configuracoes:"#94A3B8",seguranca:"#94A3B8","seguranca-acessos":"#94A3B8"
};
export function moduleTone(id){return moduleTones[id]||moduleTones.overview;}
export function routeTone(path,hash=""){return moduleTone(hash==="#command-center"?"command-center":String(path||"").split("/").filter(Boolean)[1]||"overview");}
