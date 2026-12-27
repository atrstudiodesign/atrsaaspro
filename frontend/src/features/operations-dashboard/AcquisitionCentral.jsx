import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Globe2, RefreshCw, ShieldCheck, Users, MousePointerClick } from "lucide-react";
import { http } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { ATR_TENANT, collectedLabel, fullPeriod, hostScopedSearch, periodDays, ownAcquisitionContext } from "./model";
import SourceStamp from "./SourceStamp";
import { dailyComparison, rankReportedDays } from "@/features/premium-workspace/metrics.mjs";
const Charts=lazy(()=>import("./Charts"));
const fmt=v=>typeof v==="number"&&Number.isFinite(v)?v.toLocaleString("pt-BR"):"—";
const date=collectedLabel;
function Tile({title,value,detail,icon:Icon,to,stamp}) {
 return <article className="atr-evidence-kpi" data-unavailable={value==="—"}>
  <div className="kpi-label"><span>{title}</span><span className="kpi-icon"><Icon size={17} aria-hidden="true"/></span></div>
  <strong>{value}</strong><p className="kpi-detail">{detail}</p>
  {stamp&&<SourceStamp {...stamp}/>}
  <Link className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary" to={to}>Abrir detalhes <ArrowRight size={13}/></Link>
 </article>;
}
export default function AcquisitionCentral({asset="studio",period=periodDays(30)}){
 const {user,accessToken}=useAuth();
 const tenant=user?.tenant_id||user?.tenant?.id;
 if(!ownAcquisitionContext(user)||!accessToken||!["studio","os"].includes(asset))return null;
 return <CentralScope key={tenant+":"+user.id+":"+asset} asset={asset} period={period}/>;
}
function CentralScope({asset,period}){
 const [state,setState]=useState({status:"loading",data:null});
 const [chartView,setChartView]=useState("line"),[rankMetric,setRankMetric]=useState("impressions");
 const active=useRef(null);
 const refresh=useCallback(async()=>{
  if(document.hidden||navigator.onLine===false||active.current)return;
  const controller=new AbortController();active.current=controller;
  try{
   const {data}=await http.get("/growth/acquisition-summary",{signal:controller.signal,timeout:12000});
   if(!controller.signal.aborted)setState(data?.tenant_id===ATR_TENANT&&data?.site==="https://atrstudio.com.br/"?{status:"ready",data}:{status:"error",data:null});
  }catch(error){if(!controller.signal.aborted)setState({status:error?.response?.status===403?"forbidden":"error",data:null});}
  finally{if(active.current===controller)active.current=null;}
 },[]);
 useEffect(()=>{
  void refresh();const timer=setInterval(refresh,300000);
  window.addEventListener("focus",refresh);window.addEventListener("online",refresh);document.addEventListener("visibilitychange",refresh);
  return()=>{clearInterval(timer);active.current?.abort();active.current=null;window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh);};
 },[refresh]);
 if(state.status==="forbidden")return <p role="status" className="atr-ops-box text-sm">Indicadores deste ativo indisponíveis para o seu acesso.</p>;
 const d=state.data,search=d?.search,ga=d?.analytics,idx=d?.indexation,audit=d?.audit,crm=d?.crm;
 const os=d?.atr_os?.site==="https://os.atrstudio.com.br/"&&d.atr_os.property==="554686218"?d.atr_os:null;
 const bridgeLabel=({active:"Importação automática ativa",error:"Falha de importação",waiting:"Aguardando primeira execução",stale:"Última importação atrasada",not_verified:"Importação ainda não homologada"})[crm?.bridge_status]||"Não confirmada";
 const alertCount=audit?.checked_pages>0?fmt(audit.alerts):"—";
 const verdict=idx?.verdict==="PASS"?"Indexação confirmada":idx?.verdict==="FAIL"?"Não aprovada pelo Google":idx?.verdict==="NEUTRAL"?"A verificar":"Não confirmada";
 const searchCut=hostScopedSearch(search,period);
 const trend=dailyComparison(searchCut.daily,"impressions",7),ranking=rankReportedDays(searchCut.daily,rankMetric);
 const gaWindow={start:ga?.from,end:ga?.through},eventWindow={start:ga?.events_from,end:ga?.events_through};
 const gaExact=fullPeriod(gaWindow,period),eventExact=fullPeriod(eventWindow,period);
 const searchStamp={source:"Search Console · pesquisa web final",property:"atrstudio.com.br (host exato)",requested:period,actual:searchCut.coverage,collectedAt:search?.collected_at,note:search?.stale?"Coleta atrasada; somente dias reportados, sem preencher ausências.":"Somente dias reportados; ausência de dia não equivale a zero."};
 const gaStamp={source:"Google Analytics 4",property:"516065546 · atrstudio.com.br (host exato)",requested:period,actual:gaWindow,collectedAt:ga?.collected_at,note:gaExact?ga?.automatic?"Coleta automática":"Consulta manual": "Última janela disponível não coincide com o filtro; não foi rateada."};
 const eventStamp={...gaStamp,actual:eventWindow,collectedAt:ga?.events_collected_at,note:eventExact?"Eventos não são vendas.":"Janela de eventos não coincide com o filtro; não foi rateada."};
 if(asset==="os")return   <div className="atr-ops-box" aria-label="ATR OS | Funil de aquisição">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <div><span className="text-xs font-semibold uppercase tracking-wider text-primary">Aquisição · Produto ATR OS</span><h3 className="font-display text-lg font-bold">ATR OS | Funil de aquisição</h3><p className="text-xs text-muted-foreground">os.atrstudio.com.br · GA4 exclusivo 554686218 · coleta horária</p></div>
    <a href="https://analytics.google.com/analytics/web/#/p554686218/realtime/overview" target="_blank" rel="noopener noreferrer" className="atr-ops-command-link"><Activity size={15}/> GA4 em tempo real</a><button type="button" onClick={refresh} className="atr-ops-command-link"><RefreshCw size={15}/> Atualizar histórico</button>
   </div>
   <p role="status" className="mt-3 text-xs text-muted-foreground">{os?.status==="ok"?(os.stale?"Coleta atrasada":"Coleta confirmada")+(Object.values(os.events||{}).every(v=>v===null)?" · aguardando processamento dos eventos":"") : os?.status==="needs_connection"?"Conexão Google precisa ser revalidada":os?.status==="error"?"Google não confirmou a coleta":"Aguardando primeira coleta"}</p><SourceStamp source="Google Analytics 4" property="554686218 · os.atrstudio.com.br" actual={{start:os?.from,end:os?.through}} collectedAt={os?.collected_at} note="Janela de aquisição desde a ativação, inclui hoje; não comparável ao filtro de dias completos."/>
   <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
    {[
     ["Visualizações","page_view","Visitas medidas, não pessoas únicas.",Globe2],
     ["Cliques no WhatsApp","whatsapp_open","Intenção de contato, não lead confirmado.",MousePointerClick],
     ["Cliques em teste grátis","trial_cta_click","Interesse em testar por 30 dias.",Activity],
     ["Inícios de cadastro","begin_signup","Abertura da tela de cadastro.",Users],
     ["Cadastros confirmados","sign_up","Novas contas confirmadas.",ShieldCheck],
     ["Leads gerados","generate_lead","Evento de cadastro novo; não somar novamente ao cadastro.",Users]
    ].map(([title,key,detail,icon])=><Tile key={key} title={title} value={fmt(os?.events?.[key])} detail={detail} icon={icon} to="/app/seo"/>)}
   </div>
   {os&&<OsRealtime/>}
   <p className="mt-3 text-xs text-muted-foreground">Dados desde 25/12/2026 (até 30 dias, incluindo hoje, sujeitos ao atraso de processamento do Google). Incluem eventos de homologação quando presentes; não representam receita nem clientes fechados. Não são somados ao site ATR Studio nem ao Bella. — = dado ainda não confirmado.</p>
  </div>;
 return <section className="atr-ops-box" aria-label="Central de aquisição ATR Studio">
  <header className="flex flex-wrap items-center justify-between gap-3">
   <div><span className="text-xs font-semibold uppercase tracking-wider text-primary">Aquisição · Site institucional</span><h2 className="font-display text-xl font-bold">ATR Studio | SEO, conversões e leads</h2><p className="text-xs text-muted-foreground">Escopo: somente o host exato atrstudio.com.br · atualização do painel a cada 5 minutos. Difere dos gráficos Google acima, que mostram a propriedade vinculada inteira — não somar os dois blocos.</p></div>
   <button type="button" onClick={refresh} className="atr-ops-command-link"><RefreshCw size={15}/> Atualizar painel</button>
  </header>
  {state.status!=="ready"&&<p role="status" className="mt-3 text-xs text-muted-foreground">{state.status==="loading"?"Consultando fontes reais…":"Não foi possível confirmar as fontes. Tente atualizar."}</p>}
  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
   <Tile title="Cliques orgânicos no filtro" value={fmt(searchCut.clicks)} detail={fmt(searchCut.impressions)+" impressões · "+searchCut.daily.length+" dias reportados"} stamp={searchStamp} icon={Globe2} to="/app/seo"/>
   <Tile title="Sessões do site no filtro" value={gaExact?fmt(ga?.sessions):"—"} detail={gaExact?fmt(ga?.views)+" visualizações":("Última janela: "+fmt(ga?.sessions)+" sessões · "+fmt(ga?.views)+" visualizações")} stamp={gaStamp} icon={Activity} to="/app/conta-google"/>
   <Tile title="Eventos de contato no filtro" value={eventExact?fmt(ga?.events?.whatsapp_open):"—"} detail={(eventExact?"Cliques WhatsApp · ":"Última janela: "+fmt(ga?.events?.whatsapp_open)+" cliques WhatsApp · ")+fmt(ga?.events?.generate_lead)+" generate_lead. Não somar a clientes fechados."} stamp={eventStamp} icon={MousePointerClick} to="/app/conta-google"/>
  </div>
  <div className="atr-evidence-grid"><article className="atr-evidence-panel">
    <header className="atr-evidence-panel-heading"><div><span className="atr-evidence-eyebrow">Desempenho</span><h3>Pesquisa orgânica · evolução diária</h3><p>Somente dias reportados pelo Search Console.</p></div><div className="atr-evidence-segment" role="group" aria-label="Gráfico de aquisição">{[["line","Linha"],["bar","Barras"]].map(([v,label])=><button key={v} type="button" aria-pressed={chartView===v} onClick={()=>setChartView(v)}>{label}</button>)}</div></header>
    <Suspense fallback={<p role="status">Carregando gráfico…</p>}><Charts daily={searchCut.daily} view={chartView} series={[{key:"clicks",name:"Cliques",color:"#0b9560"},{key:"impressions",name:"Impressões",color:"#357cba"}]}/></Suspense>
    <SourceStamp {...searchStamp}/>
  </article><aside className="atr-evidence-panel" aria-label="Ranking e tendência orgânica"><header className="atr-evidence-panel-heading"><div><span className="atr-evidence-eyebrow">Ranking</span><h3>Melhores dias reportados</h3></div><label className="text-xs font-semibold">Indicador <select value={rankMetric} onChange={e=>setRankMetric(e.target.value)} className="ml-1 rounded border border-border bg-background p-2"><option value="impressions">Impressões</option><option value="clicks">Cliques</option></select></label></header>
   {ranking.length?<div className="atr-evidence-ranking"><ol>{ranking.map((x,i)=><li key={x.date}><span className="text-xs font-bold text-primary">{i+1}</span><span>{x.date.split("-").reverse().join("/")}</span><strong>{fmt(x.value)}</strong></li>)}</ol></div>:<div className="atr-evidence-empty" role="status"><Activity size={23}/><strong>Sem dias confirmados</strong><span>O ranking será exibido após a coleta.</span></div>}
   <div className="atr-evidence-insight"><Activity size={17} aria-hidden="true"/><div><strong>Tendência verificável · impressões</strong>{trend?<>Últimos 7 dias reportados consecutivos: {fmt(trend.current)}; 7 anteriores: {fmt(trend.previous)}. Variação {trend.percent===null?fmt(trend.delta)+" (base anterior zero)":(trend.percent>0?"+":"")+trend.percent.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"}. De {trend.previousFrom.split("-").reverse().join("/")} a {trend.to.split("-").reverse().join("/")}.</>:"Comparação indisponível: é necessário ter 14 dias consecutivos confirmados dentro do filtro."}</div></div>
   <p className="atr-evidence-footnote">Fonte: Search Console · host institucional exato. Não estima dias ausentes.</p>
  </aside></div>
  <div className="mt-5 border-t border-border pt-4">
    <h3 className="font-semibold">Operação e última verificação</h3>
    <p className="text-xs text-muted-foreground">Contagens móveis e verificações pontuais são independentes do filtro de dias completos.</p>
    <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
     <Tile title="Leads Site no CRM" value={fmt(crm?.site_records)} detail={"Últimos 30 dias móveis · origem Site. "+bridgeLabel+". Histórico do conector: "+fmt(crm?.received_events)+" entradas; "+fmt(crm?.review)+" para revisão."} stamp={{source:"CRM · importação Site ATR",collectedAt:crm?.last_success,windowLabel:"Últimos 30 dias móveis",note:"Histórico do conector é acumulado."}} icon={Users} to="/app/crm"/>
     <Tile title="Auditoria técnica" value={alertCount} detail={(audit?.scheduled?"Monitor ativo":"Monitor não confirmado")+" · "+fmt(audit?.checked_pages)+" URLs observadas · "+(audit?.status==="complete"?"última execução concluída":audit?.status||"sem execução confirmada")} stamp={{source:"Monitor técnico do host atrstudio.com.br",collectedAt:audit?.last_run,windowLabel:"Última observação",note:"Sem período acumulado."}} icon={ShieldCheck} to="/app/seo"/>
     <Tile title="Indexação da página inicial" value={verdict} detail={"Último rastreio: "+date(idx?.last_crawl)+". Não representa o total de páginas indexadas."} stamp={{source:"Search Console · inspeção da URL inicial",collectedAt:idx?.checked_at,windowLabel:"Consulta pontual."}} icon={Globe2} to="/app/seo"/>
    </div>
  </div>
  <p className="mt-3 text-xs text-muted-foreground">— = dado indisponível para o filtro ou ainda não confirmado. Dados desta central não são somados aos da Conta Google ou aos demais ativos.</p>
 </section>;
}

const realtimeLabels=[["Visualizações","page_view"],["WhatsApp","whatsapp_open"],["Teste grátis","trial_cta_click"],["Início cadastro","begin_signup"],["Cadastro","sign_up"],["Leads","generate_lead"]];
function OsRealtime(){
 const [live,setLive]=useState({status:"loading",data:null});
 const active=useRef(null);
 const refresh=useCallback(async()=>{
  if(document.hidden||navigator.onLine===false||active.current)return;
  const controller=new AbortController();active.current=controller;
  try{
   const {data}=await http.get("/growth/acquisition-os-realtime",{signal:controller.signal,timeout:22000});
   if(!controller.signal.aborted)setLive(data?.site==="https://os.atrstudio.com.br/"&&data?.property==="554686218"&&data?.window_minutes===30?{status:data.status,data}:{status:"error",data:null});
  }catch(error){if(!controller.signal.aborted)setLive({status:error?.response?.status===429?"waiting":"error",data:null});}
  finally{if(active.current===controller)active.current=null;}
 },[]);
 useEffect(()=>{
  void refresh();const timer=setInterval(refresh,300000);
  window.addEventListener("focus",refresh);window.addEventListener("online",refresh);document.addEventListener("visibilitychange",refresh);
  return()=>{clearInterval(timer);active.current?.abort();active.current=null;window.removeEventListener("focus",refresh);window.removeEventListener("online",refresh);document.removeEventListener("visibilitychange",refresh);};
 },[refresh]);
 return <article className="mt-4 rounded-xl border border-border bg-background/60 p-4">
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div><p className="font-semibold">Últimos 30 minutos · GA4</p><p className="text-xs text-muted-foreground">Leitura do fluxo exclusivo ATR OS · atualização a cada 5 minutos com painel aberto.</p></div>
   <button type="button" className="atr-ops-command-link" onClick={refresh}><RefreshCw size={15}/> Atualizar agora</button>
  </div>
  <p role="status" className="mt-2 text-xs text-muted-foreground">{live.status==="ok"?"Consulta confirmada":live.status==="loading"?"Consultando Google…":live.status==="needs_connection"?"Conexão Google precisa ser revalidada":live.status==="waiting"?"Aguarde o limite de atualização":live.status==="pending"?"Sem eventos confirmados neste intervalo":"Consulta indisponível"}</p><SourceStamp source="Google Analytics 4 · Realtime" property="554686218 · fluxo exclusivo ATR OS" collectedAt={live.data?.collected_at} windowLabel="Últimos 30 minutos"/>
  <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
   {realtimeLabels.map(([title,key])=><div key={key} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{title}</dt><dd className="mt-1 text-xl font-bold">{fmt(live.data?.events?.[key])}</dd></div>)}
  </dl>
  <p className="mt-3 text-xs text-muted-foreground">Esta janela não é somada ao histórico acima; inclui testes de homologação quando presentes.</p>
 </article>;
}
