import ModuleDigest from "./ModuleDigest";
import ReferenceHome from "@/features/premium-workspace/ReferenceHome";
import ExecutiveDashboard from "@/features/premium-workspace/ExecutiveDashboard";
import ExecutiveGoogleCharts from "./ExecutiveGoogleCharts";
import AcquisitionCentral from "./AcquisitionCentral";
import LiveVisitors from "./LiveVisitors";
import AssetDetails from "./AssetDetails";
import SourceStamp from "./SourceStamp";
import { collectionHealth, freshness } from "../google-actions/sync-health.mjs";
import { AnalyticsIndicators, AnalyticsSearch, AnalyticsSync } from "./AnalyticsOverview";
import "./analytics.css";
import "./dashboard-colorido.css";
import { Suspense, lazy, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, CalendarDays, CheckCircle2, ClipboardList, FolderKanban, FileSignature, Wallet, LayoutDashboard, LayoutGrid, LoaderCircle, Plus, RefreshCw, Users, Wrench } from "lucide-react";
import { http, requestError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { matchesLedger, moveDay, spToday } from "@/features/finance-overview/model.mjs";
import { originLink } from "@/features/follow-up/model.mjs";
import { proposalState } from "@/features/proposal-overview/model.mjs";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { amount, findSnapshot, meanDailyActiveUsers, periodDays, providers, snapshotMetrics, inPeriod, snapshotCoverage, fullPeriod, collectedLabel, periodLabel, acquisitionAssets, acquisitionScope, ownAcquisitionContext } from "./model";
import { useOperations } from "./useOperations";
import { DashboardLauncher } from "@/features/dashboard-workspace/DashboardWorkspace";
import { quickTaskInput } from "./task-form";

const Charts = lazy(()=>import("./Charts"));
const GoogleConnections = lazy(()=>import("@/pages/ContaGoogle"));
const list = value=>Array.isArray(value)?value:[];
const propertyKeys={ads:"ads_customer_id",search_console:"gsc_property",analytics:"ga4_property",business_profile:"business_profile_id"};
const providerIcons={ads:"/atr-providers/ads.png",business_profile:"/atr-providers/business.png",search_console:"/atr-providers/search.png",analytics:"/atr-providers/analytics.png"};
function ProviderMark({provider}){return <img src={providerIcons[provider.id]} width="36" height="36" alt="" className="atr-ops-provider-logo"/>;}
function Box({children,className="",...rest}){return <section className={`atr-ops-box ${className}`} {...rest}>{children}</section>;}
function ButtonLink({to,children}){return <Link className="atr-ops-link" to={to}>{children}<ArrowRight size={15}/></Link>;}
function statusText(data, snap, id, history) {
  if(data?.state==="forbidden") return ["Sem permissão","muted"];
  if(data?.state==="error"||history?.state==="error") return ["Consulta indisponível","warn"];
  if(!data) return ["Consultando","muted"];
  if(id==="business_profile"){
    const source=data.data?.sources?.business_profile;
    if(!source?.authorized)return ["Autorização pendente","warn"];
    if(!source.configured)return ["Selecione uma ficha","warn"];
    if(!history)return ["Consultando o Google","muted"];
    return snap?.metrics?.daily?.length?(freshness(snap.synced_at)==="fresh"?["Sincronizado","ok"]:["Coleta atrasada ou não confirmada","warn"]):["Sem dados no período","muted"];
  }
  if(!data.data?.connected) return ["Não conectado","warn"];
  if(id!=="business_profile"&&!data.data?.sources?.[id]?.ready) return ["Configuração pendente","warn"];
  const current=collectionHealth(id,data.data?.sources?.[id]);
  if(current.state==="warning")return [current.label,"warn"];
  if(!snap) return ["Sem dados no período","muted"];
  if(current.state==="info")return ["Dados parciais","warn"];
  if(Array.isArray(snap.metrics?.daily)&&snap.metrics.daily.length===0)return ["API sem linhas confirmadas","warn"];
  if(id==="ads"&&!snap.metrics?.currency)return ["Moeda não confirmada","warn"];
  if(freshness(snap.synced_at)!=="fresh")return ["Coleta atrasada ou não confirmada","warn"];
  return ["Sincronizado","ok"];
}
function sourceProblem(source){return source?.state==="forbidden"?"Sem permissão para consultar":source?.state==="error"?"Não foi possível consultar":!source?"Carregando…":null;}

function TaskDialog({onClose,onSave}) {
  const [phase,setPhase]=useState("idle"),[message,setMessage]=useState("");
  const lock=useRef(false),finished=useRef(false);
  const busy=phase==="saving";
  const submit=async e=>{
    e.preventDefault();
    if(lock.current||finished.current)return;
    const input=quickTaskInput(new FormData(e.currentTarget));
    if(input.error){setPhase("error");setMessage(input.error);return;}
    lock.current=true;setPhase("saving");setMessage("");
    try{
      const {data}=await http.post("/tasks",input.payload);
      finished.current=true;
      if(data?.id){setPhase("saved");setMessage("A tarefa foi criada e já pode ser consultada na fila.");}
      else{setPhase("unknown");setMessage("A API não confirmou o registro. Confira a fila antes de tentar de novo.");}
    }catch(err){
      if(!err?.response||err.response.status>=500){finished.current=true;setPhase("unknown");setMessage("Não consegui confirmar o salvamento. Confira a fila antes de reenviar.");}
      else{setPhase("error");setMessage(requestError(err,"Não foi possível salvar a tarefa."));}
    }finally{lock.current=false;}
    if(finished.current)onSave();
  };
  return <ActionDialog title="Nova tarefa" description="Crie um registro na fila de manutenções da empresa ativa." onDismiss={onClose} busy={busy}>
    {phase==="saved"||phase==="unknown"?<>
      <p role={phase==="saved"?"status":"alert"} className="atr-quick-task-result">{message}</p>
      <footer className="atr-quick-task-actions"><Link className="atr-action-done" to="/app/tarefas" onClick={onClose}>Abrir fila de tarefas</Link><button className="atr-action-done" type="button" onClick={onClose}>Fechar</button></footer>
    </>:<form className="atr-quick-task" onSubmit={submit}>
      <fieldset disabled={busy} className="atr-quick-task-fields">
        <label>Título<input name="title" required maxLength="150"/></label>
        <label>Prioridade<select name="priority" defaultValue="media"><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></label>
        <label>Prazo<input name="due" type="date"/></label>
      </fieldset>
      {phase==="error"&&<p role="alert" className="atr-quick-task-result">{message}</p>}
      {busy&&<p role="status" className="atr-quick-task-progress"><LoaderCircle size={16} aria-hidden="true"/> Salvando no ATR SaaS…</p>}
      <footer className="atr-quick-task-actions"><button type="button" className="atr-action-done" onClick={onClose} disabled={busy}>Cancelar</button><button type="submit" className="atr-action-done atr-quick-task-submit" disabled={busy}>{busy?"Salvando…":"Criar tarefa"}</button></footer>
    </form>}
  </ActionDialog>;
}
export default function OperationsDashboard(){
  const {user,accessToken}=useAuth();
  const {sources,secondary,liveMode,lastOperationalAt,allowed,taskCreate,marketing,reload,refreshOperational}=useOperations(user,accessToken);
  const [asset,setAsset]=useState("studio");
  const [days,setDays]=useState(30),[queueFilter,setQueueFilter]=useState("open"),[activityFilter,setActivityFilter]=useState("all"),[newTask,setNewTask]=useState(false),[googleOpen,setGoogleOpen]=useState(false);
  const [metricKey,setMetricKey]=useState("conversions");
  const [chartView,setChartView]=useState("line");
  const [attentionKey,setAttentionKey]=useState(null);
  const [appsOpen,setAppsOpen]=useState(false);
  const period=periodDays(days);
  const tenant=user?.tenant_id||user?.tenant?.id;
  const isAtr=ownAcquisitionContext(user);
  const scope=acquisitionScope(isAtr?tenant:null,asset,allowed("clients.read"));
  const googleScope=scope==="google";
  const clients=list(sources.clients?.data),tasks=list(sources.tasks?.data),projects=list(sources.projects?.data);
  const history=list(sources.history?.data?.history),target=sources.targets?.data?.target;
  const feeds=providers.map(provider=>{
    const business=provider.id==="business_profile";
    const source=business?sources.business:sources.history;
    const entries=business?(source?.data?.snapshot?[source.data.snapshot]:[]):history;
    const property=business?sources.diagnostics?.data?.sources?.business_profile?.location_id:target?.[propertyKeys[provider.id]];
    const snap=findSnapshot(entries,provider.id,period,property);
    const status=statusText(sources.diagnostics,snap,provider.id,source);
    const coverage=snapshotCoverage(snap,period);
    const partial=coverage&&!fullPeriod(coverage,period);
    const dataThrough=partial?coverage.end:null;
    return {...provider,snap,property,coverage,requested:period,metric:snapshotMetrics(snap,period),dataThrough,status:partial&&status[1]==="ok"?["Dados parciais","warn"]:status};
  });
  const ads=feeds.find(x=>x.id==="ads"), ga4=feeds.find(x=>x.id==="analytics");
  const search = feeds.find(feed => feed.id === "search_console");
  const business = feeds.find(feed => feed.id === "business_profile");
  const ga4Visitors=meanDailyActiveUsers(ga4?.metric?.daily);
  const synchronized=feeds.filter(x=>x.status[1]==="ok").length;
  const open = tasks.filter(task => task.status !== "done");
  const priorityTasks = open.filter(task => ["alta", "urgente"].includes(task.priority));
  const queue = [...(queueFilter === "open" ? open : queueFilter === "done" ? tasks.filter(task => task.status === "done") : priorityTasks)]
    .sort((a,b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const projectLabel=id=>projects.find(p=>p.id===id)?.name;
  const series=[{key:"cost",name:"Investimento Ads",color:"#67ee78",feed:ads,currency:ads?.metric?.currency},{key:"conversions",name:"Conversões Ads",color:"#b7fa25",feed:ads},{key:"views",name:"Visualizações GA4",color:"#29e9c3",feed:ga4}];
  const times=new Map();
  for(const s of series)for(const row of s.feed?.metric?.daily||[])if(typeof row[s.key]==="number"){const day=String(row.date).replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3");if(inPeriod(day,period))times.set(day,{...times.get(day),date:day,[s.key]:row[s.key]});}
  const changes=tasks.filter(t=>inPeriod(t.updated_at??t.created_at,period)).map(t=>({id:t.id,to:"/app/tarefas",title:t.title,detail:t.status==="done"?"Tarefa concluída":"Registro de tarefa",when:t.updated_at??t.created_at,kind:"tasks"}));
  const synced=feeds.filter(x=>x.snap?.synced_at).map(x=>({id:x.id,to:x.link,title:x.name,detail:"Métricas sincronizadas",when:x.snap.synced_at,kind:"google"}));
  const activities=[...changes,...synced].filter(x=>activityFilter==="all"||x.kind===activityFilter).sort((a,b)=>b.when.localeCompare(a.when));
  const chartMetric = series.find(item => item.key === metricKey);
  const chartRows = [...times.values()].filter(row => typeof row[metricKey] === "number").sort((a,b) => a.date.localeCompare(b.date));
  const clicks=x=><span>{amount(x)}</span>;
  const today = spToday();
  const riskLimit = moveDay(today, 7);
  const attention = [
    {key:"tasks", icon:ClipboardList, label:"Tarefas vencidas", hint:"Abertas com prazo vencido", permission:"tasks.read", to:"/app/tarefas",
      rows:open.filter(task => task.due_date && task.due_date.slice(0,10) < today).map(task => ({
        id:task.id, title:task.title, date:task.due_date, owner:task.assignee, level:0,
        state:{dashboardSearch:task.title},
      }))},
    {key:"projects", icon:FolderKanban, label:"Projetos em risco", hint:"Em aberto com prazo até 7 dias", permission:"projects.read", to:"/app/projetos",
      rows:projects.filter(project => !["concluido","completed"].includes(project.status) && project.end_date && project.end_date.slice(0,10) <= riskLimit).map(project => ({
        id:project.id, title:project.name, date:project.end_date, owner:[...new Set(open.filter(task => task.project_id === project.id).map(task => task.assignee).filter(Boolean))].join(", "), level:project.end_date.slice(0,10) < today ? 0 : 1,
        state:{dashboardSearch:project.name},
      }))},
    {key:"proposals", icon:FileSignature, label:"Aprovações pendentes", hint:"Propostas enviadas aguardando retorno", permission:"crm.read", to:"/app/propostas",
      rows:list(sources.proposals?.data).filter(proposal => proposalState(proposal)==="sent").map(proposal => ({
        id:proposal.id, title:proposal.title, date:proposal.valid_until, owner:proposal.client_name, level:2,
        to:originLink("proposal",proposal.id),
      }))},
    {key:"finance", icon:Wallet, label:"Recebíveis em atraso", hint:"Contas a receber vencidas", permission:"finance.read", to:"/app/financeiro",
      rows:list(sources.finance?.data).filter(row => row.kind==="receber" && matchesLedger(row,"late",today)).map(row => ({
        id:row.id, title:row.description, date:row.due_date, owner:row.client, level:0,
        state:{dashboardSearch:row.description,dashboardLedgerStatus:"late"},
      }))},
  ].filter(item => allowed(item.permission));
  const attentionRows = attention.flatMap(group => group.rows.map(row => ({
    ...row, key:group.key + row.id, category:group.label, to:row.to || group.to,
  }))).sort((a,b) => a.level-b.level || (a.date || "9999").localeCompare(b.date || "9999"));
  const selectedAttention = attention.find(group => group.key === attentionKey);
  const renderAttentionRow = row => (
    <Link key={row.key} to={row.to} state={row.state} className="atr-ops-attention-row">
      <AlertTriangle size={15} aria-hidden="true" />
      <div><b>{row.title || row.category}</b><small>{[row.category,row.owner].filter(Boolean).join(" · ")}</small></div>
      <time dateTime={row.date}>{row.date ? row.date.slice(0,10).split("-").reverse().join("/") : "Sem prazo"}</time>
      <ArrowRight size={14} aria-hidden="true" />
    </Link>
  );
  const smallChart = (feed, key, title, view = "area") => (
    <Box className="atr-analytics-mini">
      <h2>{title}</h2>
      <SourceStamp feed={feed}/>
      <Suspense fallback={<div className="atr-ops-chart" />}>
        <Charts daily={feed?.metric?.daily} series={[{key,name:title,color:"#6523eb"}]} view={view} />
      </Suspense>
    </Box>
  );
  const liveLabel={live:"Operação em tempo real",fallback:"Atualização automática · 30 s",offline:"Sem conexão",initial:"Conectando…"}[liveMode];
  const periodControls=<div className="atr-ops-period"><label><CalendarDays size={16}/><select aria-label="Período das métricas" value={days} onChange={e=>setDays(Number(e.target.value))}>{[7,14,30].map(d=><option key={d} value={d}>Últimos {d} dias completos</option>)}</select></label><time>{periodLabel(period)} · Brasília</time><button type="button" onClick={reload} aria-label="Atualizar dados da conta Google"><RefreshCw size={14}/></button></div>;
  const overview = [
    { key:"clients", label:"Clientes", icon:Users, count:clients.length },
    { key:"projects", label:"Projetos cadastrados", icon:FolderKanban, count:projects.length },
    { key:"tasks", label:"Tarefas abertas", icon:ClipboardList, count:open.length },
    { key:"proposals", label:"Propostas aguardando aprovação", icon:FileSignature, count:attention.find(group=>group.key==="proposals")?.rows.length, permit:"crm.read" },
    { key:"finance", label:"Recebíveis em atraso", icon:Wallet, count:attention.find(group=>group.key==="finance")?.rows.length },
  ].filter(({key,permit}) => allowed(permit || key + ".read"));
  const [analyticsOpen,setAnalyticsOpen]=useState(false);
  const [trackingOpen,setTrackingOpen]=useState(false),[categoriesOpen,setCategoriesOpen]=useState(false);
  return <div className="atr-ops atr-analytics" data-testid="operations-dashboard">
    <ReferenceHome user={user} sources={sources} today={today} days={days} setDays={setDays} reload={reload} allowed={allowed} lastOperationalAt={lastOperationalAt}/>
    <ExecutiveDashboard sources={sources} period={period} periodLabel={periodLabel(period)} days={days} setDays={setDays} reload={reload} googlePanel={marketing?<ExecutiveGoogleCharts analytics={ga4} search={search} period={period} loading={!secondary||!sources.history||!sources.targets}/>:null}/>
    <div className="atr-ops-command">
      {liveLabel && (
        <div className="atr-ops-live" data-live-mode={liveMode}>
          <span aria-hidden="true" />
          <div role="status">{liveLabel}</div>
          {lastOperationalAt && <time title="Última consulta bem-sucedida dos dados operacionais" dateTime={lastOperationalAt}>· {collectedLabel(lastOperationalAt)}</time>}
        </div>
      )}
      <div className="atr-ops-actions">
        <button className="atr-ops-command-link" type="button" onClick={() => setAppsOpen(true)}><LayoutGrid size={15} aria-hidden="true" /> Aplicativos</button>
        <Link className="atr-ops-command-link" to="/app?painel=gestao"><LayoutDashboard size={15} aria-hidden="true" /> Visão de gestão</Link>
        {marketing && <button className="atr-ops-command-link" type="button" aria-haspopup="dialog" onClick={()=>setAnalyticsOpen(true)}>Métricas da conta Google</button>}
        <button className="atr-ops-command-link" type="button" aria-haspopup="dialog" onClick={()=>setTrackingOpen(true)}>Acompanhamento</button>
        {taskCreate && <button type="button" className="atr-ops-new" onClick={() => setNewTask(true)}><Plus size={15} aria-hidden="true" /> Nova tarefa</button>}
      </div>
    </div>
    <ModuleDigest user={user} sources={sources} allowed={allowed} today={today} days={days} ads={ads} feeds={feeds} synchronized={synchronized} overview={<>
    <section className="atr-dashboard-summary" aria-labelledby="atr-dashboard-summary-heading">
      <h2 id="atr-dashboard-summary-heading">Resumo da operação</h2>
      {overview.length > 0 && <div className="atr-dashboard-totals">
        {overview.map(({key, icon:Icon, label, count}) => <Box key={key} className="atr-dashboard-total" aria-label={label}>
          <Icon size={16} aria-hidden="true" />
          <div><span>{label}</span><strong>{sources[key]?.state === "ready" ? amount(count) : "—"}</strong>
          {sourceProblem(sources[key]) && <small>{sourceProblem(sources[key])}</small>}</div>
        </Box>)}
      </div>}
    </section>
    <DashboardLauncher />
    {marketing && <Box id="central-aquisicao" tabIndex={-1} aria-label="Contexto dos indicadores">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div><h2 className="font-display text-lg font-semibold">Contexto de aquisição</h2><p className="text-xs text-muted-foreground">O resumo operacional acima é da empresa ativa. Os indicadores abaixo têm fonte e escopo próprios.</p></div>
        {isAtr?<label className="text-xs font-medium">Ativo <select className="ml-2 rounded-md border border-border bg-background p-2 text-sm" aria-label="Ativo dos indicadores" value={scope} onChange={e=>setAsset(e.target.value)}>{acquisitionAssets.filter(([key])=>key!=="client"||allowed("clients.read")).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>:<span className="text-sm font-semibold">{user?.tenant?.name||user?.tenant_name||"Empresa ativa"} · Conta Google</span>}
      </header>
      {scope!=="os"&&periodControls}
      {googleScope&&<p className="mt-2 text-xs text-muted-foreground">Escopo: conta e propriedades configuradas para a empresa ativa. Search Console de domínio inclui subdomínios; Ads é a conta inteira. Esses totais não são atribuídos a um site, produto ou cliente, nem somados às abas de ativos.</p>}
    </Box>}
    {marketing && isAtr && ["studio","os","saas","adega","bella"].includes(scope) && <LiveVisitors key={tenant+":"+user?.id+":"+scope} asset={scope} tenant={tenant}/>}
    {marketing && ["studio","os"].includes(scope) && <AcquisitionCentral asset={scope} period={period}/>}
    {marketing && ["saas","adega","bella","client"].includes(scope) && <AssetDetails key={tenant+":"+user?.id+":"+scope} tenant={tenant} asset={scope} clients={allowed("clients.read")?clients:[]} clientState={sources.clients?.state} period={period}/>}
    {marketing && googleScope && <div className="min-w-0">
      <Box className="atr-marketing-panel"><h2>Marketing · conta Google</h2><small>Indicadores das propriedades vinculadas, sem atribuição por ativo.</small><AnalyticsIndicators analytics={ga4} ads={ads} search={search}/></Box>
    </div>}
    <div className="atr-dashboard-actions-grid">
    <section className="atr-quick-access atr-ops-box" aria-label="Acessos rápidos">
      <h2>Acessos rápidos</h2><small>Principais ações do dia a dia</small>
      <div className="atr-quick-access-grid">
        {allowed("crm.read") && <Link to="/app/propostas"><FileSignature size={22}/><span>Propostas</span></Link>}
        {allowed("clients.read") && <Link to="/app/clientes"><Users size={22}/><span>Clientes</span></Link>}
        {taskCreate && <button type="button" onClick={()=>setNewTask(true)}><ClipboardList size={22}/><span>Nova tarefa</span></button>}
        {allowed("finance.read") && <Link to="/app/financeiro"><Wallet size={22}/><span>Financeiro</span></Link>}
      </div>
    </section>
      <Box>
        <header className="atr-ops-paneltitle"><h2>O que precisa de atenção agora</h2>{attention.length>0&&<button type="button" className="atr-ops-command-link" aria-haspopup="dialog" onClick={()=>setCategoriesOpen(true)}>Ver por categoria</button>}</header>
        {attentionRows.slice(0,5).map(renderAttentionRow)}
        {!attentionRows.length && <p className="atr-ops-blank">{attention.some(item => !sources[item.key]) ? "Consultando pendências…" : attention.some(item => sources[item.key]?.state !== "ready") ? "Nenhuma pendência nas fontes confirmadas." : "Nenhuma pendência neste momento."}</p>}
      </Box>
    </div>
    {marketing && googleScope && <section className="atr-google-overview" aria-labelledby="atr-google-overview-title">
      <header><div><h2 id="atr-google-overview-title">Demais fontes da conta Google</h2><small>Analytics 4 e Search Console estão nos gráficos do topo. Ads e Perfil da Empresa permanecem aqui.</small></div></header>
      <div className="atr-google-overview-grid">{[ads,business].filter(Boolean).map(feed=><Box key={feed.id} className="atr-google-card">
        <header><ProviderMark provider={feed}/><div><h2>{feed.name}</h2><small>{feed.status[0]}</small></div></header><SourceStamp feed={feed}/>
        <div className="atr-google-card-stats">{feed.stats.slice(0,2).map(([key,label])=><div key={key}><small>{label}</small><strong>{amount(feed.metric?.[key],key==="cost"?feed.metric?.currency:undefined)}</strong></div>)}</div>
        <Suspense fallback={<div className="atr-ops-chart"/>}>{feed.metric?.daily?.length ? <Charts daily={feed.metric.daily} series={feed.stats.slice(0,2).map(([key,name],i)=>({key,name,color:i?"#fd8a12":"#6924f5",currency:key==="cost"?feed.metric.currency:null}))}/> : <div className="atr-ops-plot-empty">{feed.status[0]==="Sincronizado"?"Sem série diária no período":feed.status[0]}</div>}</Suspense>
        <ButtonLink to={feed.link}>Abrir {feed.name}</ButtonLink>
      </Box>)}</div>
    </section>}
    </>} />
    {categoriesOpen && <ActionDialog wide title="Pendências por categoria" onDismiss={()=>setCategoriesOpen(false)}>
    <div className="atr-ops atr-operator-window">
    <section className="atr-ops-kpis" aria-label="O que precisa de atenção">
      {attention.map(({key,icon:Icon,label,hint,rows},index) => {
        const displayValue = sources[key]?.state === "ready" ? amount(rows.length) : "—";
        return <button key={key} type="button" onClick={() => setAttentionKey(key)} className={`atr-ops-box atr-ops-kpi atr-ops-attention-kpi tone-${index}`}>
          <span className="atr-ops-kpiico"><Icon size={19} aria-hidden="true" /></span>
          <span><span>{label}</span><strong className="atr-motion-value" key={displayValue}>{displayValue}</strong><small>{sourceProblem(sources[key]) || hint}</small></span>
        </button>;
      })}
    </section>
    </div></ActionDialog>}
    {marketing && analyticsOpen && <ActionDialog wide title="Métricas e desempenho" onDismiss={()=>setAnalyticsOpen(false)}>
    <div className="atr-ops atr-analytics atr-operator-window">
      {periodControls}
      <p className="mb-3 text-xs text-muted-foreground">Conta Google vinculada à empresa ativa. As métricas de domínio e conta não são atribuídas ao ativo selecionado no painel.</p>
    <section className="atr-analytics-main atr-dashboard-detail-grid" aria-label="Desempenho e operações">
      {marketing && <Box>
        <header className="atr-ops-paneltitle">
          <h2>Desempenho da conta Google vinculada</h2>
          <div className="atr-ops-chart-controls">
            <select aria-label="Métrica do gráfico" value={metricKey} onChange={event => setMetricKey(event.target.value)}>
              {series.map(metric => <option key={metric.key} value={metric.key}>{metric.name}</option>)}
            </select>
            <select aria-label="Visualização do gráfico" value={chartView} onChange={event => setChartView(event.target.value)}>
              <option value="line">Linha</option><option value="area">Área</option>
              <option value="bar">Barras</option>
            </select>
          </div>
        </header>
        <SourceStamp feed={chartMetric?.feed} note="Escopo da propriedade ou conta configurada; não representa desempenho por cliente."/>
        <Suspense fallback={<div className="atr-ops-chart" />}>
          {chartRows.length ? <Charts daily={chartRows} series={[chartMetric]} view={chartView} /> : <p className="atr-ops-chart atr-ops-blank">{secondary ? "Sem dados para a métrica e o período selecionados." : "Carregando desempenho…"}</p>}
        </Suspense>
      </Box>}
      {marketing && <AnalyticsSync feeds={feeds} synchronized={synchronized} />}
    </section>
    <section className="atr-analytics-bottom" aria-label="Detalhes do Google">
      {marketing && smallChart(ads, "conversions", "Conversões por dia", "bar")}
      {marketing && <AnalyticsSearch feed={search} />}
      {marketing && smallChart(business, "search_views", "Impressões na Pesquisa", "bar")}
    </section>
    {marketing && <details className="atr-ops-box atr-ops-integrations">
      <summary>Status do Google <small>{synchronized} de {feeds.length} fontes sincronizadas</small></summary>
      {marketing&&<div className="atr-ops-providers">{feeds.map(p=><Box key={p.id}><header><ProviderMark provider={p}/><div><h2>{p.name}</h2><small>{p.caption}</small></div></header><div className="atr-ops-metrics">{p.stats.map(([key,label])=><div key={key}><strong>{key==="cost"?amount(p.metric?.cost,p.metric?.currency):clicks(p.metric?.[key])}</strong><small>{label}</small></div>)}{p.id==="analytics"&&<div className="atr-ops-visitors"><strong>{amount(ga4Visitors.mean)}</strong><small>Visitantes ativos por dia{ga4Visitors.days?" · média dos dias com dados":""}</small></div>}</div><SourceStamp feed={p}/>{p.id==="business_profile"&&p.metric?.daily?.length>0&&<small className="atr-ops-blank">Dias com dados no filtro: {p.metric.daily.length} · até {p.metric.daily.at(-1).date.split("-").reverse().join("/")}</small>}<Suspense fallback={<div className="atr-ops-spark"/>}>{secondary&&p.metric?.daily?.length?<Charts compact daily={p.metric.daily} series={p.stats.slice(0,2).map(([key,name],i)=>({key,name,color:i?"#8ea3fb":p.tone,currency:key==="cost"?p.metric.currency:null}))}/>:<div className="atr-ops-plot-empty">{p.status[0]==="Sincronizado"?"Sem série diária no período":p.status[0]}</div>}</Suspense>{(p.id==="business_profile"||(p.id==="ads"&&!target?.ads_customer_id))?<button type="button" className="atr-ops-link" onClick={()=>setGoogleOpen(true)}>{p.id==="ads"?"Conectar Google Ads":p.action}<ArrowRight size={15}/></button>:<ButtonLink to={p.link}>{p.action}</ButtonLink>}</Box>)}</div>}
    </details>}
    </div></ActionDialog>}
    {appsOpen && <ActionDialog wide title="Aplicativos" onDismiss={() => setAppsOpen(false)}><DashboardLauncher hideHeading /></ActionDialog>}
    {selectedAttention && <ActionDialog wide title={selectedAttention.label} onDismiss={() => setAttentionKey(null)}>
      {attentionRows.filter(row => row.category === selectedAttention.label).map(renderAttentionRow)}
      {!selectedAttention.rows.length && <p className="atr-ops-blank">{sourceProblem(sources[selectedAttention.key]) || (sources[selectedAttention.key]?.state === "ready" ? "Nenhum item nesta lista." : "Consultando pendências…")}</p>}
    </ActionDialog>}
    {trackingOpen && <ActionDialog wide title="Acompanhamento" onDismiss={()=>setTrackingOpen(false)}>
    <div className="atr-ops atr-operator-window">
    <div className="atr-ops-content" data-client-panel={allowed("clients.read")}>
      {allowed("clients.read")&&<div className="atr-ops-column">
      <Box><header className="atr-ops-paneltitle"><h2>Clientes em Destaque</h2><ButtonLink to="/app/clientes">Ver todos os clientes</ButtonLink></header><div className="atr-ops-table"><table><thead><tr><th>Cliente</th><th>Plataformas cadastradas</th><th>Projetos</th><th>Ações</th></tr></thead><tbody>{clients.slice(0,6).map((c)=><tr key={c.id}><td><span className="atr-ops-clienticon">{String(c.name||"?").split(" ").slice(0,2).map(x=>x[0]).join("")}</span>{c.name}</td><td>{[["growth_business_profile","Perfil da Empresa"],["growth_ga4_measurement_id","GA4"],["growth_gsc_property","Search Console"],["growth_ads_customer_id","Ads"]].filter(([k])=>c.niche_data?.[k]).map(([,label])=>label).join(" · ")||"—"}</td><td>{sources.projects?.state==="ready"?projects.filter(p=>p.client_id===c.id).length:"—"}</td><td><Link to="/app/clientes" state={{dashboardSearch:c.name}}>Ver <ArrowRight size={13}/></Link></td></tr>)}</tbody></table>{!clients.length&&<p className="atr-ops-blank">{sourceProblem(sources.clients)||"Nenhum cliente cadastrado."}</p>}</div></Box>
      </div>}
    <aside className="atr-ops-column" aria-label="Acompanhamento">
      <Box><header className="atr-ops-paneltitle"><h2>Atividades Recentes</h2><select aria-label="Filtrar atividades" value={activityFilter} onChange={e=>setActivityFilter(e.target.value)}><option value="all">Todas</option><option value="tasks">Tarefas</option><option value="google">Google</option></select></header><div className="atr-ops-list">{activities.slice(0,5).map(x=><Link key={x.kind+x.id} to={x.to}><span><CheckCircle2 size={17}/></span><div><b>{x.title}</b><small>{x.detail}</small></div><time dateTime={x.when}>{collectedLabel(x.when)}</time></Link>)}{!activities.length&&<p className="atr-ops-blank">Nenhum registro disponível no período.</p>}</div>{allowed("tasks.read")&&<ButtonLink to="/app/tarefas">Ver atividades de tarefas</ButtonLink>}</Box>
    </aside></div>
      {allowed("tasks.read")&&<Box><header className="atr-ops-paneltitle"><h2>Fila de Manutenções</h2><select aria-label="Filtrar manutenções" value={queueFilter} onChange={e=>setQueueFilter(e.target.value)}><option value="open">Abertas</option><option value="high">Prioritárias</option><option value="done">Concluídas</option></select></header><div className="atr-ops-list">{queue.slice(0,5).map(t=><Link key={t.id} to="/app/tarefas" state={{dashboardSearch:t.title}}><span><Wrench size={16}/></span><div><b>{t.title}</b><small>{projectLabel(t.project_id)||t.assignee||"Sem responsável"}</small></div><em data-priority={t.priority}>{({alta:"Alta",media:"Média",baixa:"Baixa",urgente:"Urgente"})[t.priority]||"—"}</em><time dateTime={t.due_date}>{t.due_date?t.due_date.slice(5).split("-").reverse().join("/"):"—"}</time></Link>)}{!queue.length&&<p className="atr-ops-blank">{sourceProblem(sources.tasks)||"Nenhuma tarefa para este filtro."}</p>}</div><ButtonLink to="/app/tarefas">Ver todas as manutenções</ButtonLink></Box>}
    </div></ActionDialog>}
    {googleOpen&&<ActionDialog wide title="Gerenciar conexões Google" description="Acesse as configurações da empresa ativa sem sair do Dashboard." onDismiss={()=>setGoogleOpen(false)}><Link to="/app/conta-google" className="atr-google-full-link">Abrir página completa da Conta Google</Link><Suspense fallback={<p role="status">Carregando configurações…</p>}><GoogleConnections embedded onUpdated={reload}/></Suspense></ActionDialog>}
    {newTask&&<TaskDialog onClose={()=>setNewTask(false)} onSave={()=>refreshOperational(["tasks"])}/>}
  </div>;
}
