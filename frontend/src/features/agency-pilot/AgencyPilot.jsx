import {useState} from "react";
import {useNavigate} from "react-router-dom";
import {Field,inputCls} from "@/components/ui-kit";
import {formatDocumentMoney as money} from "@/lib/documents";
import {quote,forecast,validCurrency,scenarioOffset} from "./model.mjs";

const currencies=["BRL","EUR","USD"];
const defaults={conservative:"-15",base:"0",optimistic:"15"};
const scenarioLabels={conservative:"Conservador",base:"Base",optimistic:"Otimista"};
const costFields={hours:"Horas",hourCost:"Custo por hora",thirdParty:"Terceiros",allocated:"Rateio",fee:"Taxas (%)",margin:"Margem-alvo (%)"};
export const agencyPilotEnabled=(user)=>process.env.REACT_APP_AGENCY_PILOT==="true"&&Boolean(user?.role!=="client"&&user?.tenant_id&&user.tenant_id===process.env.REACT_APP_AGENCY_PILOT_TENANT_ID&&(user.is_super_admin||user.effective_permissions?.["crm.write"]===true));
export function AgencyPilot({tenantId,opportunities,stages,loading,available}){
 const navigate=useNavigate();
 const [choice,setChoice]=useState(""),[overrides,setOverrides]=useState({}),[scenario,setScenario]=useState("base"),[adjustments,setAdjustments]=useState(defaults);
 const [cost,setCost]=useState({}),[cycle,setCycle]=useState(""),[installments,setInstallments]=useState("");
 const row=opportunities.find(o=>String(o.id)===choice);
 const current=overrides[choice]||{};
 const currency=current.currency||row?.currency||"";
 const setOverride=(key,value)=>setOverrides(prev=>({...prev,[choice]:{...prev[choice],[key]:value}}));
 const offset=scenarioOffset(scenario,adjustments[scenario]);
 const summary=offset===null?null:forecast(opportunities,overrides,offset);
 const result=quote(cost);
 const count=Number(installments);
 const ready=available&&row&&result&&validCurrency(currency)&&cycle&&Number.isInteger(count)&&count>=1&&count<=36;
 const rows=opportunities.filter(x=>x.stage!=="perdido");
 return <section id="gestao-agencia" aria-labelledby="agency-heading" className="space-y-4 rounded-xl border border-border bg-card p-4 sm:p-6">
  <div><p className="text-xs font-semibold uppercase tracking-wide text-primary">Piloto interno</p><h2 id="agency-heading" className="text-xl font-bold">Gestão da Agência</h2>
  <p className="text-sm text-muted-foreground">Pipeline por moeda e simulação de preço. Premissas temporárias, sem alterar o CRM ou o financeiro.</p></div>
  {loading?<p role="status">Carregando oportunidades…</p>:!available?<p role="status">Não foi possível consultar o CRM.</p>:<>
  <div className="grid gap-3 md:grid-cols-2">
   <Field label="Oportunidade"><select aria-label="Oportunidade" className={inputCls} value={choice} onChange={e=>{setChoice(e.target.value);setCost({});setCycle("");setInstallments("");}}><option value="">Selecione no CRM</option>{rows.map(o=><option key={o.id} value={o.id}>{o.title} · {o.client||"Cliente a confirmar"}</option>)}</select></Field>
   <Field label="Cenário"><select aria-label="Cenário" className={inputCls} value={scenario} onChange={e=>setScenario(e.target.value)}>{Object.entries(scenarioLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></Field>
  </div>
  {scenario!=="base"&&<div className="grid gap-3 md:grid-cols-2"><Field label="Ajuste do cenário (pontos percentuais)"><input aria-label="Ajuste do cenário (pontos percentuais)" className={inputCls} type="number" step="1" min={scenario==="conservative"?-100:0} max={scenario==="conservative"?0:100} value={adjustments[scenario]} onChange={e=>setAdjustments({...adjustments,[scenario]:e.target.value})}/></Field><button type="button" className="self-end rounded-md border border-border p-2" onClick={()=>setAdjustments({...adjustments,[scenario]:defaults[scenario]})}>Restaurar ajuste do cenário</button></div>}
  {row&&<div className="grid gap-3 md:grid-cols-2">
   <p className="text-sm">Fecho previsto: {row.expected_close||"Não informado"} · Etapa: {stages.find(x=>x.id===row.stage)?.label||"Não informada"}</p>
   <Field label="Moeda da oportunidade"><select aria-label="Moeda da oportunidade" className={inputCls} value={validCurrency(currency)?currency:""} onChange={e=>{setCost({});setOverride("currency",e.target.value||null)}}><option value="">Moeda não classificada</option>{currencies.map(c=><option key={c}>{c}</option>)}</select></Field>
   {row.value!==null&&row.value!==undefined&&row.value!==""&&<p className="text-sm">Valor informado: {validCurrency(currency)?money(Number(row.value),currency):`${row.value} (moeda não classificada)`}</p>}
   {row.stage!=="venda"&&<Field label="Probabilidade base (%)"><input aria-label="Probabilidade base (%)" className={inputCls} type="number" min="0" max="100" value={current.probability??""} onChange={e=>setOverride("probability",e.target.value)}/></Field>}
  </div>}
  <div className="grid gap-2 md:grid-cols-2">{summary?.cells.map(c=><div className="rounded-md border border-border p-3" key={c.month+c.currency}><strong>{c.month} · {c.currency}</strong><p>Previsto ponderado: {money(c.forecastCents/100,c.currency)}</p><p>Ganho: {money(c.wonCents/100,c.currency)}</p></div>)}</div>
  {summary&&!summary.cells.length&&<p className="text-sm">Sem valores classificados para previsão.</p>}
  {!!summary?.excluded.length&&<p className="text-sm">{summary.excluded.length} fora dos totais por falta de moeda, mês, valor ou probabilidade válidos.</p>}
  {!summary&&<p role="status">Informe um ajuste válido: de −100 a 0 no conservador ou de 0 a 100 no otimista.</p>}
  <p className="text-sm text-muted-foreground">Recebido: indisponível por oportunidade, sem vínculo de liquidação validado.</p>
  <div className="space-y-3 border-t border-border pt-4"><h3 className="font-bold">Precificação</h3>
   <p className="text-sm text-muted-foreground">Informe todos os custos na mesma moeda. Digite 0 para itens não aplicáveis.</p>
   <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{Object.entries(costFields).map(([key,label])=><Field key={key} label={label}><input aria-label={label} className={inputCls} type="number" min="0" step="0.01" value={cost[key]??""} onChange={e=>setCost({...cost,[key]:e.target.value})}/></Field>)}</div>
   {result&&validCurrency(currency)?<p aria-live="polite">Mínimo: {money(result.minimum,currency)} · Recomendado: <strong>{money(result.price,currency)}</strong> · Resultado estimado: {money(result.profit,currency)} ({(100*result.profit/result.price).toFixed(2)}%)</p>:<p className="text-sm">Selecione uma oportunidade e sua moeda. Informe custos válidos e mantenha taxas + margem abaixo de 100%.</p>}
   <div className="grid gap-3 sm:grid-cols-2">
    <Field label="Periodicidade"><select aria-label="Periodicidade" value={cycle} className={inputCls} onChange={e=>setCycle(e.target.value)}><option value="">Selecione</option><option value="unique">Pagamento único</option><option value="monthly">Mensal</option></select></Field>
    <Field label="Parcelas no ciclo (1–36)"><input aria-label="Parcelas no ciclo (1–36)" className={inputCls} type="number" min="1" max="36" value={installments} onChange={e=>setInstallments(e.target.value)}/></Field>
   </div>
   <button type="button" disabled={!ready} className="rounded-md bg-primary px-4 py-2 font-semibold text-primary-foreground disabled:opacity-50" onClick={()=>navigate("/app/propostas",{state:{agencySeed:{tenantId,opportunityId:row.id,currency,price:result.price,cycle,installments:count}}})}>Revisar proposta em rascunho</button>
  </div></>}
 </section>
}
