import React,{useEffect,useMemo,useRef,useState} from "react";
import {ArrowUpRight,CalendarDays,Check,ClipboardList,Copy,Film,Flag,Instagram,LayoutDashboard,ListFilter,MessageCircle,Plus,RefreshCw,Target,TrendingUp,Users,X} from "lucide-react";
import {Bar,BarChart,CartesianGrid,Legend,Line,LineChart,ResponsiveContainer,Tooltip,XAxis,YAxis} from "recharts";
import "./prospecting.css";

const DAY_ZONE="America/Sao_Paulo";
const TODAY=()=>new Intl.DateTimeFormat("en-CA",{timeZone:DAY_ZONE,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const formatDate=x=>/^\d{4}-\d{2}-\d{2}$/.test(x||"")?x.split("-").reverse().join("/"):x||"—";
const num=x=>typeof x==="number"&&Number.isFinite(x)?x:null;
const pretty=x=>num(x)===null?"—":new Intl.NumberFormat("pt-BR").format(x);
const plain=x=>typeof x==="string"?x.trim():"";
const byDate=(a,b)=>String(b.date||b.from||"").localeCompare(String(a.date||a.from||""))||String(b.time||"").localeCompare(String(a.time||""));
const fields=(...xs)=>xs;
const sel=(...xs)=>Object.fromEntries(xs);
export const STAGES=sel(["a_contatar","A contatar"],["dm_enviada","DM enviada"],["respondeu","Respondeu"],["eu_quero","EU QUERO"],["whatsapp","WhatsApp"],["proposta","Proposta"],["fechado","Fechado"],["sem_interesse","Sem interesse"]);
const scheduleStates=sel(["agendado","Agendado"],["publicado","Publicado"],["cancelar_no_app","Cancelar no app"],["cancelado","Cancelado"]);
const formats=sel(["feed","Feed"],["reel","Reel"],["story","Story"]);
const taskTypes=sel(["post","Post"],["story","Story"],["dm","DM"],["comentario","Comentário"],["medicao","Medição"],["correcao_legenda","Correção de legenda"],["agendamento","Agendamento"]);
const taskStates=sel(["pendente","Pendente"],["em_andamento","Em andamento"],["feito","Feito"],["cancelado","Cancelado"]);
const kinds={baseline:"Referência inicial",goals:"Meta",leads:"Lead",posts:"Post ou Reel",schedules:"Agendamento",tasks:"Tarefa",scripts:"Script",sprint:"Item do sprint",metrics:"Métrica diária",products:"Produto"};
const definitions={
 goals:fields(["from","Início da semana","date",true],["to","Fim da semana","date",true],["combined","Meta total (leads + novos seguidores)","number",true]),
 leads:fields(["name","Nome","text",true],["instagram","Instagram (@)","handle"],["niche","Nicho","text"],["product","Produto","product"],["stage","Estágio","select",true,STAGES],["nextAction","Próxima ação","text"],["date","Data do próximo contato","date"],["notes","Notas","textarea"]),
 posts:fields(["title","Título","text",true],["url","Link do post","url"],["date","Data da publicação","date"],["views","Views","number"],["likes","Curtidas","number"],["comments","Comentários","number"],["format","Formato","select",false,formats],["approx","Número aproximado","checkbox"]),
 schedules:fields(["title","Título","text"],["date","Data","date",true],["time","Hora","time",true],["niche","Nicho","text"],["product","Produto","product"],["format","Formato","select",true,formats],["status","Status","select",true,scheduleStates],["caption","Legenda","textarea"]),
 tasks:fields(["date","Data","date",true],["time","Hora","time"],["type","Tipo","select",true,taskTypes],["description","Descrição","textarea",true],["status","Status","select",true,taskStates],["url","Link da atividade","url"]),
 scripts:fields(["title","Título","text",true],["niche","Nicho","text",true],["message","Mensagem","textarea",true]),
 sprint:fields(["date","Dia","date",true],["title","Atividade","text",true],["notes","Notas","textarea"],["done","Marcar como feito","checkbox"]),
 metrics:fields(["date","Data da medição","date",true],["followers","Seguidores","number"],["views","Views no dia","number"],["comments","Comentários","number"],["dmSent","DMs enviadas","number"],["dmReplied","DMs respondidas","number"],["euQuero","EU QUERO","number"],["leads","Leads novos","number"]),
};
const defaultRecord=kind=>({...(kind==="goals"?{from:TODAY(),to:TODAY()}:["leads","posts","schedules","tasks","sprint","metrics"].includes(kind)?{date:TODAY()}:{}),...(kind==="leads"?{stage:"a_contatar"}:{}),...(kind==="schedules"?{format:"feed",status:"agendado"}:{}),...(kind==="tasks"?{status:"pendente"}:{})});
const SECTIONS=[
 ["overview","Visão geral",LayoutDashboard],["leads","Funil de leads",Users],["posts","Posts",Film],["schedules","Agendamento",CalendarDays],
 ["tasks","Tarefas do Instagram",ClipboardList],["scripts","Scripts de DM",MessageCircle],["sprint","Calendário do sprint",Flag],["metrics","Métricas",TrendingUp]
];
const safeLink=x=>{try{const u=new URL(plain(x));return u.protocol==="https:"?u.href:null;}catch{return null;}};
const handle=x=>{
 const v=plain(x).replace(/^https?:\/\/(?:www\.)?instagram\.com\//i,"").split(/[/?#]/)[0].replace(/^@/,"");
 return /^[a-z0-9_.]{1,30}$/i.test(v)?v:null;
};
const TextLink=({value,label})=>{const url=safeLink(value);return url?<a className="pr-link" href={url} target="_blank" rel="noopener noreferrer">{label}<ArrowUpRight size={13}/></a>:null;};
const Pill=({children,tone="neutral"})=><span className="pr-pill" data-tone={tone}>{children}</span>;
function tone(value){return ({a_contatar:"neutral",dm_enviada:"blue",respondeu:"teal",eu_quero:"green",whatsapp:"violet",proposta:"yellow",fechado:"green",sem_interesse:"red",agendado:"blue",publicado:"green",cancelar_no_app:"yellow",cancelado:"red",feito:"green",pendente:"yellow"})[value]||"neutral";}
const nicheTone=x=>["teal","blue","violet","yellow","green"][Array.from(x||"").reduce((a,c)=>a+c.charCodeAt(0),0)%5];
const countOf=(rows,key)=>{const xs=rows.map(r=>num(r[key])).filter(x=>x!==null);return xs.length?xs.reduce((a,b)=>a+b,0):null;};
const compact=x=>new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(x);
const EMPTY=Object.fromEntries(Object.keys(kinds).map(x=>[x,[]]));
const getTitle=(row,fallback="Item")=>row.title||row.name||row.description||fallback;
const stageName=x=>STAGES[x]||"A contatar";
const dmWarning="Limite recomendado: cerca de 10 DMs manuais por dia, sem repetir contatos.";
function feedConflicts(rows){
 const map=new Map();
 for(const s of rows)if(s.date&&["feed","reel"].includes(s.format)&&["agendado","publicado","cancelar_no_app"].includes(s.status))map.set(s.date,(map.get(s.date)||0)+1);
 return new Set([...map].filter(([,n])=>n>1).map(([d])=>d));
}
function kpis(records,today) {
 const baseline=[...records.baseline].sort(byDate)[0];
 const metrics=[...records.metrics].sort(byDate);
 const followerRow=metrics.find(r=>num(r.followers)!==null&&(!baseline?.date||r.date>=baseline.date));
 const daily=metrics.find(r=>r.date===today);
 const goals=[...records.goals].sort(byDate);
 const activeGoal=goals.find(g=>g.from<=today&&today<=g.to);
 const goal=activeGoal||goals[0];
 const weekMetrics=goal?metrics.filter(r=>r.date>=goal.from&&r.date<=goal.to):[];
 const leadRows=weekMetrics.filter(r=>num(r.leads)!==null);
 let newFollowers=null;
 if(goal){
  const past=metrics.find(r=>r.date<goal.from&&num(r.followers)!==null), last=weekMetrics.find(r=>num(r.followers)!==null);
  const starting=baseline?.date<goal.from&&(!past||baseline.date>past.date)?num(baseline.followers):num(past?.followers);
  if(starting!==null&&last)newFollowers=Math.max(0,last.followers-starting);
 }
 const leadCount=countOf(leadRows,"leads");
 return {baseline,goal,activeGoal,daily,followerRow,knownProgress:newFollowers!==null||leadCount!==null,newFollowers,leadCount,
  newTotal:(newFollowers??0)+(leadCount??0),fullProgress:newFollowers!==null&&leadCount!==null};
}
export default function ProspectingPanel({request,canWrite=true}) {
 const [records,setRecords]=useState(EMPTY),[tab,setTab]=useState("overview"),[loading,setLoading]=useState(true),[loadError,setLoadError]=useState(""),[dialog,setDialog]=useState(null),[savedError,setSavedError]=useState(""),[copy,setCopy]=useState(""),[busy,setBusy]=useState(false);
 const reqRef=useRef(request);reqRef.current=request;
 const today=TODAY();
 const [filters,setFilters]=useState({niche:"",product:"",stage:""}),[scheduleMonth,setScheduleMonth]=useState("");
 const [view,setView]=useState("calendar");
 const dateCounts=useMemo(()=>feedConflicts(records.schedules),[records.schedules]);
 const summary=kpis(records,today);
 const need=summary.goal?.combined;
 const progress=summary.knownProgress&&num(need)>0?Math.min(100,Math.round(100*summary.newTotal/need)):null;
 const earliest=[...records.schedules].sort((a,b)=>-byDate(a,b)).find(x=>x.date>=today&&x.status==="agendado");
 const currentMonth=scheduleMonth||earliest?.date?.slice(0,7)||today.slice(0,7);
 const selectMonth=x=>setScheduleMonth(x||today.slice(0,7));
 const [liveMessage,setLiveMessage]=useState("");
 const load=async()=>{setLoading(true);setLoadError("");try{const result=await reqRef.current();if(!result||!result.records)throw new Error("Resposta inválida.");const shaped=Object.fromEntries(Object.keys(EMPTY).map(k=>[k,Array.isArray(result.records[k])?result.records[k]:[]]));setRecords(shaped);}catch{setLoadError("Não foi possível carregar os dados de prospecção.");}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const open=(kind,record)=>{if(!canWrite)return;setSavedError("");setDialog({kind,record:record||defaultRecord(kind)});};
 const persist=async(kind,record)=>{
  setBusy(true);setSavedError("");setLiveMessage("");
  try{
   const data=await reqRef.current({action:"upsert",kind,record});
   if(!data?.record?.id)throw new Error("O servidor não confirmou o salvamento.");
   setRecords(prev=>({...prev,[kind]:[...prev[kind].filter(x=>x.id!==data.record.id),data.record]}));
   setDialog(null);
   setLiveMessage("Alteração salva.");
   return true;
  }catch(e){setSavedError(plain(e?.message)||"Não foi possível salvar. Tente novamente.");return false;}
  finally{setBusy(false);}
 };
 const remove=async (kind,id)=>{
  if(!canWrite||!id||!window.confirm("Excluir este registro?"))return;
  setBusy(true);setSavedError("");
  try{const r=await reqRef.current({action:"delete",kind,id});if(!r?.ok)throw new Error();setRecords(prev=>({...prev,[kind]:prev[kind].filter(x=>x.id!==id)}));setDialog(null);setLiveMessage("Registro excluído.");}catch{setSavedError("Não foi possível excluir.");}finally{setBusy(false);}
 };
 const mainAction=tab==="overview"?"leads":tab;
 const contacts=records.leads.filter(x=>x.date===today&&!["fechado","sem_interesse"].includes(x.stage));
 const filtered=records.leads.filter(x=>(!filters.niche||filters.niche===x.niche)&&(!filters.product||filters.product===x.product)&&(!filters.stage||filters.stage===(STAGES[x.stage]?x.stage:"a_contatar")));
 const productOpts=[...new Set([...records.products.map(x=>x.name),...records.leads.map(x=>x.product),...records.schedules.map(x=>x.product)].filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 const nicheOpts=[...new Set(records.leads.map(x=>x.niche).filter(Boolean))].sort((a,b)=>a.localeCompare(b,"pt-BR"));
 let content=null;
 if(tab==="overview")content=<>
   <div className="pr-kpi-grid">
    <div className="pr-kpi pr-goal"><div className="pr-kpi-label"><Target size={16}/> Meta da semana</div><strong>{summary.goal?knownGoal(summary,need):"—"}</strong><small>{summary.goal?`${formatDate(summary.goal.from)} a ${formatDate(summary.goal.to)}`:"Nenhuma meta cadastrada"}</small>
    {progress!==null?<progress aria-label="Progresso da meta" max={100} value={progress}/>:null}
    {summary.goal?<small>{pretty(summary.leadCount)} leads · {pretty(summary.newFollowers)} novos seguidores{!summary.fullProgress&&summary.knownProgress?" · parcial":""}{!summary.activeGoal?" · período de referência":""}</small>:null}
    {canWrite?<button className="pr-link pr-tiny" onClick={()=>open("goals",summary.goal)}>{summary.goal?"Editar meta":"Definir meta"}</button>:null}
    </div>
    <Kpi icon={Users} title="Seguidores" value={summary.followerRow?.followers??summary.baseline?.followers} note={summary.followerRow?"Em "+formatDate(summary.followerRow.date):summary.baseline?"Baseline · "+formatDate(summary.baseline.date):"Sem medições"}/>
    <Kpi icon={TrendingUp} title="Views" value={summary.daily?.views??summary.baseline?.views30} note={num(summary.daily?.views)!==null?"Hoje":num(summary.baseline?.views30)!==null?"Baseline · últimos 30 dias":"Sem medições"}/>
    <Kpi icon={MessageCircle} title="DMs enviadas / respondidas" raw={`${pretty(summary.daily?.dmSent)} / ${pretty(summary.daily?.dmReplied)}`} note={dmWarning}/>
    <Kpi icon={Check} title="EU QUERO" value={summary.daily?.euQuero} note="Hoje · registros em Métricas"/>
    <Kpi icon={Users} title="Leads novos" value={summary.daily?.leads} note="Hoje · registros em Métricas"/>
   </div>
   <div className="pr-charts"><PostChart posts={records.posts} baseline={summary.baseline}/><MetricChart metrics={records.metrics} baseline={summary.baseline}/></div>
   <Card title="Próximos contatos do dia" sub={formatDate(today)}><Rows empty="Sem contatos agendados para hoje." records={contacts} render={r=><><div><strong>{r.name}</strong><small>{r.nextAction||"Sem próxima ação descrita"}</small></div><Pill tone={tone(r.stage)}>{stageName(r.stage)}</Pill>{canWrite?<button className="pr-button" onClick={()=>open("leads",r)}>Abrir</button>:null}</>}/></Card>
 </>;
 if(tab==="leads")content=<>
  <div className="pr-callout"><MessageCircle size={17}/><div>{dmWarning} Se houver recusa, responda uma vez; se insistir, agradeça e pare. Nenhuma DM é enviada por aqui.</div></div>
  <div className="pr-filter" aria-label="Filtros do funil"><ListFilter size={19}/>
  {[["niche","Nicho",Object.fromEntries(nicheOpts.map(x=>[x,x]))],["product","Produto",Object.fromEntries(productOpts.map(x=>[x,x]))],["stage","Estágio",STAGES]].map(([k,label,options])=><label key={k}>{label}<select value={filters[k]} onChange={e=>setFilters(f=>({...f,[k]:e.target.value}))}><option value="">Todos</option>{Object.entries(options).map(([id,v])=><option key={id} value={id}>{v}</option>)}</select></label>)}</div>
  <div className="pr-kanban" aria-label="Colunas do funil">{(filters.stage?[[filters.stage,stageName(filters.stage)]]:Object.entries(STAGES)).map(([key,label])=>{
   const leads=filtered.filter(x=>(STAGES[x.stage]?x.stage:"a_contatar")===key);
   return <section className="pr-stage" key={key} data-tone={tone(key)}><header><h3>{label}</h3><span>{leads.length}</span></header>{leads.length?leads.map(r=><article className="pr-lead" key={r.id}>
    <strong>{r.name}</strong>{handle(r.instagram)?<TextLink value={"https://www.instagram.com/"+handle(r.instagram)+"/"} label={"@"+handle(r.instagram)}/>:null}
    <div className="pr-badges">{r.niche?<Pill tone={nicheTone(r.niche)}>{r.niche}</Pill>:null}{r.product?<Pill>{r.product}</Pill>:null}</div>
    {r.date?<small>{formatDate(r.date)}{r.nextAction?" · "+r.nextAction:""}</small>:r.nextAction?<small>{r.nextAction}</small>:null}
    {r.notes?<p>{r.notes}</p>:null}{canWrite?<div className="pr-lead-actions">
     <button className="pr-button" onClick={()=>open("leads",r)}>Editar</button>
     <label className="pr-sr" htmlFor={`pr-move-${r.id}`}>{`Mover ${r.name} para`}</label><select id={`pr-move-${r.id}`} disabled={busy} value={key} onChange={e=>{
      const stage=e.target.value;if(key==="sem_interesse"&&!window.confirm("Este contato recusou. Confirma reabrir o registro sem enviar mensagem?"))return;
      persist("leads",{...r,stage});
     }}>{Object.entries(STAGES).map(([id,v])=><option value={id} key={id}>{v}</option>)}</select>
    </div>:null}</article>):<p className="pr-col-empty">Nenhum lead</p>}</section>;
  })}</div>
 </>;
 if(tab==="posts")content=<>
  <PostChart posts={records.posts} baseline={summary.baseline}/>
  <Card title="Publicações registradas" sub="Somente vídeos originais. Dados aproximados são identificados."><Rows records={[...records.posts].sort(byDate)} empty="Nenhum post cadastrado." render={r=><><div><strong>{r.title}</strong><small>{formatDate(r.date)} · {pretty(r.views)} Views · {pretty(r.likes)} curtidas · {pretty(r.comments)} comentários</small></div>{r.approx?<Pill tone="yellow">Aproximado</Pill>:null}<TextLink value={r.url} label="Instagram"/>{canWrite?<button className="pr-button" onClick={()=>open("posts",r)}>Editar</button>:null}</>}/></Card>
 </>;
 if(tab==="schedules"){
  const rows=[...records.schedules].filter(x=>x.date?.startsWith(currentMonth)).sort((a,b)=>-byDate(a,b));
  content=<><div className="pr-callout"><CalendarDays size={17}/><div>Até um post de feed por dia (inclui Reels). Um nicho e um idioma por sequência. Marcar para cancelar não altera o Instagram.</div></div>
   <div className="pr-filter"><label>Mês<select aria-label="Mês do agendamento" value={currentMonth} onChange={e=>selectMonth(e.target.value)}>{[...new Set([currentMonth,today.slice(0,7),...records.schedules.map(x=>x.date?.slice(0,7)).filter(Boolean)])].sort().map(m=><option value={m} key={m}>{m.split("-").reverse().join("/")}</option>)}</select></label><label>Ir para outro mês<input type="month" aria-label="Ir para outro mês" value={currentMonth} onChange={e=>selectMonth(e.target.value)}/></label><div className="pr-toggle"><button aria-pressed={view==="calendar"} className="pr-button" onClick={()=>setView("calendar")}>Calendário</button><button aria-pressed={view==="list"} className="pr-button" onClick={()=>setView("list")}>Lista</button></div></div>
   {view==="calendar"?<Calendar month={currentMonth} rows={rows} dates={dateCounts} onOpen={r=>open("schedules",r)} canWrite={canWrite}/>:null}
   <Card title="Agendamentos" sub="Em horário de Brasília.">
    <Rows records={rows} empty="Nenhum agendamento para esse mês." render={r=><><div><strong>{r.title||r.product||r.niche||"Publicação"}</strong><small>{formatDate(r.date)} {r.time||""} · {formats[r.format]||r.format||"Formato não informado"}{r.niche?" · "+r.niche:""}</small>{r.caption?<p>{r.caption}</p>:null}</div><Pill tone={tone(r.status)}>{scheduleStates[r.status]||r.status||"—"}</Pill>{dateCounts.has(r.date)&&["feed","reel"].includes(r.format)&&["agendado","publicado","cancelar_no_app"].includes(r.status)?<Pill tone="red">Conflito: mais de um post no dia</Pill>:null}{canWrite?<button className="pr-button" onClick={()=>open("schedules",r)}>Editar</button>:null}</>}/>
   </Card></>;
 }
 if(tab==="tasks")content=<Card title="Registro do Instagram" sub="Atividades da mais recente para a mais antiga."><Rows records={[...records.tasks].sort(byDate)} empty="Nada foi registrado ainda." render={r=><><div><strong>{taskTypes[r.type]||r.type||"Atividade"}</strong><small>{formatDate(r.date)} {r.time||""}</small><p>{r.description}</p></div><Pill tone={tone(r.status)}>{taskStates[r.status]||r.status||"—"}</Pill><TextLink value={r.url} label="Abrir link"/>{canWrite?<button className="pr-button" onClick={()=>open("tasks",r)}>Editar</button>:null}</>}/></Card>;
 if(tab==="scripts")content=<><div className="pr-cards-list">{records.scripts.length?records.scripts.map(r=><Card key={r.id} title={r.title||r.niche||"Script"} sub={r.niche}><p className="pr-script">{r.message}</p><div className="pr-inline"><button className="pr-button" onClick={async()=>{try{await navigator.clipboard.writeText(r.message||"");setCopy(r.id);setLiveMessage("Mensagem copiada.");}catch{setSavedError("Não foi possível copiar automaticamente. Selecione o texto e copie.");}}}><Copy size={15}/>{copy===r.id?"Copiado":"Copiar"}</button>{canWrite?<button className="pr-button" onClick={()=>open("scripts",r)}>Editar</button>:null}</div></Card>):<Empty>Nenhum script cadastrado.</Empty>}</div>
 {records.products.length?<Card title="Produtos e condições cadastradas" sub="Use os valores registrados. Não use a promoção encerrada."><Rows records={records.products} render={r=><><div><strong>{r.name}</strong>{r.price!==undefined&&r.price!==null&&r.price!==""?<small>{typeof r.price==="number"?"R$ "+pretty(r.price):r.price}</small>:null}{Array.isArray(r.benefits)?<p>{r.benefits.join(" · ")}</p>:r.benefits?<p>{r.benefits}</p>:null}</div><TextLink value={r.url} label="Ver produto"/></>}/></Card>:null}
 </>;
 if(tab==="sprint")content=<Card title="Calendário do sprint" sub="As atividades são organizadas por dia."><Rows records={[...records.sprint].sort((a,b)=>-byDate(a,b))} empty="Nenhuma atividade do sprint cadastrada." render={r=><><div><strong>{r.title}</strong><small>{formatDate(r.date)}</small>{r.notes?<p>{r.notes}</p>:null}</div>{canWrite?<label className="pr-check"><input type="checkbox" checked={!!r.done} disabled={busy} onChange={e=>persist("sprint",{...r,done:e.target.checked})}/> Feito</label>:<Pill tone={r.done?"green":"neutral"}>{r.done?"Feito":"Pendente"}</Pill>}{canWrite?<button className="pr-button" onClick={()=>open("sprint",r)}>Editar</button>:null}</>}/></Card>;
 if(tab==="metrics")content=<>
  <MetricChart metrics={records.metrics} baseline={summary.baseline}/>
  <Card title="Medições diárias" sub="Campos sem registro aparecem como traço. As Views são as do dia; a baseline de 30 dias é mostrada à parte."><Rows records={[...records.metrics].sort(byDate)} empty="Nenhuma medição diária cadastrada." render={r=><><div><strong>{formatDate(r.date)}</strong><small>{pretty(r.followers)} seguidores · {pretty(r.views)} Views · {pretty(r.comments)} comentários</small><small>{pretty(r.dmSent)}/{pretty(r.dmReplied)} DMs · {pretty(r.euQuero)} EU QUERO · {pretty(r.leads)} leads</small></div>{num(r.dmSent)>10?<Pill tone="yellow">Acima da faixa diária de DMs</Pill>:null}{canWrite?<button className="pr-button" onClick={()=>open("metrics",r)}>Editar</button>:null}</>}/></Card>
 </>;
 return <div className="pr-shell" data-testid="prospecting-panel">
  <aside className="pr-sidebar"><div className="pr-brand"><img src="/brands/logo-atrstudio-oficial.png" alt="ATR Studio"/><span>ATR SAAS PRO</span></div>
   <nav aria-label="Navegação da prospecção">{SECTIONS.map(([id,label,Icon])=><button key={id} className="pr-nav-item" aria-current={tab===id?"page":undefined} onClick={()=>{setTab(id);setSavedError("");}}><Icon size={19}/><span>{label}</span></button>)}</nav>
   <div className="pr-sidebar-foot"><Instagram size={17}/><div><strong>@atrstudioof</strong><small>Prospecção comercial</small></div></div>
  </aside>
  <main className="pr-main">
   <header className="pr-pagehead"><div><p className="pr-kicker">ATR STUDIO / COMERCIAL</p><h1>Painel de Prospecção</h1><p>{SECTIONS.find(s=>s[0]===tab)?.[1]}</p></div><div className="pr-inline pr-head-actions">{canWrite&&!loading&&!loadError&&<button className="pr-primary" onClick={()=>open(mainAction)}><Plus size={17}/>{actionLabel(mainAction)}</button>}<button className="pr-icon" onClick={load} disabled={loading||busy} aria-label="Atualizar painel"><RefreshCw size={18}/></button></div></header>
   <div className="pr-sr" role="status">{liveMessage}</div>
   {loading?<Empty>Carregando a prospecção…</Empty>:loadError?<div className="pr-error" role="alert">{loadError} <button className="pr-button" onClick={load}>Tentar novamente</button></div>:<div className="pr-content">{savedError&&!dialog?<div className="pr-error" role="alert">{savedError}</div>:null}{content}</div>}
  </main>
  {dialog?<Editor key={dialog.kind+":"+(dialog.record.id||"new")} dialog={dialog} productOpts={productOpts} records={records} busy={busy} error={savedError} close={()=>{if(!busy){setDialog(null);setSavedError("");}}} onSave={persist} onDelete={remove}/>:null}
 </div>;
}
function actionLabel(kind){return ({leads:"Novo lead",posts:"Registrar post",schedules:"Novo agendamento",tasks:"Registrar atividade",scripts:"Novo script",sprint:"Nova atividade",metrics:"Registrar métrica"})[kind]||"Adicionar";}
function knownGoal(s,need){return `${s.knownProgress?pretty(s.newTotal):"—"} / ${pretty(need)}`;}
const Empty=({children})=><p className="pr-empty">{children}</p>;
function Kpi({icon:Icon,title,value,note,raw}){return <div className="pr-kpi"><div className="pr-kpi-label"><Icon size={16}/> {title}</div><strong>{raw??pretty(value)}</strong><small>{note}</small></div>;}
function Card({title,sub,children}){return <section className="pr-card" aria-label={title}><header><h2>{title}</h2>{sub?<p>{sub}</p>:null}</header>{children}</section>;}
function Rows({records,render,empty}){return records.length?<ul className="pr-rows">{records.map(r=><li key={r.id}>{render(r)}</li>)}</ul>:<Empty>{empty}</Empty>;}
function PostChart({posts,baseline}){
 const data=[...posts].sort((a,b)=>-byDate(a,b)).filter(p=>num(p.views)!==null).slice(-12);
 const baselineNote=[num(baseline?.olderReelViewsMin)!==null&&num(baseline?.olderReelViewsMax)!==null?`Reels antigos: ${pretty(baseline.olderReelViewsMin)}–${pretty(baseline.olderReelViewsMax)} plays.`:null,num(baseline?.reelViewsMin)!==null&&num(baseline?.reelViewsMax)!==null?`Reels recentes: ${pretty(baseline.reelViewsMin)}–${pretty(baseline.reelViewsMax)} Views.`:null].filter(Boolean).join(" ")||(baseline?.date?`Referência inicial: ${formatDate(baseline.date)}.`:"");
 return <Card title="Desempenho dos posts" sub={baselineNote||"Views, curtidas e comentários das publicações registradas."}>{data.length?<><div className="pr-graph"><ResponsiveContainer width="100%" height="100%">
 <BarChart data={data} margin={{left:0,right:12,bottom:0,top:9}}><CartesianGrid strokeDasharray="3 4" vertical={false} stroke="#25322a"/><XAxis dataKey="title" tick={false} axisLine={false}/><YAxis tickFormatter={compact} tick={{fill:"#aab6ac",fontSize:11}} width={40} allowDecimals={false} axisLine={false} tickLine={false}/>
 <Tooltip content={({active,payload})=>{const r=active&&payload?.[0]?.payload;return r?<div className="pr-tooltip"><strong>{r.title}</strong><div>Views: {r.approx?"≈ ":""}{pretty(r.views)}</div><div>Curtidas: {pretty(r.likes)}</div><div>Comentários: {pretty(r.comments)}</div></div>:null;}} cursor={{fill:"#23362a"}}/><Bar dataKey="views" name="Views" fill="#57dd79" radius={[6,6,0,0]} maxBarSize={42} isAnimationActive={false}/></BarChart></ResponsiveContainer></div><details className="pr-details"><summary>Ver valores</summary><Rows records={data} render={r=><><strong>{r.title}</strong><span>{r.approx?"≈ ":""}{pretty(r.views)} Views · {pretty(r.likes)} curtidas · {pretty(r.comments)} comentários</span></>}/></details></>:<Empty>Nenhum post com Views registradas.</Empty>}</Card>;
}
function MetricChart({metrics,baseline}){
 const points=[...metrics].sort((a,b)=>-byDate(a,b)).filter(r=>r.date).slice(-30);
 const acc=baseline&&num(baseline.followers)!==null&&baseline.date&&!points.some(x=>x.date===baseline.date)?[{date:baseline.date,followers:baseline.followers,id:"baseline-plot",baseline:true},...points].sort((a,b)=>-byDate(a,b)):points;
 const has=acc.some(x=>num(x.followers)!==null||num(x.views)!==null);
 return <Card title="Evolução diária" sub={baseline?.date?`Seguidores à esquerda e Views do dia à direita. Baseline de ${formatDate(baseline.date)}: ${pretty(baseline.followers)} seguidores · ${pretty(baseline.views30)} Views em 30 dias.`:"Seguidores à esquerda e Views do dia à direita."}>{has?<div className="pr-graph"><ResponsiveContainer width="100%" height="100%">
 <LineChart data={acc} margin={{left:0,right:0,top:9,bottom:0}}><CartesianGrid vertical={false} stroke="#25322a" strokeDasharray="3 4"/><XAxis dataKey="date" tickFormatter={x=>formatDate(x).slice(0,5)} minTickGap={17} tick={{fill:"#aab6ac",fontSize:11}} axisLine={false} tickLine={false}/><YAxis yAxisId="followers" width={38} allowDecimals={false} tickFormatter={compact} tick={{fill:"#aab6ac",fontSize:11}} axisLine={false} tickLine={false}/><YAxis yAxisId="views" width={38} orientation="right" allowDecimals={false} tickFormatter={compact} tick={{fill:"#aab6ac",fontSize:11}} axisLine={false} tickLine={false}/><Tooltip labelFormatter={formatDate} contentStyle={{background:"#101713",border:"1px solid #31483a",borderRadius:8}} formatter={(v,n)=>[pretty(v),n]}/><Legend iconSize={9}/><Line yAxisId="followers" type="linear" stroke="#57dd79" strokeWidth={2} name="Seguidores" dataKey="followers" connectNulls={false} isAnimationActive={false}/><Line yAxisId="views" type="linear" stroke="#b3dfa0" strokeDasharray="5 3" strokeWidth={2} name="Views" dataKey="views" connectNulls={false} isAnimationActive={false}/></LineChart>
 </ResponsiveContainer></div>:<Empty>Sem medições diárias de seguidores ou Views.</Empty>}</Card>;
}
function Calendar({month,rows,dates,onOpen,canWrite}){
 const [y,m]=String(month).split("-").map(Number); if(!y||!m)return null;
 const begin=new Date(Date.UTC(y,m-1,1)).getUTCDay();
 const end=new Date(Date.UTC(y,m,0)).getUTCDate();
 return <Card title="Calendário editorial"><div className="pr-calendar" role="list" aria-label="Dias do mês">
 {["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map(d=><span className="pr-weekday" key={d}>{d}</span>)}
 {Array.from({length:begin},(_,i)=><span className="pr-calendar-offset" aria-hidden="true" key={`before-${i}`}/>)}
 {Array.from({length:end},(_,i)=>{const d=i+1,k=`${month}-${String(d).padStart(2,"0")}`,r=rows.filter(o=>o.date===k);return <div role="listitem" className="pr-day" key={k} data-conflict={dates.has(k)||undefined}><strong>{d}</strong>{dates.has(k)?<Pill tone="red">Conflito</Pill>:null}{r.map(x=>canWrite?<button key={x.id} className="pr-day-entry" onClick={()=>onOpen(x)}><small>{x.time}</small>{x.title||x.product||"Post"}</button>:<span className="pr-day-entry" key={x.id}>{x.time} {x.title||x.product||"Post"}</span>)}</div>;})}
 </div></Card>;
}
function Editor({dialog,productOpts,records,busy,error,close,onSave,onDelete}){
 const {kind,record}=dialog;
 const [values,setValues]=useState(record),[issue,setIssue]=useState("");
 const edit=!!record.id;
 const specs=definitions[kind]||[];
 const ref=useRef(null);
 const titleRef=useRef(null);
 useEffect(()=>{const d=ref.current;d?.showModal();titleRef.current?.focus();return()=>{d?.close();};},[]);
 const change=(key,value)=>{setIssue("");setValues(x=>({...x,[key]:value}));};
 const isConflict=kind==="schedules"&&values.date&&["feed","reel"].includes(values.format)&&["agendado","publicado","cancelar_no_app"].includes(values.status)&&records.schedules.some(x=>x.id!==record.id&&x.date===values.date&&["feed","reel"].includes(x.format)&&["agendado","publicado","cancelar_no_app"].includes(x.status));
 function submit(e){
  e.preventDefault();if(busy)return;
  const draft={...record,...values};
  for(const [key,label,type,required] of specs){
   const raw=draft[key];
   if(type==="number"){if(raw===""||raw===undefined||raw===null){if(required){setIssue("Informe "+label.toLowerCase()+".");return;}delete draft[key];}else{const v=Number(raw);if(!Number.isSafeInteger(v)||v<0||(kind==="goals"&&v<1)){setIssue("Revise "+label.toLowerCase()+".");return;}draft[key]=v;}}
   else if(type==="checkbox")draft[key]=!!raw;
   else{
    if(typeof raw==="string")draft[key]=raw.trim();
    if(required&&!draft[key]){setIssue("Informe "+label.toLowerCase()+".");return;}
    if(type==="url"&&draft[key]&&!safeLink(draft[key])){setIssue("Use um link iniciando com https://.");return;}
    if(type==="handle"&&draft[key]){const h=handle(draft[key]);if(!h){setIssue("Use um perfil válido do Instagram, por exemplo @nome.");return;}draft[key]=h;}
   }
  }
  if(kind==="metrics"){
   if(!specs.slice(1).some(([k])=>num(draft[k])!==null)){setIssue("Preencha pelo menos uma medição.");return;}
   const match=records.metrics.find(r=>r.date===draft.date&&r.id!==draft.id);
   if(match){setIssue("Já existe uma medição nesta data. Abra o registro daquele dia para corrigir.");return;}
  }
  if(kind==="goals"&&draft.from>draft.to){setIssue("A data final deve ser igual ou posterior à inicial.");return;}
  if(kind==="leads"&&draft.instagram&&records.leads.some(r=>r.id!==draft.id&&handle(r.instagram)?.toLowerCase()===draft.instagram.toLowerCase())){setIssue("Já existe um lead com este perfil. Edite o registro para não repetir o contato.");return;}
  draft.id=record.id||(kind==="metrics"?`metric-${draft.date}`:crypto.randomUUID());
  onSave(kind,draft);
 }
 return <dialog ref={ref} className="pr-dialog" aria-label={`${edit?"Editar":"Adicionar"} ${kinds[kind]}`} onCancel={e=>{e.preventDefault();close();}}><form onSubmit={submit}>
 <header className="pr-dialog-head"><h2 tabIndex={-1} ref={titleRef}>{edit?"Editar":"Adicionar"} {kinds[kind]}</h2><button type="button" className="pr-icon" aria-label="Fechar formulário" onClick={close}><X size={19}/></button></header>
 <div className="pr-form-fields">{specs.map(([key,label,type,required,options])=><label key={key} className={type==="textarea"?"pr-field pr-wide":type==="checkbox"?"pr-field pr-check":"pr-field"}>
  {type==="checkbox"?<><input type="checkbox" checked={!!values[key]} onChange={e=>change(key,e.target.checked)}/>{label}</>:<><span>{label}{required?" *":""}</span>{
   type==="select"?<select required={!!required} value={values[key]??""} onChange={e=>change(key,e.target.value)}><option value="">Selecione</option>{Object.entries(options).map(([k,v])=><option value={k} key={k}>{v}</option>)}</select>:
   type==="textarea"?<textarea required={!!required} rows={kind==="scripts"?7:4} value={values[key]??""} onChange={e=>change(key,e.target.value)} maxLength={8000}/>:
   <input required={!!required} type={type==="product"||type==="handle"?"text":type} list={type==="product"?"pr-products":undefined} min={type==="number"?(kind==="goals"?1:0):undefined} step={type==="number"?1:undefined} placeholder={type==="handle"?"@perfil":undefined} value={values[key]??""} onChange={e=>change(key,e.target.value)}/>
  }</>}
 </label>)}</div>
 <datalist id="pr-products">{productOpts.map(p=><option key={p} value={p}/>)}</datalist>
 {isConflict?<div className="pr-callout" role="alert">Conflito: já existe um post de feed ou Reel ativo para esse dia.</div>:null}
 {kind==="metrics"&&Number(values.dmSent)>10?<div className="pr-callout">{dmWarning}</div>:null}
 {issue||error?<div className="pr-error" role="alert">{issue||error}</div>:null}
 <footer className="pr-dialog-foot">{edit?<button type="button" className="pr-danger" disabled={busy} onClick={()=>onDelete(kind,record.id)}>Excluir</button>:null}<span/><button type="button" className="pr-button" onClick={close} disabled={busy}>Cancelar</button><button type="submit" className="pr-primary" disabled={busy}>{busy?"Salvando…":"Salvar"}</button></footer></form></dialog>;
}
