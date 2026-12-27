import AdsConnectionSection from "@/features/google-actions/AdsConnectionSection";
import BusinessProfileSection from "@/features/google-actions/BusinessProfileSection";
import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useRef, useState } from "react";
import { Chrome, CheckCircle2, AlertTriangle, RefreshCw, Link2Off, ShieldCheck, BarChart3, Search, LineChart } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import { ActionFeedback } from "@/features/google-actions/ActionDialog";
import { discoveryOutcome, queueOutcome } from "@/features/google-actions/action-status";
import { SOURCE_LABELS, collectionHealth, confirmedMetric } from "@/features/google-actions/sync-health.mjs";
import { collectedLabel, periodLabel, dayLabel } from "@/features/operations-dashboard/model";

export default function ContaGoogle(props={}){
 const {user}=useAuth();
 return <GoogleAccountScope key={(user?.tenant_id||user?.tenant?.id||"")+":"+user?.id} {...props}/>;
}
function GoogleAccountScope({embedded=false,onUpdated}={}){
 const {user}=useAuth();
 const isAtrStudioTenant=user?.tenant_id==="d400a7f3-caa7-49f8-821d-0ead9302612b";
 const [adminMirror,setAdminMirror]=useState(null);
 const [adminMirrorError,setAdminMirrorError]=useState("");
 const loadAdminMirror=async()=>{
   try{const {data:result}=await http.get("/atr-admin-sync");setAdminMirror(result||null);setAdminMirrorError("")}
   catch(e){setAdminMirrorError(apiError(e.response?.data?.error,"Espelho indisponível"))}
 };
 useEffect(()=>{if(isAtrStudioTenant&&!embedded)loadAdminMirror()},[isAtrStudioTenant,embedded]);

 const [data,setData]=useState(null),[loading,setLoading]=useState(true),[working,setWorking]=useState(false);
 const [diagnostics,setDiagnostics]=useState(null),[checking,setChecking]=useState(false),[diagnosticError,setDiagnosticError]=useState(false);
 const diagnosticRequest=useRef(null);
 const checkDiagnostics=async()=>{
   if(diagnosticRequest.current)return;
   const controller=new AbortController();diagnosticRequest.current=controller;setChecking(true);
   try{const {data}=await http.get("/google-insights?mode=diagnostics",{signal:controller.signal,timeout:12000});if(!controller.signal.aborted){setDiagnostics(data);setDiagnosticError(false);}}
   catch(e){if(!controller.signal.aborted){setDiagnosticError(true);setDiagnostics(null);}}
   finally{if(diagnosticRequest.current===controller){diagnosticRequest.current=null;if(!controller.signal.aborted)setChecking(false);}}
 };
 useEffect(()=>{
   const update=()=>{if(!document.hidden&&navigator.onLine!==false)void checkDiagnostics();};
   void update();const timer=setInterval(update,300000);window.addEventListener("focus",update);window.addEventListener("online",update);
   return()=>{clearInterval(timer);window.removeEventListener("focus",update);window.removeEventListener("online",update);diagnosticRequest.current?.abort();diagnosticRequest.current=null;};
 },[user?.tenant_id,user?.id]);

 const [ids,setIds]=useState({gsc_property:"",ga4_property:"",ads_customer_id:""}),[insights,setInsights]=useState(null),[targetsLoaded,setTargetsLoaded]=useState(false);
 const [dailyEnabled,setDailyEnabled]=useState(false);
 const [runs,setRuns]=useState([]);
 const [discovered,setDiscovered]=useState(null);
 const [action,setAction]=useState(null);
 const actionLock=useRef(false);
 const runAction=async(id,message,request)=>{
   if(actionLock.current)return;
   actionLock.current=true;
   setAction({id,phase:"pending",message});
   try{
     const result=await request();
     setAction({id,...result});
   }catch(e){
     let message=apiError(e.response?.data?.message||e.response?.data?.error||e.message,"Não foi possível concluir.");
     if(e.code==="ECONNABORTED") message="O servidor demorou para confirmar o resultado. Confira o histórico antes de tentar de novo.";
     setAction({id,phase:"error",message});
   }finally{actionLock.current=false;}
 };
 const discover=()=>runAction("discover","Aguardando a resposta do Search Console e do GA4…",async()=>{
   const {data:result}=await http.get("/google-insights?mode=discover",{timeout:60000});
   const state=discoveryOutcome(result);
   setDiscovered(state.phase==="error"?null:result.sources);
   return state;
 });
 const loadRuns=async()=>{try{const {data}=await http.get("/google-insights?mode=runs");setRuns(data?.runs||[])}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível consultar a fila."))}};
 const processQueue=()=>runAction("queue","O SaaS está consultando o Google e aguardando a confirmação da fila…",async()=>{
   try{
     const {data}=await http.post("/google-insights?mode=run",null,{timeout:65000});
     const state=queueOutcome(data);
     if(state.phase==="success"){onUpdated?.();await loadHistory();}
     return state;
   }finally{await loadRuns();void checkDiagnostics();}
 });
 const [history,setHistory]=useState([]),[historyLoading,setHistoryLoading]=useState(false);
 const loadHistory=async()=>{setHistoryLoading(true);try{const {data}=await http.get("/google-insights?mode=history");setHistory(data?.history||[])}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível carregar histórico."))}finally{setHistoryLoading(false)}};
 const load=async()=>{setLoading(true);try{const {data}=await http.get("/google-oauth/status");setData(data||{})}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível verificar a Conta Google."))}finally{setLoading(false)}};
 useEffect(()=>{window.scrollTo({top:0});http.get("/google-insights?mode=targets").then(({data})=>{if(data?.target){setIds({gsc_property:data.target.gsc_property||"",ga4_property:data.target.ga4_property||"",ads_customer_id:data.target.ads_customer_id||""});setDailyEnabled(data.target.enabled===true)}}).catch(()=>{}).finally(()=>setTargetsLoaded(true));void loadHistory();void loadRuns();const p=new URLSearchParams(window.location.search);if(p.get("google_connected"))toast.success("Conta Google conectada com sucesso.");if(p.get("google_error"))toast.error("Falha ao conectar Google: "+p.get("google_error"));if(p.has("business_connected"))toast.success("Perfil da Empresa autorizado. Busque a ficha para vincular.");if(p.has("google_connected")||p.has("google_error")||p.has("business_connected"))window.history.replaceState({},"",window.location.pathname+window.location.hash);load()},[]);
 const connect=async()=>{setWorking(true);try{const {data}=await http.post("/google-oauth/start",{redirect_to:"/app/conta-google"});if(!data?.authorization_url)throw new Error("URL de autorização não retornada.");window.location.assign(data.authorization_url)}catch(e){toast.error(apiError(e.response?.data?.error||e.message,"Não foi possível iniciar o OAuth Google."));setWorking(false)}};
 const disconnect=async()=>{if(!window.confirm("Desconectar a Conta Google desta empresa?"))return;setWorking(true);try{await http.delete("/google-oauth/disconnect");toast.success("Conta Google desconectada");await load()}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível desconectar."))}finally{setWorking(false)}};
 const saveTargets=()=>runAction("save","Gravando as propriedades da empresa ativa…",async()=>{
   await http.put("/google-insights?mode=targets",{...ids,enabled:dailyEnabled});
   void checkDiagnostics();
   onUpdated?.();
   return {phase:"success",message:"As propriedades foram salvas para esta empresa."};
 });
 const sync=()=>runAction("sync","Aguardando retorno das APIs Google…",async()=>{
   const params=new URLSearchParams(ids);
   const {data:result}=await http.get("/google-insights?"+params.toString(),{timeout:65000});
   setInsights(result);
   if(!result?.connected||result.requires_reconnect)return {phase:"error",message:result?.message||"Reconecte a conta Google."};
   const configured=[ids.gsc_property&&"search_console",ids.ga4_property&&"analytics",ids.ads_customer_id&&"ads"].filter(Boolean);
   const ok=configured.filter(k=>result.sources?.[k]?.status==="ok");
   if(!ok.length)return {phase:"error",message:"Nenhuma fonte configurada retornou métricas. Confira os detalhes de cada serviço."};
   if(result.history_saved===true){onUpdated?.();await loadHistory();}void checkDiagnostics();
   const complete=ok.length===configured.length&&result.history_saved===true;
   return {phase:complete?"success":"partial",message:result.history_saved===true?"Métricas recebidas e histórico atualizado. Veja o estado de cada serviço.":"Métricas recebidas, mas a gravação do histórico não foi confirmada."};
 });
 const actionPending=action?.phase==="pending";
 const connected=data?.status==="connected";
 const statusKnown=data!==null&&!loading;
 const propertySelectors=discovered&&<div className="grid gap-3 md:grid-cols-2">
     {[[ "search_console","gsc_property","Search Console"],["analytics","ga4_property","Analytics 4"]].map(([key,field,title])=><div key={key} className="space-y-2"><p className="text-xs font-semibold">{title}</p>{discovered[key]?.status==="error"?<p className="text-xs text-destructive">{discovered[key]?.message}</p>:<select className="w-full rounded-md border border-border bg-background p-2 text-xs" aria-label={title} value={ids[field]} onChange={e=>setIds(x=>({...x,[field]:e.target.value}))}><option value="">Selecione uma propriedade</option>{(discovered[key]?.properties||[]).map(p=><option key={p.id} value={p.id}>{p.label} ({p.id})</option>)}</select>}</div>)}
   </div>;
 return <div className="rise space-y-6 atr-google-view">
  {!embedded&&<section className="rounded-xl border border-border bg-card p-4 md:p-5" aria-label="Integração ATR Studio">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Operações ATR Studio</h2><p className="mt-1 text-xs text-muted-foreground">Gerenciamento técnico no ATR Admin. Esta conta mantém as autorizações Google e os relatórios do SaaS. A sincronização automática entre sistemas ainda não foi homologada.</p></div>
      <a href="https://atrstudio.com.br/admin/dashboard" target="_blank" rel="noopener noreferrer" className="inline-flex items-center rounded-lg border border-border px-4 py-2 text-sm font-semibold hover:bg-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary">Abrir ATR Admin ↗</a>
    </div>
  </section>}
  {!embedded&&isAtrStudioTenant&&<section className="rounded-xl border border-border bg-card p-4" aria-label="Inventário sincronizado do ATR Admin">
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div><h2 className="font-semibold">Inventário ATR Admin ↔ SaaS</h2>
      {adminMirror?.synced?
        <p className="mt-1 text-xs text-muted-foreground">{adminMirror.snapshot.client_count} clientes · {adminMirror.snapshot.project_count} projetos · Última sincronização: {new Date(adminMirror.snapshot.synced_at).toLocaleString("pt-BR")}</p>:
        <p className="mt-1 text-xs text-muted-foreground">{adminMirrorError||"Aguardando primeira sincronização autenticada"}</p>}
      </div>
      <button type="button" onClick={loadAdminMirror} className="rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-muted">Atualizar estado</button>
    </div>
  </section>}
  {!embedded&&<PageHeader title="Conta Google" subtitle="OAuth seguro para Google Ads, Analytics 4 e Search Console, isolado por empresa." action={<button onClick={load} disabled={loading} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold"><RefreshCw size={14} className={loading?"animate-spin":""}/>Atualizar</button>}/>}
  {!embedded&&(<ModuleOverview loading={loading} cards={[["Conta Google",data?.status?(connected?"Conectada":"Não conectada"):null],["Propriedades cadastradas",data?Number(Boolean(ids.gsc_property))+Number(Boolean(ids.ga4_property))+Number(Boolean(ids.ads_customer_id)):null],["Execuções registradas",countRows(runs)]]}/>)}
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

  <section className={`rounded-xl border p-6 ${connected?"border-primary/30 bg-primary/5":"border-border bg-card"}`}>
   <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
    <div className="flex items-start gap-4"><span className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-black"><Chrome size={25}/></span><div><div className="flex items-center gap-2"><h2 className="font-display text-lg font-bold">{!statusKnown?"Consultando conexão com o Google…":connected?"Google conectado":"Google não conectado"}</h2>{statusKnown&&(connected?<CheckCircle2 size={16} className="text-primary"/>:<AlertTriangle size={16} className="text-amber-500"/>)}</div><p className="mt-1 text-sm text-muted-foreground" role={!statusKnown?"status":undefined}>{!statusKnown?"Aguarde a resposta antes de conectar ou alterar propriedades.":connected?data.email||"Conta autorizada":data?.platform_ready?"A plataforma está pronta. Autorize a conta desta empresa.":"As credenciais OAuth da plataforma ainda precisam ser cadastradas em Integrações."}</p>{connected&&<p className="mt-2 text-xs text-muted-foreground">Refresh token: {data.refresh_token_configured?"configurado":"não recebido"} · validade do access token: {data.expires_at?new Date(data.expires_at).toLocaleString("pt-BR"):"—"}</p>}</div></div>
    <div className="flex gap-2">{connected?<button onClick={disconnect} disabled={working} className="inline-flex items-center gap-2 rounded-md border border-destructive/30 px-4 py-2 text-sm font-semibold text-destructive"><Link2Off size={14}/>Desconectar</button>:<button onClick={connect} disabled={working||!statusKnown||!data?.platform_ready} title={!statusKnown?"Aguardando a consulta do estado da conexão":!data?.platform_ready?"Credenciais OAuth da plataforma ainda não cadastradas em Integrações":undefined} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">{working?"Abrindo Google...":"Conectar minha Conta Google"}</button>}</div>
   </div>
  </section>
  <AdsConnectionSection connected={connected} linked={ids.ads_customer_id} onLinked={id=>{setIds(old=>({...old,ads_customer_id:id}));void checkDiagnostics();onUpdated?.();}}/>
  <BusinessProfileSection onUpdated={()=>{void checkDiagnostics();onUpdated?.();}}/>
  <section className="rounded-xl border border-border bg-card p-5 space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display font-semibold">Diagnóstico de integração</h2><p className="text-xs text-muted-foreground">Verifica configurações e autorizações reais sem mostrar tokens.</p></div><button type="button" onClick={checkDiagnostics} disabled={checking} className="rounded-md border border-border px-3 py-2 text-xs font-semibold">{checking?"Verificando...":"Verificar conexão"}</button></div>
   {checking&&!diagnostics&&<p role="status" className="text-xs text-muted-foreground">Consultando diagnóstico de integração…</p>}
   {diagnosticError&&<p role="alert" className="text-xs text-destructive">Não foi possível confirmar o estado da sincronização. Nenhum sucesso foi presumido.</p>}
   {diagnostics&&<div className="space-y-2 text-xs">
    <p>Conta conectada: <strong>{diagnostics.connected?"Sim":"Não"}</strong> · Autorização offline: <strong>{diagnostics.offline_authorized?"Ativa":"Pendente"}</strong> · Sincronização habilitada: <strong>{diagnostics.enabled?"Sim":"Não"}</strong></p>
    <p>Executor diário: <strong>{diagnostics.automatic_collection_active===true?"Ativo":diagnostics.enabled?"Não confirmado para esta empresa":"Desabilitado"}</strong> · Última fila: <strong>{diagnostics.last_run?.run_date?dayLabel(diagnostics.last_run.run_date)+" · "+diagnostics.last_run.status:"Não registrada"}</strong></p>
    <div className="grid gap-2 md:grid-cols-2" aria-label="Alertas de sincronização por origem">{Object.entries(SOURCE_LABELS).map(([key,title])=>{
      const x=diagnostics.sources?.[key],c=x?.last_collection,h=collectionHealth(key,x);
      return <article key={key} className="rounded-md border border-border p-3"><strong>{title}</strong>
       <p className={"mt-1 font-semibold "+(h.state==="warning"?"text-amber-600 dark:text-amber-300":h.state==="ok"?"text-primary":"text-muted-foreground")}>{h.label}</p>
       <p className="break-all mt-1 text-muted-foreground">Vínculo: {x?.property_id||x?.location_id||"Não confirmado"}</p>
       {x?.last_attempt&&<p>Última tentativa do executor: {collectedLabel(x.last_attempt.completed_at)}</p>}
       {c&&<><p>Coleta: {collectedLabel(c.synced_at)}</p><p>Janela solicitada: {periodLabel({start:c.period_start,end:c.period_end})}</p><p>Último dia reportado: {dayLabel(c.reported_through)}</p>{Number.isInteger(c.daily_count)&&<p>{c.daily_count} dias com linhas reportadas.</p>}</>}
      </article>;
    })}</div>
    {diagnostics.last_error&&<p className="text-destructive">Último erro: {diagnostics.last_error}</p>}
    <p className="text-muted-foreground">{diagnostics.message}</p>
   </div>}
  </section>
  <section className="rounded-xl border border-border bg-card p-5 space-y-4">
   <div><h2 className="font-display font-semibold">Análise Google integrada</h2><p className="mt-1 text-xs text-muted-foreground">Dados reais do período informado pelo Google. A atualização consulta as APIs Google diretamente; resultados são isolados por empresa.</p></div>
   <button type="button" onClick={discover} disabled={!statusKnown||!connected||actionPending} title={!statusKnown?"Aguardando a consulta da conexão":!connected?"Conecte a Conta Google primeiro":undefined} className="rounded-md border border-border px-3 py-2 text-xs font-semibold disabled:opacity-40">Buscar minhas propriedades Google</button>
   <div className="grid gap-3 md:grid-cols-3">
    <label className="text-xs">Propriedade Search Console<input disabled={!targetsLoaded} className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm disabled:opacity-50" placeholder={targetsLoaded?"sc-domain:exemplo.com.br":"Consultando propriedades salvas…"} value={ids.gsc_property} onChange={e=>setIds(x=>({...x,gsc_property:e.target.value}))}/></label>
    <label className="text-xs">ID da propriedade GA4<input disabled={!targetsLoaded} className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm disabled:opacity-50" placeholder={targetsLoaded?"123456789":"Consultando propriedades salvas…"} value={ids.ga4_property} onChange={e=>setIds(x=>({...x,ga4_property:e.target.value}))}/></label>
    <label className="text-xs">ID do cliente Google Ads<input className="mt-1 w-full rounded-md border border-border bg-background p-2 text-sm" placeholder="Vincule acima" value={ids.ads_customer_id} readOnly/></label>
   </div>
   <label className="flex items-center gap-2 text-xs"><input type="checkbox" disabled={!targetsLoaded} checked={dailyEnabled} onChange={e=>setDailyEnabled(e.target.checked)}/> Habilitar esta empresa para sincronização diária ({diagnostics?.automatic_collection_active===true?"executor ativo nesta empresa":"executor não confirmado para esta configuração"})</label>
   <div className="atr-google-actions"><button type="button" onClick={processQueue} disabled={!statusKnown||!connected||actionPending} title={!connected?"Conecte a Conta Google primeiro":undefined} className="mr-2 rounded-md border border-border px-4 py-2 text-sm font-semibold disabled:opacity-40">Processar fila de hoje</button>
   <button type="button" onClick={saveTargets} disabled={actionPending||!targetsLoaded} title={!targetsLoaded?"Aguardando carregar as propriedades salvas para não sobrescrever":undefined} className="mr-2 rounded-md border border-border px-4 py-2 text-sm font-semibold disabled:opacity-40">{targetsLoaded?"Salvar propriedades":"Consultando propriedades…"}</button>
   <button type="button" onClick={sync} disabled={!statusKnown||!connected||actionPending} title={!connected?"Conecte a Conta Google primeiro":undefined} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground disabled:opacity-40">Sincronizar agora</button></div>
   {insights&&<div className="space-y-3">
    <p className="text-xs text-muted-foreground">Última consulta: {insights.synced_at?new Date(insights.synced_at).toLocaleString("pt-BR"):"—"} {insights.message||""}</p>
    <div className="grid gap-3 md:grid-cols-3">{[["Search Console",insights.sources?.search_console,[["Cliques","clicks"],["Impressões","impressions"]]],["Analytics 4",insights.sources?.analytics,[["Sessões","sessions"],["Visualizações","views"],["Conversões","conversions"]]],["Google Ads",insights.sources?.ads,[["Cliques","clicks"],["Impressões","impressions"],["Investimento (moeda da conta)","cost"],["Conversões","conversions"]]]].map(([label,source,metrics])=><div key={label} className="rounded-lg border border-border p-4"><p className="font-semibold">{label}</p><p className="my-2 text-xs text-muted-foreground">{source?.status==="ok"?(Array.isArray(source.daily)&&source.daily.length===0?"Google respondeu sem linhas; métricas não confirmadas":"Resposta recebida"):source?.message||"Não configurado"}</p>{source?.status==="ok"&&metrics.map(([name,key])=><div key={key} className="flex justify-between gap-2 py-1 text-xs"><span>{name}</span><strong>{confirmedMetric(source,key)?.toLocaleString("pt-BR",{maximumFractionDigits:2})??"—"}</strong></div>)}</div>)}</div>
   </div>}
  </section>
  <section className="rounded-xl border border-border bg-card p-5 space-y-3"><div className="flex items-center justify-between gap-3"><h2 className="font-display font-semibold">Execuções da fila</h2><button type="button" className="text-xs underline" onClick={loadRuns}>Atualizar execuções</button></div><div className="space-y-2">{runs.length?runs.map((x,i)=><div key={i} className="flex flex-wrap justify-between gap-2 border-b border-border/60 py-2 text-xs"><span>{x.run_date} · {x.status}</span><span className="text-muted-foreground">{x.message||"Aguardando processamento"}</span></div>):<p className="text-xs text-muted-foreground">Consulte as execuções para verificar pendências e falhas.</p>}</div></section>
  <section className="rounded-xl border border-border bg-card p-5 space-y-3">
   <div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="font-display font-semibold">Histórico de sincronizações</h2><p className="text-xs text-muted-foreground">Últimos registros salvos por empresa; nenhuma métrica é simulada.</p></div><button type="button" onClick={loadHistory} disabled={historyLoading} className="rounded-md border border-border px-3 py-2 text-xs font-semibold">{historyLoading?"Carregando...":"Consultar histórico"}</button></div>
   {historyLoading&&history.length===0?<p role="status" className="text-xs text-muted-foreground">Consultando histórico de sincronizações…</p>:history.length===0?<p className="text-xs text-muted-foreground">Nenhuma sincronização armazenada nesta consulta. Clique em Consultar histórico ou Sincronizar agora.</p>:<div className="overflow-x-auto"><table className="w-full min-w-[560px] text-left text-xs"><thead><tr className="border-b border-border"><th className="p-2">Origem</th><th className="p-2">Propriedade</th><th className="p-2">Período</th><th className="p-2">Atualização</th></tr></thead><tbody>{history.map((x,i)=><tr key={i} className="border-b border-border/60"><td className="p-2">{x.source==="search_console"?"Search Console":x.source==="analytics"?"Analytics 4":x.source==="business_profile"?"Perfil da Empresa":"Google Ads"}</td><td className="p-2">{x.property_id}</td><td className="p-2">{x.period_start} a {x.period_end}</td><td className="p-2">{new Date(x.synced_at).toLocaleString("pt-BR")}</td></tr>)}</tbody></table></div>}
  </section>
  {!embedded&&<div className="grid gap-4 md:grid-cols-3">
   <div className="rounded-xl border border-border bg-card p-5"><BarChart3 size={18} className="text-primary"/><h3 className="mt-3 font-semibold">Google Ads</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Contas, campanhas, investimento, cliques, conversões, CPC, CPL e ROAS.</p></div>
   <div className="rounded-xl border border-border bg-card p-5"><LineChart size={18} className="text-primary"/><h3 className="mt-3 font-semibold">Google Analytics 4</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Propriedades e métricas de aquisição e conversão vinculadas aos clientes.</p></div>
   <div className="rounded-xl border border-border bg-card p-5"><Search size={18} className="text-primary"/><h3 className="mt-3 font-semibold">Search Console</h3><p className="mt-1 text-xs leading-5 text-muted-foreground">Propriedades, indexação e dados usados pelo módulo SEO.</p></div>
  </div>}
  <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 text-xs leading-relaxed text-muted-foreground"><div className="flex items-center gap-2 font-semibold text-primary"><ShieldCheck size={14}/>OAuth por tenant</div><p className="mt-2">Tokens são salvos no Vault do backend. O navegador recebe apenas o estado da conexão e metadados seguros.</p></div>
  {action&&<ActionFeedback action={action} onDismiss={()=>setAction(null)}>{action.id==="discover"&&["success","partial"].includes(action.phase)?propertySelectors:null}</ActionFeedback>}
 </div>;
}