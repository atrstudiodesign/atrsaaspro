import {useState} from "react";
import AgencyGoogleMarketing from "./AgencyGoogleMarketing";
import {Field,inputCls} from "@/components/ui-kit";
import {formatDocumentMoney as money} from "@/lib/documents";
import {agencyPilotEnabled} from "../agency-pilot/AgencyPilot";
import {clientEconomics,monthlyDre,marketing,ote} from "./model.mjs";

const googleMarketingEnabled=process.env.REACT_APP_AGENCY_GOOGLE_MARKETING==="true";
const currencies=["BRL","EUR","USD"];
const pct=n=>n===null?"Sem base suficiente":new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:2}).format(n);
const decimal=n=>n===null?"Sem base suficiente":new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2}).format(n);
const financeFields=(prefix,label)=>[
 [prefix+"Revenue",label+": receita bruta"],[prefix+"Refunds",label+": estornos"],[prefix+"Costs",label+": custos"],[prefix+"Expenses",label+": despesas"]
];
const modules=[
 {id:"client",label:"CAC e DRE por cliente",hint:"Use a mesma coorte no custo de aquisição e na contagem de novos pagantes. Receita e despesas são por competência, não caixa.",
  fields:[["client","Cliente ou referência (opcional usar código)","text"],["acquisition","Custo de aquisição da coorte"],["customers","Novos clientes pagantes da coorte","count"],["revenue","Receita bruta reconhecida"],["refunds","Estornos ainda não descontados"],["direct","Custos diretos"],["allocated","Custos rateados"]],
  result:(f,m)=>{const x=clientEconomics(f);return x&&[["CAC da coorte",m(x.cac)],["Receita líquida do cliente",m(x.net)],["Resultado do cliente",m(x.profit)],["Margem do cliente",pct(x.margin)]];}},
 {id:"monthly",label:"DRE Performance",hint:"Preencha os dois lados com valores por competência. Informe estorno separado só se ainda não estiver deduzido da receita bruta. Não é fluxo de caixa.",
  fields:[...financeFields("budget","Orçamento"),...financeFields("actual","Realizado")],
  result:(f,m)=>{const x=monthlyDre(f);if(!x)return null;return ["budget","actual"].flatMap(key=>{const label=key==="budget"?"Orçamento":"Realizado";return [["Receita líquida · "+label,m(x[key]?.net)],["Custos · "+label,m(x[key]?.cost)],["Despesas · "+label,m(x[key]?.expense)],["Resultado · "+label,m(x[key]?.profit)]]}).concat([["Diferença no resultado",m(x.delta)]]);}},
 {id:"marketing",label:"Marketing",hint:"Premissas manuais. ROAS simulado não indica receita atribuída confirmada nem caixa recebido. A consulta separada ao Google não altera as premissas.",
  fields:[["media","Investimento em mídia"],["extra","Outros custos de aquisição"],["leads","Leads estimados","count"],["conversion","Conversão dos leads em vendas (%)","pct"],["newShare","Parcela das vendas a novos clientes (%)","pct"],["ticket","Ticket médio"],["margin","Margem de contribuição antes da aquisição (%)","pct"]],
  result:(f,m)=>{const x=marketing(f);return x&&[["Vendas estimadas",decimal(x.sales)],["Novos clientes estimados",decimal(x.newCustomers)],["Receita simulada",m(x.revenue)],["ROAS simulado",x.roas===null?"Sem mídia informada":decimal(x.roas)+"×"],["CAC simulado",m(x.cac)],["Contribuição após aquisição",m(x.contribution)]];}},
 {id:"ote",label:"OTE",hint:"Faixas progressivas sobre vendas realizadas: até 80% da meta, de 80% a 100% e acima de 100%. Comissão calculada só sobre cada faixa. Não gera pagamento.",
  fields:[["fixed","Remuneração fixa"],["target","Meta de vendas"],["attained","Vendas realizadas"],["below","Taxa da primeira faixa (%)","pct"],["at","Taxa da segunda faixa (%)","pct"],["above","Taxa acima da meta (%)","pct"]],
  result:(f,m)=>{const x=ote(f);return x&&[["Remuneração na meta (OTE)",m(x.goal)],["Remuneração simulada",m(x.simulated)],["Comissão simulada",m(x.variable)],["Atingimento",pct(x.achievement)]];}}
];
export const agencyFinanceEnabled=(user,premium=false)=>process.env.REACT_APP_AGENCY_FINANCE==="true"&&(premium||agencyPilotEnabled(user))&&Boolean(user.is_super_admin||user.effective_permissions?.["finance.read"]===true);
export function AgencyFinance({user,premium=false}){
 return agencyFinanceEnabled(user,premium)?<FinanceSimulators key={user.tenant_id+":"+user.id} tenantId={user.tenant_id} premium={premium}/>:null;
}
function FinanceSimulators({tenantId,premium}){
 const [active,setActive]=useState(0),[forms,setForms]=useState({});
 const config=modules[active],f=forms[config.id]||{};
 const set=(key,value)=>setForms(prev=>({...prev,[config.id]:{...prev[config.id],[key]:value}}));
 const changeCurrency=currency=>setForms(prev=>({...prev,[config.id]:{currency,month:f.month||""}}));
 const m=n=>n==null?"Sem base suficiente":money(n,f.currency);
 const result=config.result(f,m);
 return <section aria-labelledby="agency-finance-heading" className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6" data-testid="agency-finance">
  <div><h2 id="agency-finance-heading" className="text-xl font-bold">Simuladores da Agência</h2><p className="text-sm text-muted-foreground">Entradas manuais e temporárias. Não gera cobrança, lançamento, publicação ou alteração no CRM.</p></div>
  <Field label="Simulador"><select className={inputCls} value={active} onChange={e=>setActive(Number(e.target.value))}>{modules.map((x,i)=><option key={x.id} value={i}>{x.label}</option>)}</select></Field>
  <p className="text-sm text-muted-foreground">{config.hint} Digite 0 para custos ou ajustes que não se aplicam.</p>
  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
   <Field label="Moeda (trocar limpa valores)"><select className={inputCls} value={f.currency||""} onChange={e=>changeCurrency(e.target.value)}><option value="">Selecione</option>{currencies.map(c=><option key={c}>{c}</option>)}</select></Field>
   <Field label="Mês de referência"><input className={inputCls} type="month" value={f.month||""} onChange={e=>set("month",e.target.value)}/></Field>
   {config.fields.map(([key,label,type])=><Field key={key} label={label}><input className={inputCls} type={type==="text"?"text":"number"} min={type==="text"?undefined:0} max={type==="pct"?100:undefined} step={type==="count"?1:type==="text"?undefined:0.01} value={f[key]??""} onChange={e=>set(key,e.target.value)}/></Field>)}
  </div>
  {googleMarketingEnabled&&premium&&config.id==="marketing"&&<AgencyGoogleMarketing key={tenantId+":"+String(f.month||"")} tenantId={tenantId} month={f.month||""}/>}
  <div aria-live="polite">{result?<dl className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">{result.map(([name,value])=><div className="rounded border border-border p-3" key={name}><dt>{name}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>:<p className="text-sm text-muted-foreground">Preencha moeda, mês e os campos válidos para simular. No OTE, use meta maior que zero e taxas em ordem crescente ou iguais.</p>}</div>
 </section>;
}
