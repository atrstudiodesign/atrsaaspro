import {useState} from "react";
import {CheckCircle2,ChevronDown,FileText,TrendingUp,Wallet,ChartNoAxesCombined,Layers3} from "lucide-react";
import {useNavigate} from "react-router-dom";
import {Field,inputCls} from "@/components/ui-kit";
import {formatDocumentMoney as money} from "@/lib/documents";
import {quote,forecast,validCurrency} from "./model.mjs";

const currencies=["BRL","EUR","USD"];
const scenarios={conservative:-15,base:0,optimistic:15};
const costFields={hours:"Horas",hourCost:"Custo por hora",thirdParty:"Terceiros",allocated:"Rateio",fee:"Taxas (%)",margin:"Margem-alvo (%)"};
export const agencyPilotEnabled=(user)=>process.env.REACT_APP_AGENCY_PILOT==="true"&&Boolean(user?.role!=="client"&&user?.tenant_id&&user.tenant_id===process.env.REACT_APP_AGENCY_PILOT_TENANT_ID&&(user.is_super_admin||user.effective_permissions?.["crm.write"]===true));
export function AgencyPilot({tenantId,opportunities,stages,loading,available}){
 const navigate=useNavigate();
 const [chartCurrency,setChartCurrency]=useState("");
 const [choice,setChoice]=useState(""),[overrides,setOverrides]=useState({}),[scenario,setScenario]=useState("base");
 const [cost,setCost]=useState({}),[cycle,setCycle]=useState(""),[installments,setInstallments]=useState("");
 const row=opportunities.find(o=>String(o.id)===choice);
 const current=overrides[choice]||{};
 const currency=current.currency||row?.currency||"";
 const setOverride=(key,value)=>setOverrides(prev=>({...prev,[choice]:{...prev[choice],[key]:value}}));
 const summary=forecast(opportunities,overrides,scenarios[scenario]);
 const result=quote(cost);
 const count=Number(installments);
 const ready=available&&row&&result&&validCurrency(currency)&&cycle&&Number.isInteger(count)&&count>=1&&count<=36;
 const rows=opportunities.filter(x=>x.stage!=="perdido");
 const month=String(row?.expected_close||"").slice(0,7);
 const selectedSummary=row?summary.cells.find(c=>c.currency===currency&&c.month===month):summary.cells.length===1?summary.cells[0]:null;
 const moneyValue=(cents,unit)=>money(cents/100,unit);
 const priced=result&&validCurrency(currency);
 const showCount=Number.isInteger(count)&&count>=1&&count<=36;
 const cents=priced?Math.round(result.price*100):0;
 const unit=showCount?Math.floor(cents/count):0;
 const rest=showCount?cents%count:0;
 const parcel=showCount&&priced?(rest?`${count-rest} × ${moneyValue(unit,currency)} + ${rest} × ${moneyValue(unit+1,currency)}`:`${count} × ${moneyValue(unit,currency)}`):null;
 const field=(key)=><Field key={key} label={costFields[key]}><input aria-label={costFields[key]} className={inputCls} type="number" min="0" step="0.01" value={cost[key]??""} onChange={e=>setCost({...cost,[key]:e.target.value})}/></Field>;
 const focus=selectedSummary?`${selectedSummary.month.split("-").reverse().join("/")} · ${selectedSummary.currency}`:"Por período e moeda";
 return <section id="gestao-agencia" aria-label="Pipeline e precificação" className="agency-pilot">
  <div className="agency-metrics" aria-label="Resumo do pipeline">
   <Metric icon={TrendingUp} title="Previsão ponderada" value={selectedSummary?moneyValue(selectedSummary.forecastCents,selectedSummary.currency):"—"} detail={focus}/>
   <Metric icon={CheckCircle2} title="Vendas ganhas" value={selectedSummary?moneyValue(selectedSummary.wonCents,selectedSummary.currency):"—"} detail={focus}/>
   <Metric icon={Wallet} title="Recebido" value="Indisponível" detail="Sem vínculo de liquidação validado"/>
  </div>
  {loading?<p className="agency-notice" role="status">Carregando oportunidades…</p>:!available?<p className="agency-notice" role="status">Não foi possível consultar o CRM.</p>:<>
  <Overview cells={summary.cells} unit={chartCurrency || (validCurrency(currency)?currency:"")} onUnit={setChartCurrency} opportunities={opportunities} stages={stages}/>
  <div className="agency-studio">
   <div className="agency-inputs">
    <div className="agency-card">
     <BlockTitle number="01" title="Oportunidade" text="Escolha um negócio do CRM e revise a previsão."/>
     <div className="agency-grid-two">
      <Field label="Oportunidade"><select aria-label="Oportunidade" className={inputCls} value={choice} onChange={e=>{setChoice(e.target.value);setCost({});setCycle("");setInstallments("");}}><option value="">Selecione no CRM</option>{rows.map(o=><option key={o.id} value={o.id}>{o.title} · {o.client||"Cliente a confirmar"}</option>)}</select></Field>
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


function Overview({cells,unit,onUnit,opportunities,stages}){
 const units=[...new Set(cells.map(c=>c.currency))];
 const currency=units.includes(unit)?unit:units[0];
 const months=cells.filter(c=>c.currency===currency);
 const peak=months.reduce((largest,c)=>Math.max(largest,c.forecastCents,c.wonCents),1);
 const countByStage=opportunities.reduce((counts,row)=>{counts.set(row.stage,(counts.get(row.stage)||0)+1);return counts;},new Map());
 const visibleStages=stages.filter(s=>s.id!=="perdido");
 const stagePeak=visibleStages.reduce((largest,s)=>Math.max(largest,countByStage.get(s.id)||0),1);
 const width=(value,max)=>({width:Math.max(0,Math.min(100,(value/max)*100))+"%"});
 return <div className="agency-overview">
  <section className="agency-overview-card" aria-label="Desempenho por mês">
   <div className="agency-overview-heading">
    <h3><ChartNoAxesCombined size={17} aria-hidden="true"/> Desempenho por mês</h3>
    {!!units.length&&<label>Moeda <select aria-label="Moeda do gráfico" value={currency} onChange={e=>onUnit(e.target.value)}>{units.map(c=><option key={c}>{c}</option>)}</select></label>}
   </div>
   {months.length?<><ul className="agency-chart-list" aria-label="Previsão e vendas ganhas por mês">
    {months.map(c=><li key={c.month} className="agency-chart-row">
     <span className="agency-chart-date">{c.month.split("-").reverse().join("/")}</span>
     <div className="agency-series">
      <div><span className="agency-track" aria-hidden="true"><i style={width(c.forecastCents,peak)}/></span><b aria-label={"Previsto "+money(c.forecastCents/100,currency)}>{money(c.forecastCents/100,currency)}</b></div>
      <div><span className="agency-track is-won" aria-hidden="true"><i style={width(c.wonCents,peak)}/></span><b aria-label={"Ganho "+money(c.wonCents/100,currency)}>{money(c.wonCents/100,currency)}</b></div>
     </div>
    </li>)}
   </ul><div className="agency-chart-key"><span>Previsão ponderada</span><span>Vendas ganhas</span></div></>:<p className="agency-overview-empty">Sem valores classificados. Informe moeda, previsão de fechamento e probabilidade para acompanhar o mês.</p>}
  </section>
  <section className="agency-overview-card" aria-label="Pipeline por etapa">
   <div className="agency-overview-heading"><h3><Layers3 size={17} aria-hidden="true"/> Pipeline por etapa</h3></div>
   {visibleStages.some(s=>countByStage.has(s.id))?<ul className="agency-stage-list">{visibleStages.map(s=>{const total=countByStage.get(s.id)||0;return <li key={s.id}><span>{s.label}</span><span className="agency-track" aria-hidden="true"><i style={width(total,stagePeak)}/></span><b>{total}</b></li>;})}</ul>:<p className="agency-overview-empty">Nenhuma oportunidade nas etapas em acompanhamento.</p>}
  </section>
 </div>;
}
