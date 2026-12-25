import { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { Activity, ArrowRight, Globe2, RefreshCw, ShieldCheck, Users, MousePointerClick } from "lucide-react";
import { http } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
const ATR_TENANT="d400a7f3-caa7-49f8-821d-0ead9302612b";
const fmt=v=>typeof v==="number"&&Number.isFinite(v)?v.toLocaleString("pt-BR"):"—";
const date=v=>v&&Number.isFinite(Date.parse(v))?new Date(v).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):"Não confirmada";
const day=v=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split("-").reverse().join("/"):"—";
const range=(start,end)=>start&&end?day(start)+" a "+day(end):"Período ainda não confirmado";
function Tile({title,value,detail,icon:Icon,to}) {
 return <article className="rounded-xl border border-border bg-background/60 p-4 min-w-0">
  <div className="flex items-start justify-between gap-2"><p className="text-xs text-muted-foreground">{title}</p><Icon size={17} className="shrink-0 text-primary" aria-hidden="true"/></div>
  <p className="mt-2 text-2xl font-bold break-words">{value}</p><p className="mt-2 text-xs leading-relaxed text-muted-foreground break-words">{detail}</p>
  <Link className="mt-3 inline-flex items-center gap-1 text-xs font-semibold text-primary" to={to}>Abrir detalhes <ArrowRight size={13}/></Link>
 </article>;
}
export default function AcquisitionCentral(){
 const {user,accessToken}=useAuth();
 const tenant=user?.tenant_id||user?.tenant?.id;
 if(tenant!==ATR_TENANT||!accessToken)return null;
 return <CentralScope key={tenant+":"+user.id}/>;
}
function CentralScope(){
 const [state,setState]=useState({status:"loading",data:null});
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
 if(state.status==="forbidden")return null;
 const d=state.data,search=d?.search,ga=d?.analytics,idx=d?.indexation,audit=d?.audit,crm=d?.crm;
 const os=d?.atr_os?.site==="https://os.atrstudio.com.br/"&&d.atr_os.property==="554686218"?d.atr_os:null;
 const bridgeLabel=({active:"Importação automática ativa",error:"Falha de importação",waiting:"Aguardando primeira execução",stale:"Última importação atrasada",not_verified:"Importação ainda não homologada"})[crm?.bridge_status]||"Não confirmada";
 const alertCount=audit?.checked_pages>0?fmt(audit.alerts):"—";
 const verdict=idx?.verdict==="PASS"?"Indexação confirmada":idx?.verdict==="FAIL"?"Não aprovada pelo Google":idx?.verdict==="NEUTRAL"?"A verificar":"Não confirmada";
 return <section className="atr-ops-box" aria-label="Central de aquisição ATR Studio">
  <header className="flex flex-wrap items-center justify-between gap-3">
   <div><span className="text-xs font-semibold uppercase tracking-wider text-primary">Aquisição · Site institucional</span><h2 className="font-display text-xl font-bold">ATR Studio | SEO, conversões e leads</h2><p className="text-xs text-muted-foreground">atrstudio.com.br · atualização do painel a cada 5 minutos</p></div>
   <button type="button" onClick={refresh} className="atr-ops-command-link"><RefreshCw size={15}/> Atualizar painel</button>
  </header>
  {state.status!=="ready"&&<p role="status" className="mt-3 text-xs text-muted-foreground">{state.status==="loading"?"Consultando fontes reais…":"Não foi possível confirmar as fontes. Tente atualizar."}</p>}
  <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   <Tile title="Cliques orgânicos" value={fmt(search?.clicks)} detail={fmt(search?.impressions)+" impressões · "+range(search?.from,search?.through)+(search?.stale?" · coleta atrasada":"")} icon={Globe2} to="/app/seo"/>
   <Tile title="Sessões do site (GA4)" value={fmt(ga?.sessions)} detail={fmt(ga?.views)+" visualizações · "+range(ga?.from,ga?.through)+(ga?.automatic?" · coleta diária":" · automação ainda não confirmada")} icon={Activity} to="/app/conta-google"/>
   <Tile title="Eventos de contato (GA4)" value={fmt(ga?.events?.whatsapp_open)} detail={"Cliques WhatsApp · "+fmt(ga?.events?.generate_lead)+" generate_lead · "+range(ga?.events_from,ga?.events_through)+". Eventos não são clientes fechados."} icon={MousePointerClick} to="/app/conta-google"/>
   <Tile title="Leads Site no CRM" value={fmt(crm?.site_records)} detail={"Últimos 30 dias · origem Site. "+bridgeLabel+". "+fmt(crm?.received_events)+" entradas do conector; "+fmt(crm?.review)+" para revisão."} icon={Users} to="/app/crm"/>
  </div>
  <div className="mt-3 grid gap-3 sm:grid-cols-2">
   <Tile title="Auditoria técnica" value={alertCount} detail={(audit?.scheduled?"Monitor ativo":"Monitor não confirmado")+" · "+fmt(audit?.checked_pages)+" URLs observadas · "+(audit?.status==="complete"?"última execução concluída":audit?.status||"sem execução confirmada")+" · "+date(audit?.last_run)} icon={ShieldCheck} to="/app/seo"/>
   <Tile title="Indexação da página inicial" value={verdict} detail={"Consultada: "+date(idx?.checked_at)+" · último rastreio: "+date(idx?.last_crawl)+". Não representa o total de páginas indexadas."} icon={Globe2} to="/app/seo"/>
  </div>
  <p className="mt-3 text-xs text-muted-foreground">Última importação CRM: {date(crm?.last_success)}. Última coleta Search Console: {date(search?.collected_at)} · GA4: {date(ga?.collected_at)}. Dados atrasados ou indisponíveis permanecem identificados, sem virar zero.</p>
  <div className="mt-6 border-t border-border pt-5" aria-label="ATR OS | Funil de aquisição">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <div><span className="text-xs font-semibold uppercase tracking-wider text-primary">Aquisição · Produto ATR OS</span><h3 className="font-display text-lg font-bold">ATR OS | Funil de aquisição</h3><p className="text-xs text-muted-foreground">os.atrstudio.com.br · GA4 exclusivo 554686218 · coleta horária</p></div>
    <a href="https://analytics.google.com/analytics/web/#/p554686218/realtime/overview" target="_blank" rel="noopener noreferrer" className="atr-ops-command-link"><Activity size={15}/> GA4 em tempo real</a>
   </div>
   <p role="status" className="mt-3 text-xs text-muted-foreground">{os?.status==="ok"?(os.stale?"Coleta atrasada":"Coleta confirmada")+(Object.values(os.events||{}).every(v=>v===null)?" · aguardando processamento dos eventos":"") : os?.status==="needs_connection"?"Conexão Google precisa ser revalidada":os?.status==="error"?"Google não confirmou a coleta":"Aguardando primeira coleta"} · Última consulta: {date(os?.collected_at)} · {range(os?.from,os?.through)}</p>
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
  </div>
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
  <p role="status" className="mt-2 text-xs text-muted-foreground">{live.status==="ok"?"Consulta confirmada":live.status==="loading"?"Consultando Google…":live.status==="needs_connection"?"Conexão Google precisa ser revalidada":live.status==="waiting"?"Aguarde o limite de atualização":live.status==="pending"?"Sem eventos confirmados neste intervalo":"Consulta indisponível"} · {date(live.data?.collected_at)}</p>
  <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
   {realtimeLabels.map(([title,key])=><div key={key} className="rounded-lg border border-border p-3"><dt className="text-xs text-muted-foreground">{title}</dt><dd className="mt-1 text-xl font-bold">{fmt(live.data?.events?.[key])}</dd></div>)}
  </dl>
  <p className="mt-3 text-xs text-muted-foreground">Esta janela não é somada ao histórico acima; inclui testes de homologação quando presentes.</p>
 </article>;
}
