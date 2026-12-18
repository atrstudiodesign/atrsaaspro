import {Link} from "react-router-dom";
import {AgencyFlowEvidence} from "./AgencyFlowEvidence";
import {AgencyCommercialAuditAi} from "./AgencyCommercialAuditAi";
import {operationalAudit} from "./operational-audit.mjs";

const checks=[
 ["missingCurrency","Moeda não informada","Classifique a moeda antes de comparar a previsão."],
 ["missingDate","Sem data de fechamento válida","Revise o prazo estimado antes de projetar o mês."],
 ["missingValue","Valor não informado ou inválido","Confira o valor comercial no CRM antes de calcular."],
 ["missingClient","Sem cliente vinculado","Vincule um cadastro antes de revisar a proposta."],
];
const stat=(value)=>value===null?"Sem confirmação":String(value);
export function AgencyOperationalAudit({onPipeline,canUseAuditAi=false,...input}){
 const a=operationalAudit(input);
 return <section data-testid="agency-operational-audit" aria-labelledby="agency-operational-title" className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
  <header><p className="text-xs font-semibold uppercase tracking-wide text-primary">Empresa ativa · Somente leitura</p>
  <h2 id="agency-operational-title" className="text-xl font-bold">Auditoria comercial</h2>
  <p className="text-sm text-muted-foreground">Confere os dados já disponíveis no CRM. A verificação padrão não usa IA.</p></header>
  {a.state==="loading"?<p role="status">Consultando a empresa ativa…</p>:a.state==="unavailable"?<p role="status">CRM indisponível. Nenhum total foi presumido.</p>:<>
   <div className="grid gap-2 sm:grid-cols-3">{[["Oportunidades abertas",a.open],["Leads no CRM",a.leads],["Propostas no CRM",a.proposals],...(input.contractsCount!==undefined?[["Contratos não arquivados",input.contractsCount],["Propostas com oportunidade",input.linkedCount]]:[])].map(([label,value])=><div key={label} className="rounded-lg border border-border p-3"><p className="text-sm font-medium">{label}</p><strong className="text-lg">{stat(value)}</strong></div>)}</div>
   <ul aria-label="Pendências nas oportunidades abertas" className="grid gap-2 sm:grid-cols-2">{checks.map(([key,label,description])=><li key={key} className="rounded-lg border border-border p-3"><strong>{label}: {a[key]}</strong><p className="text-sm text-muted-foreground">{description}</p></li>)}</ul>
   <p className="text-sm text-muted-foreground">Recebido não verificado. Ganho ou proposta aprovada não confirmam pagamento.</p>
  </>}
  {input.contractsCount!==undefined&&a.state==="available"&&<AgencyFlowEvidence/>}
  {canUseAuditAi&&a.state==="available"&&<AgencyCommercialAuditAi/>}
  <div className="flex flex-wrap gap-2"><button type="button" className="rounded-md bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground" onClick={onPipeline}>Revisar pipeline</button><Link className="rounded-md border border-border px-3 py-2 text-sm font-semibold" to="/app/propostas">Abrir Propostas</Link>{input.contractsCount!==undefined&&<Link className="rounded-md border border-border px-3 py-2 text-sm font-semibold" to="/app/contratos">Abrir Contratos</Link>}</div>
 </section>
}
