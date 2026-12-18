import {useState} from "react";
import {CheckCircle2,ChevronDown,FileText,TrendingUp,Wallet,Layers3,ArrowRight,BriefcaseBusiness,CalendarDays,Target,KanbanSquare,ArrowUpRight} from "lucide-react";
import {Area,AreaChart,CartesianGrid,Legend,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import {useNavigate} from "react-router-dom";
import {Field,inputCls} from "@/components/ui-kit";
import {formatDocumentMoney as money} from "@/lib/documents";
import {quote,forecast,validCurrency} from "./model.mjs";

const currencies=["BRL","EUR","USD"];
const scenarios={conservative:-15,base:0,optimistic:15};
const costFields={hours:"Horas",hourCost:"Custo por hora",thirdParty:"Terceiros",allocated:"Rateio",fee:"Taxas (%)",margin:"Margem-alvo (%)"};
export const agencyPilotEnabled=(user)=>process.env.REACT_APP_AGENCY_PILOT==="true"&&Boolean(user?.role!=="client"&&user?.tenant_id&&user.tenant_id===process.env.REACT_APP_AGENCY_PILOT_TENANT_ID&&(user.is_super_admin||user.effective_permissions?.["crm.write"]===true));
export function AgencyPilot({tenantId,opportunities,stages,loading,available,view,onView}){
 const navigate=useNavigate();
 const [chartCurrency,setChartCurrency]=useState("");
 const [choice,setChoice]=useState(""),[overrides,setOverrides]=useState({}),[scenario,setScenario]=useState("base");
 const [cost,setCost]=useState({}),[cycle,setCycle]=useState(""),[installments,setInstallments]=useState("");
 const row=opportunities.find(o=>String(o.id)===choice);
 const selectOpportunity=id=>{setChoice(id);setCost({});setCycle("");setInstallments("");};
 const current=overrides[choice]||{};
 const currency=current.currency||row?.currency||"";
 const setOverride=(key,value)=>setOverrides(prev=>({...prev,[choice]:{...prev[choice],[key]:value}}));
 const summary=forecast(opportunities,overrides,scenarios[scenario]);
 const result=quote(cost);
 const count=Number(installments);
 const ready=available&&row&&result&&validCurrency(currency)&&cycle&&Number.isInteger(count)&&count>=1&&count<=36;
 const rows=opportunities.filter(x=>x.stage!=="perdido");
 const moneyValue=(cents,unit)=>money(cents/100,unit);
 const priced=result&&validCurrency(currency);
 const showCount=Number.isInteger(count)&&count>=1&&count<=36;
 const cents=priced?Math.round(result.price*100):0;
 const unit=showCount?Math.floor(cents/count):0;
 const rest=showCount?cents%count:0;
 const parcel=showCount&&priced?(rest?`${count-rest} × ${moneyValue(unit,currency)} + ${rest} × ${moneyValue(unit+1,currency)}`:`${count} × ${moneyValue(unit,currency)}`):null;
 const field=(key)=><Field key={key} label={costFields[key]}><input aria-label={costFields[key]} className={inputCls} type="number" min="0" step="0.01" value={cost[key]??""} onChange={e=>setCost({...cost,[key]:e.target.value})}/></Field>;
 const openPricing=(id)=>{if(id)selectOpportunity(String(id));onView("pipeline");};
 if(view==="visao")return <section id="gestao-agencia" aria-label="Visão geral da agência" className="agency-pilot">
  {loading?<p className="agency-notice" role="status">Carregando oportunidades…</p>:!available?<p className="agency-notice" role="status">Não foi possível consultar o CRM.</p>:
  <Overview cells={summary.cells} unit={chartCurrency} onUnit={setChartCurrency} opportunities={opportunities} stages={stages} openPricing={openPricing}/>}
 </section>;

 return <section id="gestao-agencia" aria-label="Pipeline e precificação" className="agency-pilot">
  {loading?<p className="agency-notice" role="status">Carregando oportunidades…</p>:!available?<p className="agency-notice" role="status">Não foi possível consultar o CRM.</p>:<>
  <div className="agency-pricing-intro"><div><h3>Precificação</h3><p>Calcule o preço, defina as parcelas e revise antes de criar o rascunho.</p></div><button type="button" className="agency-back" onClick={()=>onView("visao")}>Voltar à visão geral</button></div>
  <div className="agency-studio">
   <div className="agency-inputs">
    <div className="agency-card">
     <BlockTitle number="01" title="Oportunidade" text="Escolha um negócio do CRM e revise a previsão."/>
     <div className="agency-grid-two">
      <Field label="Oportunidade"><select aria-label="Oportunidade" className={inputCls} value={choice} onChange={e=>selectOpportunity(e.target.value)}><option value="">Selecione no CRM</option>{rows.map(o=><option key={o.id} value={o.id}>{o.title} · {o.client||"Cliente a confirmar"}</option>)}</select></Field>
      <Field label="Cenário"><select aria-label="Cenário" className={inputCls} value={scenario} onChange={e=>setScenario(e.target.value)}><option value="conservative">Conservador (−15 p.p.)</option><option value="base">Base</option><option value="optimistic">Otimista (+15 p.p.)</option></select></Field>
      {row&&<>
       <Field label="Moeda da oportunidade"><select aria-label="Moeda da oportunidade" className={inputCls} value={validCurrency(currency)?currency:""} onChange={e=>{setCost({});setOverride("currency",e.target.value||null)}}><option value="">Moeda não classificada</option>{currencies.map(c=><option key={c}>{c}</option>)}</select></Field>
       {row.stage!=="venda"&&<Field label="Probabilidade base (%)"><input aria-label="Probabilidade base (%)" className={inputCls} type="number" min="0" max="100" value={current.probability??""} onChange={e=>setOverride("probability",e.target.value)}/></Field>}
      </>}
     </div>
     {row&&<p className="agency-opportunity"><span>{stages.find(x=>x.id===row.stage)?.label||"Sem etapa"}</span><span>{row.expected_close?row.expected_close.split("-").reverse().join("/"):"Fecho não informado"}</span>{row.value!=null&&row.value!==""&&<strong>{validCurrency(currency)?money(Number(row.value),currency):`${row.value} (sem moeda)`}</strong>}</p>}
    </div>
    <div className="agency-card">
     <BlockTitle number="02" title="Precificação" text="Use a mesma moeda em todos os campos. Informe zero quando não se aplicar."/>
     <div className="agency-grid-three">{["hours","hourCost","margin","thirdParty","allocated","fee"].map(field)}</div>
    </div>
   </div>
   <aside className="agency-card agency-result" aria-label="Resumo da proposta">
    <BlockTitle number="03" title="Resumo da proposta" text="Pronto para revisar no editor, sem enviar ou cobrar."/>
    <div className="agency-recommendation" aria-live="polite">
     <span>Preço recomendado</span>
     <strong>{priced?money(result.price,currency):"—"}</strong>
     <small>{priced?`Mínimo ${money(result.minimum,currency)} · Margem ${(100*result.profit/result.price).toLocaleString("pt-BR",{maximumFractionDigits:2})}%`:"Preencha custos, moeda e margem para calcular."}</small>
    </div>
    <div className="agency-grid-two">
     <Field label="Periodicidade"><select aria-label="Periodicidade" value={cycle} className={inputCls} onChange={e=>setCycle(e.target.value)}><option value="">Selecione</option><option value="unique">Pagamento único</option><option value="monthly">Mensal</option></select></Field>
     <Field label="Parcelas no ciclo (1–36)"><input aria-label="Parcelas no ciclo (1–36)" className={inputCls} type="number" min="1" max="36" value={installments} onChange={e=>setInstallments(e.target.value)}/></Field>
    </div>
    {parcel&&<p className="agency-parcel">{parcel} <small>{cycle==="monthly"?"por ciclo mensal":"sem juros"}</small></p>}
    <button type="button" disabled={!ready} className="agency-action" onClick={()=>navigate("/app/propostas",{state:{agencySeed:{tenantId,opportunityId:row.id,currency,price:result.price,cycle,installments:count}}})}><FileText aria-hidden="true" size={17}/> Revisar proposta em rascunho</button>
   </aside>
  </div>
  <details className="agency-detail">
   <summary><ChevronDown size={17} aria-hidden="true"/> Previsões por período e moeda</summary>
   <div className="agency-detail-body">
    {summary.cells.length?<div className="agency-forecast-list">{summary.cells.map(c=><div key={c.month+c.currency}><strong>{c.month.split("-").reverse().join("/")} · {c.currency}</strong><span>Previsto {moneyValue(c.forecastCents,c.currency)}</span><span>Ganho {moneyValue(c.wonCents,c.currency)}</span></div>)}</div>:<p>Sem valores classificados para previsão.</p>}
    {!!summary.excluded.length&&<p>{summary.excluded.length} fora dos totais por falta de moeda, mês, valor ou probabilidade válidos.</p>}
   </div>
  </details>
  </>}
 </section>
}
function Metric({icon:Icon,title,value,detail}){
 return <div className="agency-metric"><Icon aria-hidden="true" size={18}/><div><span>{title}</span><strong>{value}</strong><small>{detail}</small></div></div>;
}
function BlockTitle({number,title,text}){
 return <header className="agency-block-title"><span aria-hidden="true">{number}</span><div><h3>{title}</h3><p>{text}</p></div></header>;
}


function Overview({cells,unit,onUnit,opportunities,stages,openPricing}){
 const units=[...new Set(cells.map(c=>c.currency))];
 const currency=units.includes(unit)?unit:units[0];
 const months=cells.filter(c=>c.currency===currency).slice(-6);
 const recent=months.at(-1);
 const countByStage=opportunities.reduce((map,row)=>map.set(row.stage,(map.get(row.stage)||0)+1),new Map());
 const activeStages=stages.filter(s=>s.id!=="perdido"&&s.id!=="venda");
 const activeIds=new Set(activeStages.map(s=>s.id));
 const countOpen=activeStages.reduce((n,s)=>n+(countByStage.get(s.id)||0),0);
 const countWon=countByStage.get("venda")||0;
 const countLost=countByStage.get("perdido")||0;
 const outcomes=[{label:"Em negociação",value:countOpen,color:"#4576cd"},{label:"Ganhas",value:countWon,color:"#52b141"},{label:"Perdidas",value:countLost,color:"#ec7837"}];
 const countTotal=countOpen+countWon+countLost;
 const dateNow=new Date();
 const today=[dateNow.getFullYear(),String(dateNow.getMonth()+1).padStart(2,"0"),String(dateNow.getDate()).padStart(2,"0")].join("-");
 const closing=opportunities.filter(row=>activeIds.has(row.stage)&&/^\d{4}-\d{2}-\d{2}$/.test(row.expected_close)&&row.expected_close>=today).sort((a,b)=>a.expected_close.localeCompare(b.expected_close)).slice(0,4);
 const monthLabel=value=>value.split("-").reverse().join("/");
 const chart=months.map(c=>({label:monthLabel(c.month),Previsto:c.forecastCents/100,Ganhas:c.wonCents/100}));
 const axisMoney=v=>new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(v);
 return <div className="agency-command kit-eclan">
  <div className="agency-command-toolbar">
   <div><h3>Visão geral</h3><p>Oportunidades, previsão de vendas e próximos fechamentos.</p></div>
   <button type="button" className="agency-action" onClick={()=>openPricing()}>Simular preço <ArrowRight size={16} aria-hidden="true"/></button>
  </div>
  <div className="kit-dashboard">
   <div className="kit-main">
    <div className="kit-kpis" aria-label="Indicadores comerciais">
     <Metric icon={BriefcaseBusiness} title="Em negociação" value={countOpen.toLocaleString("pt-BR")} detail="Oportunidades abertas"/>
     <Metric icon={CheckCircle2} title="Vendas ganhas" value={countWon.toLocaleString("pt-BR")} detail="Negócios marcados como venda"/>
    </div>
    <div className="kit-finance" aria-label="Previsão e recebimentos">
     <div><TrendingUp aria-hidden="true"/><span>Previsão ponderada<strong>{recent?money(recent.forecastCents/100,currency):"—"}</strong><small>{recent?monthLabel(recent.month)+" · "+currency:"Sem valores classificados"}</small></span></div>
     <div><Wallet aria-hidden="true"/><span>Recebido<strong>Indisponível</strong><small>Sem liquidação validada</small></span></div>
    </div>
    <section className="agency-overview-card kit-performance" aria-label="Desempenho por mês">
     <div className="agency-overview-heading">
      <div><h3>Desempenho por mês</h3><p>Pela data prevista de fechamento</p></div>
      {!!units.length&&<label>Moeda <select aria-label="Moeda do gráfico" value={currency} onChange={e=>onUnit(e.target.value)}>{units.map(c=><option key={c}>{c}</option>)}</select></label>}
     </div>
     {chart.length?<><div className="kit-plot" aria-hidden="true">
      <ResponsiveContainer width="100%" height="100%"><AreaChart data={chart} margin={{left:0,right:12,top:12,bottom:2}}>
       <CartesianGrid vertical={false} stroke="#eceef2" strokeDasharray="3 3"/><XAxis dataKey="label" axisLine={false} tickLine={false} tick={{fontSize:11,fill:"#515665"}}/><YAxis width={46} tickFormatter={axisMoney} axisLine={false} tickLine={false} tick={{fontSize:11,fill:"#515665"}}/>
       <Tooltip formatter={(value)=>money(value,currency)}/><Legend iconType="circle" wrapperStyle={{fontSize:12}}/>
       <Area type="linear" dataKey="Ganhas" name="Vendas ganhas" stroke="#ed7a21" fill="#ff8e26" fillOpacity={.55} strokeWidth={2} dot={{r:3,fill:"#ed7a21"}} isAnimationActive={false}/>
       <Area type="linear" dataKey="Previsto" name="Previsão ponderada" stroke="#398b2f" fill="#52b141" fillOpacity={.52} strokeWidth={2} dot={{r:3,fill:"#398b2f"}} isAnimationActive={false}/>
      </AreaChart></ResponsiveContainer>
     </div><ul className="kit-plot-values" aria-label="Valores por período">{chart.map(c=><li key={c.label}><strong>{c.label}</strong><span><span className="sr-only">Previsto </span>{money(c.Previsto,currency)}</span><span><span className="sr-only">Ganhas </span>{money(c.Ganhas,currency)}</span></li>)}</ul></>:<p className="agency-overview-empty">Sem valores classificados. Informe moeda e probabilidade na precificação.</p>}
    </section>
    <section className="agency-overview-card agency-closing" aria-label="Próximos fechamentos">
     <div className="agency-overview-heading"><div><h3>Próximos fechamentos</h3><p>Abra uma oportunidade e simule o preço.</p></div><CalendarDays size={20} aria-hidden="true"/></div>
     {closing.length?<ul className="agency-closing-list">{closing.map(row=><li key={row.id}><button type="button" onClick={()=>openPricing(row.id)}><span><b>{row.title}</b><small>{row.client||"Cliente a confirmar"}</small></span><span className="agency-closing-stage">{stages.find(s=>s.id===row.stage)?.label}</span><time dateTime={row.expected_close}>{row.expected_close.split("-").reverse().join("/")}</time><ArrowRight size={16} aria-hidden="true"/></button></li>)}</ul>:<p className="agency-overview-empty">Sem oportunidades com fechamento futuro informado.</p>}
    </section>
   </div>
   <aside className="kit-rail" aria-label="Indicadores do pipeline">
    <section className="agency-overview-card kit-pipeline" aria-label="Pipeline por etapa">
     <div className="agency-overview-heading"><div><h3>Pipeline por etapa</h3><p>Participação nos negócios em aberto</p></div><Layers3 size={19} aria-hidden="true"/></div>
     <ul className="kit-stage-list">{activeStages.map((s,i)=>{const total=countByStage.get(s.id)||0;return <li key={s.id} data-index={i}><span className="kit-stage-icon"><KanbanSquare size={17} aria-hidden="true"/></span><span><b>{s.label}</b><span className="agency-track" aria-hidden="true"><i style={{width:(countOpen?100*total/countOpen:0)+"%"}}/></span></span><strong>{total}</strong></li>;})}</ul>
    </section>
    <section className="agency-overview-card kit-outcomes" aria-label="Distribuição por situação">
     <div className="agency-overview-heading"><div><h3>Distribuição por situação</h3><p>Carteira comercial do CRM</p></div><Target size={19} aria-hidden="true"/></div>
     <div className="kit-gauges" aria-hidden="true">{outcomes.map((o,i)=><i key={o.label} style={{"--kit-ring":o.color,"--kit-level":i,"--kit-angle":(countTotal?180*o.value/countTotal:0)+"deg"}}/>)}</div>
     <ul className="kit-outcome-list">{outcomes.map(o=><li key={o.label}><i aria-hidden="true" style={{background:o.color}}/><span>{o.label}</span><strong>{o.value}</strong></li>)}</ul>
    </section>
    <div className="kit-quick"><div><FileText size={20} aria-hidden="true"/><strong>Montar proposta</strong></div><p>Revise custos e parcelas antes de salvar o rascunho.</p><button type="button" onClick={()=>openPricing()} aria-label="Abrir precificação"><ArrowUpRight size={21} aria-hidden="true"/></button></div>
   </aside>
  </div>
 </div>;
}
