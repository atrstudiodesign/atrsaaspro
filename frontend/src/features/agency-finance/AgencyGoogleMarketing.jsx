import {useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {http} from "@/lib/api";
import {googleSnapshotFreshness} from "./google-freshness.mjs";

const sourceLabels={analytics:"Google Analytics 4",ads:"Google Ads"};
const statusLabels={not_connected:"Conta Google desconectada.",needs_configuration:"Origem ainda não vinculada no Google Hub.",no_data:"Nenhum recorte armazenado para esse mês e vínculo.",unavailable:"Não foi possível ler os dados armazenados."};
const formatDate=s=>typeof s==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(s)?s.split("-").reverse().join("/"):"Não registrada";
const metricNumber=n=>typeof n==="number"&&Number.isFinite(n)?new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2}).format(n):"Sem dado";
const amount=(n,c)=>typeof n==="number"&&Number.isFinite(n)&&typeof c==="string"&&/^[A-Z]{3}$/.test(c)?new Intl.NumberFormat("pt-BR",{style:"currency",currency:c}).format(n):"Sem dado ou moeda";

function Source({source,data,month}){
 const x=data?.metric;
 const freshness=googleSnapshotFreshness(month,x?.syncedAt);
 const syncTime=freshness.at?new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"}).format(freshness.at):"não registrada";
 const rows=source==="analytics"?[["Sessões",metricNumber(x?.sessions)],["Visualizações",metricNumber(x?.views)],["Eventos principais",metricNumber(x?.keyEvents)]]
  :[["Cliques",metricNumber(x?.clicks)],["Impressões",metricNumber(x?.impressions)],["Investimento na moeda da conta",amount(x?.cost,x?.currency)],["Conversões atribuídas pelo Ads",metricNumber(x?.conversions)]];
 return <article className="space-y-2 rounded-lg border border-border p-3">
  <h4 className="font-semibold">{sourceLabels[source]}</h4>
  {data?.status==="ok"&&x?<><p className="text-xs text-muted-foreground">{formatDate(x.start)} a {formatDate(x.end)} · {x.completeMonth?"Mês completo":"Recorte que não equivale ao mês completo"}. </p>
  <p className={"text-xs "+(freshness.stale?"font-semibold text-amber-700 dark:text-amber-300":"text-muted-foreground")}><span>Última coleta deste recorte: {syncTime}{freshness.at?" (Brasília)":""}.</span>{freshness.stale&&<> Dados deste mês sem coleta recente. Abra o Google Hub para sincronizar.</>}</p>
  <dl className="space-y-1">{rows.map(([label,value])=><div key={label} className="flex flex-wrap justify-between gap-x-2 text-sm"><dt>{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl></>:<p className="text-sm text-muted-foreground">{statusLabels[data?.status]||"Origem não confirmada."}</p>}
 </article>;
}
export default function AgencyGoogleMarketing({tenantId,month}){
 const request=useRef(null),[state,setState]=useState({status:"idle"});
 useEffect(()=>()=>request.current?.abort(),[]);
 async function load(){
  if(request.current||!tenantId||!month)return;
  const controller=new AbortController();
  request.current=controller;
  setState({status:"loading"});
  try{
   const {data}=await http.get("/google-insights?mode=agency-marketing&month="+encodeURIComponent(month),{signal:controller.signal,timeout:12000});
   if(controller.signal.aborted)return;
   if(data?.tenant_id!==tenantId||data?.month!==month){setState({status:"error"});return;}
   setState({status:"loaded",sources:data.sources});
  }catch(_){if(!controller.signal.aborted)setState({status:"error"});}
  finally{if(request.current===controller)request.current=null;}
 }
 return <section aria-labelledby="agency-marketing-google" className="space-y-2 rounded-lg border border-border p-3">
  <h3 id="agency-marketing-google" className="font-semibold">Dados do Google Hub</h3>
  <p className="text-sm text-muted-foreground">Consulta os recortes armazenados da empresa ativa. A consulta não atualiza o Google em tempo real nem preenche o simulador. As fontes não são somadas. Eventos e conversões não comprovam receita ou pagamento recebido.</p>
  <div className="flex flex-wrap items-center gap-3"><button type="button" onClick={load} disabled={!month||state.status==="loading"} className="rounded border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50">{state.status==="loading"?"Consultando…":"Consultar dados salvos"}</button><Link className="text-sm underline" to="/app/conta-google">Abrir Google Hub</Link></div>
  {!month&&<p className="text-xs text-muted-foreground">Selecione o mês de referência para consultar.</p>}
  <div aria-live="polite">{state.status==="error"&&<p className="text-sm text-muted-foreground">Não foi possível confirmar os dados para esta empresa. Use as premissas manuais ou confira a conexão no Google Hub.</p>}
  {state.status==="loaded"&&<div className="grid gap-2 sm:grid-cols-2">{Object.keys(sourceLabels).map(source=><Source key={source} source={source} data={state.sources?.[source]} month={month}/>)}</div>}</div>
 </section>;
}
