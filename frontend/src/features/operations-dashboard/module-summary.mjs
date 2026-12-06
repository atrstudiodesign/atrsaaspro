import { agendaSelection, buildAgenda } from "../agenda/model.mjs";
import { capacityByAssignee } from "../work-views/capacity.mjs";
import { matchesLedger, moveDay } from "../finance-overview/model.mjs";
import { shopAdminAccess, draftOverview } from "../shop-admin/model.mjs";
import { proposalState } from "../proposal-overview/model.mjs";

const count = (label, value) => ({label, value});
const select = (label, rows, predicate) => count(label, rows.filter(predicate).length);
const listSpec = (path, read, summarize, key) => ({path, read, summarize, key});
const status = value => String(value ?? "").trim().toLowerCase();
const openTasks = rows => rows.filter(row => row.status !== "done");
const projectRisk = (row,today) => !["concluido","completed"].includes(row.status) && row.end_date && row.end_date.slice(0,10) <= moveDay(today,7);
const list = d => d;
const members = d => d?.members;
const items = d => d?.items;
const tasks = listSpec("/tasks","tasks.read",(rows,today) => {
  const open=openTasks(rows);
  return [count("Tarefas abertas",open.length),select("Vencidas",open,row=>row.due_date && row.due_date.slice(0,10)<today)];
},"tasks");
const finance = listSpec("/finance","finance.read",(rows,today) => [
  select("Recebíveis em atraso",rows,row=>row.kind==="receber"&&matchesLedger(row,"late",today)),
  select("Contas a pagar em atraso",rows,row=>row.kind==="pagar"&&matchesLedger(row,"late",today)),
],"finance");
const ads = {key:"ads", special:true};
const google = {key:"google", special:true};
export const moduleStats = {
  clientes:listSpec("/clients","clients.read",rows=>[count("Clientes cadastrados",rows.length)],"clients"),
  crm:listSpec("/opportunities","crm.read",rows=>[
    select("Oportunidades em andamento",rows,row=>row.stage&&!["venda","perdido"].includes(status(row.stage))),
    select("Vendas registradas",rows,row=>status(row.stage)==="venda"),
  ]),
  followup:listSpec("/tasks","tasks.read",rows=>[
    select("Acompanhamentos em aberto",openTasks(rows),row=>row.niche_data?.follow_up===true)
  ],"tasks"),
  propostas:listSpec("/commercial/proposals","crm.read",rows=>[
    select("Aguardando aprovação",rows,row=>proposalState(row)==="sent"),
    select("Aprovadas ou assinadas",rows,row=>["approved","signed"].includes(proposalState(row))),
  ],"proposals"),
  servicos:listSpec("/services","services.read",rows=>[count("Serviços cadastrados",rows.length)]),
  "atr-shop":{...listSpec("/shop-orders","services.read",rows=>{
    const summary=draftOverview({orders:rows});
    return [count("Pedidos listados",summary.visible),count("Onboardings concluídos",summary.complete)];
  }), rows:d=>d?.orders, authorize:user=>shopAdminAccess(user).orders},
  projetos:listSpec("/projects","projects.read",(rows,today)=>[
    count("Projetos cadastrados",rows.length),select("Em risco nos próximos 7 dias ou vencidos",rows,row=>projectRisk(row,today))
  ],"projects"),
  tarefas:tasks, producao:tasks,
  capacidade:listSpec("/tasks","tasks.read",(rows,today)=>{
    const groups=capacityByAssignee(rows,today);
    return [
      count("Tarefas abertas sem responsável",groups.find(group=>!group.name)?.open.length??0),
      count("Tarefas abertas com responsável",groups.reduce((total,group)=>total+(group.name?group.open.length:0),0)),
    ];
  },"tasks"),
  agenda:listSpec("/tasks","tasks.read",(rows,today)=>{
    const deadlines=buildAgenda({tarefa:rows,projeto:[],financeiro:[],proposta:[],comercial:[]});
    return [count("Prazos de tarefas até 7 dias",agendaSelection(deadlines,today,"week").length)];
  },"tasks"),
  estoque:listSpec("/products","inventory.read",rows=>[count("Produtos cadastrados",rows.length)]),
  compras:listSpec("/purchases","purchases.read",rows=>[count("Compras listadas",rows.length)]),
  locacao:listSpec("/equipments","rentals.read",rows=>[
    select("Equipamentos disponíveis",rows,row=>row.status==="disponivel"),
    select("Equipamentos locados",rows,row=>row.status==="locado")
  ]),
  atendimento:listSpec("/tickets","support.read",rows=>[
    select("Chamados em aberto",rows,row=>row.status!=="resolvido"),
    select("Chamados críticos não resolvidos",rows,row=>row.status!=="resolvido"&&row.priority==="critica")
  ]),
  whatsapp:listSpec("/whatsapp/conversations","whatsapp.read",rows=>[count("Conversas listadas",rows.length)]),
  financeiro:finance, cobranca:finance,
  contratos:listSpec("/commercial/contracts","crm.read",rows=>[count("Contratos comerciais listados",rows.length)]),
  documentos:listSpec("/commercial/service-orders","support.read",rows=>[count("Ordens de serviço listadas",rows.length)]),
  relatorios:listSpec("/service-reports/reports","reports.read",rows=>[
    count("Relatórios listados",rows.length),select("Rascunhos",rows,row=>status(row.status)==="draft")
  ]),
  automacao:listSpec("/workflow_rules","automation.read",rows=>[
    select("Regras habilitadas",rows,row=>row.enabled===true),count("Regras cadastradas",rows.length)
  ]),
  equipe:{...listSpec("/team","team.read",rows=>[select("Membros ativos",rows,row=>row.is_active===true),count("Membros vinculados",rows.length)]), rows:members},
  seo:listSpec("/growth/seo-sites","crm.read",rows=>[count("Sites cadastrados no monitor",rows.length)]),
  "conta-google":google, "trafego-pago":ads, "contas-ads":ads, campanhas:ads,
  "social-studio":{...listSpec("/social-studio",null,rows=>[count("Espaços editoriais listados",rows.length)]),rows:items, authorize:user=>user?.is_super_admin===true&&String(user?.email||"").toLowerCase()==="tramposshop@gmail.com"},
};
export const moduleTabs = [
  ["comercial","Comercial",["crm","propostas","clientes","servicos","followup"]],
  ["operacao","Operação",["projetos","producao","tarefas","capacidade","estoque","compras","locacao"]],
  ["agenda","Agenda",["agenda"]],
  ["atendimento","Atendimento",["atendimento","whatsapp","portal"]],
  ["financeiro","Financeiro",["financeiro","cobranca","contratos","planos"]],
  ["marketing","Marketing",["seo","trafego-pago","contas-ads","campanhas","conta-google","cacador-leads"]],
  ["conteudo","Conteúdo e IA",["social-studio","assistente-ia","inteligencia","auditor-site"]],
  ["loja","Loja",["atr-shop"]],
  ["gestao","Gestão",[]],
];
export const moduleTab = id => moduleTabs.find(([, ,ids])=>ids.includes(id))?.[0] ?? "gestao";
export function readModuleStats(spec, data, today){
  const rows=(spec.rows ?? list)(data);
  if(!Array.isArray(rows)||rows.some(row=>!row||typeof row!=="object")) return null;
  return spec.summarize(rows,today);
}
