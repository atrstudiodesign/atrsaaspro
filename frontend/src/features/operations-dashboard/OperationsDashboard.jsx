import { Suspense, lazy, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { createPortal } from "react-dom";
import { AlertTriangle, ArrowRight, BadgeCheck, CalendarDays, CheckCircle2, ClipboardList, LayoutDashboard, LayoutGrid, LoaderCircle, Plus, RefreshCw, Users, Wrench } from "lucide-react";
import { http, requestError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { dashboardTilt } from "@/features/dashboard-workspace/motion";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { amount, findSnapshot, meanDailyActiveUsers, periodDays, providers, snapshotMetrics, inPeriod } from "./model";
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
    return snap?.metrics?.daily?.length?["Sincronizado","ok"]:["Sem dados no período","muted"];
  }
  if(!data.data?.connected) return ["Não conectado","warn"];
  if(id!=="business_profile"&&!data.data?.sources?.[id]?.ready) return ["Configuração pendente","warn"];
  if(!snap) return ["Sem dados no período","muted"];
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
  const [days,setDays]=useState(30),[queueFilter,setQueueFilter]=useState("open"),[activityFilter,setActivityFilter]=useState("all"),[newTask,setNewTask]=useState(false),[googleOpen,setGoogleOpen]=useState(false);
  const period=periodDays(days);
  const clients=list(sources.clients?.data),tasks=list(sources.tasks?.data),projects=list(sources.projects?.data);
  const history=list(sources.history?.data?.history),target=sources.targets?.data?.target;
  const feeds=providers.map(provider=>{
    const business=provider.id==="business_profile";
    const source=business?sources.business:sources.history;
    const entries=business?(source?.data?.snapshot?[source.data.snapshot]:[]):history;
    const snap=findSnapshot(entries,provider.id,period,business?sources.diagnostics?.data?.sources?.business_profile?.location_id:target?.[propertyKeys[provider.id]]);
    const status=statusText(sources.diagnostics,snap,provider.id,source);
    const dataThrough=["analytics","search_console"].includes(provider.id)&&snap?.period_end<period.end?snap.period_end:null;
    return {...provider,snap,metric:snapshotMetrics(snap,period),dataThrough,status:dataThrough&&status[1]==="ok"?["Dados parciais","warn"]:status};
  });
  const ads=feeds.find(x=>x.id==="ads"), ga4=feeds.find(x=>x.id==="analytics");
  const ga4Visitors=meanDailyActiveUsers(ga4?.metric?.daily);
  const synchronized=feeds.filter(x=>x.status[1]==="ok").length;
  const running=tasks.filter(x=>["doing","review"].includes(x.status));
  const open = tasks.filter(task => task.status !== "done");
  const priorityTasks = open.filter(task => ["alta", "urgente"].includes(task.priority));
  const queue = [...(queueFilter === "open" ? open : queueFilter === "done" ? tasks.filter(task => task.status === "done") : priorityTasks)]
    .sort((a,b) => (a.due_date || "9999").localeCompare(b.due_date || "9999"));
  const projectLabel=id=>projects.find(p=>p.id===id)?.name;
  const series=[{key:"cost",name:"Investimento Ads",color:"#67ee78",feed:ads,currency:ads?.metric?.currency},{key:"conversions",name:"Conversões Ads",color:"#f6df53",feed:ads},{key:"views",name:"Visualizações GA4",color:"#62b6ff",feed:ga4}];
  const times=new Map();
  for(const s of series)for(const row of s.feed?.metric?.daily||[])if(typeof row[s.key]==="number"){const day=String(row.date).replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3");if(inPeriod(day,period))times.set(day,{...times.get(day),date:day,[s.key]:row[s.key]});}
  const changes=tasks.filter(t=>inPeriod(t.updated_at??t.created_at,period)).map(t=>({id:t.id,to:"/app/tarefas",title:t.title,detail:t.status==="done"?"Tarefa concluída":"Registro de tarefa",when:t.updated_at??t.created_at,kind:"tasks"}));
  const synced=feeds.filter(x=>x.snap?.synced_at).map(x=>({id:x.id,to:x.link,title:x.name,detail:"Métricas sincronizadas",when:x.snap.synced_at,kind:"google"}));
  const activities=[...changes,...synced].filter(x=>activityFilter==="all"||x.kind===activityFilter).sort((a,b)=>b.when.localeCompare(a.when));
  const chartSeries=series.filter(s=>[...times.values()].some(row=>typeof row[s.key]==="number"&&Number.isFinite(row[s.key])));
  const clicks=x=><span>{amount(x)}</span>;
  const kpis=[
    [Users,"Clientes cadastrados",sources.clients?.state==="ready"?amount(clients.length):"—",sourceProblem(sources.clients)||"Base da empresa ativa","/app/clientes","clients.read"],
    [BadgeCheck,"Fontes Google sincronizadas",sources.history?.state==="ready"&&sources.diagnostics?.state==="ready"?String(synchronized):"—","No período selecionado","/app/conta-google","crm.read"],
    [ClipboardList,"Tarefas em andamento",sources.tasks?.state==="ready"?amount(running.length):"—",sourceProblem(sources.tasks)||`${running.filter(x=>x.status==="review").length} em revisão`,"/app/tarefas","tasks.read"],
    [AlertTriangle,"Tarefas prioritárias",sources.tasks?.state==="ready"?amount(priorityTasks.length):"—",sourceProblem(sources.tasks)||"Abertas com prioridade alta ou urgente","/app/tarefas","tasks.read"],
  ];
  const liveLabel={live:"Operação em tempo real",fallback:"Atualização automática · 30 s",offline:"Sem conexão",initial:"Conectando…"}[liveMode];
  const periodSlot=document.getElementById("atr-ops-period-slot");
  const periodControls=<div className="atr-ops-period"><label><CalendarDays size={16}/><select aria-label="Período das métricas" value={days} onChange={e=>setDays(Number(e.target.value))}>{[7,14,30].map(d=><option key={d} value={d}>Últimos {d} dias completos</option>)}</select></label><time>{period.start.split("-").reverse().join("/")} a {period.end.split("-").reverse().join("/")}</time><button type="button" onClick={reload} aria-label="Atualizar dados"><RefreshCw size={14}/></button></div>;
  return <div className="atr-ops" data-testid="operations-dashboard">
    {periodSlot ? createPortal(periodControls, periodSlot) : periodControls}
    <div className="atr-ops-command">
      {liveLabel && (
        <div className="atr-ops-live" data-live-mode={liveMode}>
          <span aria-hidden="true" />
          <div role="status">{liveLabel}</div>
          {lastOperationalAt && <time title="Última consulta bem-sucedida dos dados operacionais" dateTime={lastOperationalAt}>· {new Date(lastOperationalAt).toLocaleTimeString("pt-BR")}</time>}
        </div>
      )}
      <div className="atr-ops-actions">
        <a className="atr-ops-command-link" href="#dashboard-launcher-title"><LayoutGrid size={15} aria-hidden="true" /> Aplicativos</a>
        <Link className="atr-ops-command-link" to="/app?painel=gestao"><LayoutDashboard size={15} aria-hidden="true" /> Visão de gestão</Link>
        {taskCreate && <button className="atr-ops-new" onClick={() => setNewTask(true)}><Plus size={15} aria-hidden="true" /> Nova tarefa</button>}
      </div>
    </div>
    <section className="atr-ops-kpis" aria-label="Indicadores operacionais">{kpis.map(([Icon,label,value,hint,to,permission],i)=>allowed(permission)&&<Link key={label} to={to} className={"atr-ops-box atr-ops-kpi dashboard-tilt tone-"+i} {...dashboardTilt}><span className="atr-ops-kpiico"><Icon size={20}/></span><div><span>{label}</span><strong>{value}</strong><small>{hint}</small></div></Link>)}</section>
    {marketing&&<section className="atr-ops-content" aria-label="Desempenho e integrações">
      <Box><header className="atr-ops-paneltitle"><div><h2>Desempenho dos Clientes</h2><small>Propriedades configuradas nesta empresa</small></div><div className="atr-ops-legend">{chartSeries.map(s=><span key={s.key} style={{"--series":s.color}}>{s.name}</span>)}</div></header><Suspense fallback={<div className="atr-ops-chart"/>}>{secondary&&times.size>0?<Charts daily={[...times.values()].sort((a,b)=>a.date.localeCompare(b.date))} series={chartSeries}/>:<p className="atr-ops-chart atr-ops-blank">{secondary?"Sem séries sincronizadas para o período selecionado.":"Carregando desempenho…"}</p>}</Suspense></Box>
      <Box className="atr-ops-sync"><h2>Status da integração</h2>{feeds.map(x=><div key={x.id}><ProviderMark provider={x}/><span>{x.name}</span><small className={x.status[1]}>{x.status[0]}</small></div>)}</Box>
    </section>}
    <DashboardLauncher />
    {marketing&&<div className="atr-ops-providers">{feeds.map(p=><Box key={p.id}><header><ProviderMark provider={p}/><div><h2>{p.name}</h2><small>{p.caption}</small></div></header><div className="atr-ops-metrics">{p.stats.map(([key,label])=><div key={key}><strong>{key==="cost"?amount(p.metric?.cost,p.metric?.currency):clicks(p.metric?.[key])}</strong><small>{label}</small></div>)}{p.id==="analytics"&&<div className="atr-ops-visitors"><strong>{amount(ga4Visitors.mean)}</strong><small>Visitantes ativos por dia{ga4Visitors.days?" · média dos dias com dados":""}</small></div>}</div>{p.dataThrough&&<small className="atr-ops-blank">Dados disponíveis até <time dateTime={p.dataThrough}>{p.dataThrough.split("-").reverse().join("/")}</time></small>}{p.id==="business_profile"&&p.metric?.daily?.length>0&&<small className="atr-ops-blank">Dias com dados no filtro: {p.metric.daily.length} · até {p.metric.daily.at(-1).date.split("-").reverse().join("/")}</small>}<Suspense fallback={<div className="atr-ops-spark"/>}>{secondary&&p.metric?.daily?.length?<Charts compact daily={p.metric.daily} series={p.stats.slice(0,2).map(([key,name],i)=>({key,name,color:i?"#8ea3fb":p.tone,currency:key==="cost"?p.metric.currency:null}))}/>:<div className="atr-ops-plot-empty">{p.status[0]==="Sincronizado"?"Sem série diária no período":p.status[0]}</div>}</Suspense>{(p.id==="business_profile"||(p.id==="ads"&&!target?.ads_customer_id))?<button type="button" className="atr-ops-link" onClick={()=>setGoogleOpen(true)}>{p.id==="ads"?"Conectar Google Ads":p.action}<ArrowRight size={15}/></button>:<ButtonLink to={p.link}>{p.action}</ButtonLink>}</Box>)}</div>}
    <div className="atr-ops-content" data-client-panel={allowed("clients.read")}>
      {allowed("clients.read")&&<div className="atr-ops-column">
      <Box><header className="atr-ops-paneltitle"><h2>Clientes em Destaque</h2><ButtonLink to="/app/clientes">Ver todos os clientes</ButtonLink></header><div className="atr-ops-table"><table><thead><tr><th>Cliente</th><th>Plataformas cadastradas</th><th>Projetos</th><th>Ações</th></tr></thead><tbody>{clients.slice(0,6).map((c)=><tr key={c.id}><td><span className="atr-ops-clienticon">{String(c.name||"?").split(" ").slice(0,2).map(x=>x[0]).join("")}</span>{c.name}</td><td>{[["growth_business_profile","Perfil da Empresa"],["growth_ga4_measurement_id","GA4"],["growth_gsc_property","Search Console"],["growth_ads_customer_id","Ads"]].filter(([k])=>c.niche_data?.[k]).map(([,label])=>label).join(" · ")||"—"}</td><td>{sources.projects?.state==="ready"?projects.filter(p=>p.client_id===c.id).length:"—"}</td><td><Link to="/app/clientes" state={{dashboardSearch:c.name}}>Ver <ArrowRight size={13}/></Link></td></tr>)}</tbody></table>{!clients.length&&<p className="atr-ops-blank">{sourceProblem(sources.clients)||"Nenhum cliente cadastrado."}</p>}</div></Box>
      </div>}
    <aside className="atr-ops-column" aria-label="Acompanhamento">
      <Box><header className="atr-ops-paneltitle"><h2>Atividades Recentes</h2><select aria-label="Filtrar atividades" value={activityFilter} onChange={e=>setActivityFilter(e.target.value)}><option value="all">Todas</option><option value="tasks">Tarefas</option><option value="google">Google</option></select></header><div className="atr-ops-list">{activities.slice(0,5).map(x=><Link key={x.kind+x.id} to={x.to}><span><CheckCircle2 size={17}/></span><div><b>{x.title}</b><small>{x.detail}</small></div><time dateTime={x.when}>{new Date(x.when).toLocaleDateString("pt-BR")}</time></Link>)}{!activities.length&&<p className="atr-ops-blank">Nenhum registro disponível no período.</p>}</div>{allowed("tasks.read")&&<ButtonLink to="/app/tarefas">Ver atividades de tarefas</ButtonLink>}</Box>
    </aside></div>
      {allowed("tasks.read")&&<Box><header className="atr-ops-paneltitle"><h2>Fila de Manutenções</h2><select aria-label="Filtrar manutenções" value={queueFilter} onChange={e=>setQueueFilter(e.target.value)}><option value="open">Abertas</option><option value="high">Prioritárias</option><option value="done">Concluídas</option></select></header><div className="atr-ops-list">{queue.slice(0,5).map(t=><Link key={t.id} to="/app/tarefas" state={{dashboardSearch:t.title}}><span><Wrench size={16}/></span><div><b>{t.title}</b><small>{projectLabel(t.project_id)||t.assignee||"Sem responsável"}</small></div><em data-priority={t.priority}>{({alta:"Alta",media:"Média",baixa:"Baixa",urgente:"Urgente"})[t.priority]||"—"}</em><time dateTime={t.due_date}>{t.due_date?t.due_date.slice(5).split("-").reverse().join("/"):"—"}</time></Link>)}{!queue.length&&<p className="atr-ops-blank">{sourceProblem(sources.tasks)||"Nenhuma tarefa para este filtro."}</p>}</div><ButtonLink to="/app/tarefas">Ver todas as manutenções</ButtonLink></Box>}
    {googleOpen&&<ActionDialog wide title="Gerenciar conexões Google" description="Acesse as configurações da empresa ativa sem sair do Dashboard." onDismiss={()=>setGoogleOpen(false)}><Link to="/app/conta-google" className="atr-google-full-link">Abrir página completa da Conta Google</Link><Suspense fallback={<p role="status">Carregando configurações…</p>}><GoogleConnections embedded onUpdated={reload}/></Suspense></ActionDialog>}
    {newTask&&<TaskDialog onClose={()=>setNewTask(false)} onSave={()=>refreshOperational(["tasks"])}/>}
  </div>;
}
