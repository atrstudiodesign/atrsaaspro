import {useMemo} from "react";
import {Link,useOutletContext} from "react-router-dom";
import {ArrowUpRight,CalendarDays,CheckCircle2,CircleDollarSign,Target,Users,Wallet} from "lucide-react";
import {Area,AreaChart,ResponsiveContainer,Tooltip,XAxis,YAxis,Pie,PieChart,Cell} from "recharts";
import {referenceHomeModel,referenceMenu} from "./reference-home-model.mjs";
import {moduleTone} from "./linear-theme.mjs";
const num=v=>Number.isFinite(v)?new Intl.NumberFormat("pt-BR").format(v):"—";
const money=v=>Number.isFinite(v)?new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",maximumFractionDigits:2}).format(v):"—";
const colors=["#5B8CFF","#2DD4BF","#F472B6","#FB923C","#A78BFA","#94A3B8"];
const date=x=>x?.slice(0,10).split("-").reverse().join("/")||"Sem prazo";
const Empty=({children="Sem dados confirmados"})=><p className="ref-empty">{children}</p>;
function Kpi({Icon,color,title,value,foot,series}){
 return <article className="ref-kpi" style={{"--c":color}}><header><span><Icon size={13}/></span>{title}</header><strong>{value}</strong><p>{foot}</p>{series?.some(d=>d.paid>0)&&<div className="ref-spark" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series}><Area dataKey="paid" stroke={color} fill={color} fillOpacity={.1} strokeWidth={1.5} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>}</article>
}
const Pane=({title,sub,action,children})=><section className="ref-card"><header><div><h2>{title}</h2>{sub&&<small>{sub}</small>}</div>{action}</header>{children}</section>;
export default function ReferenceHome({user,sources,today,days,setDays,reload,allowed,lastOperationalAt}){
 const model=useMemo(()=>referenceHomeModel(sources,today,days),[sources,today,days]);
 const groups=useOutletContext()||[];
 const modules=referenceMenu(groups).flatMap(g=>g.items).filter(x=>x.id!=="dashboard");
 const name=String(user?.name||"").trim().split(" ")[0]||"";
 const delta=model.paid!=null&&model.priorPaid>0?100*(model.paid-model.priorPaid)/model.priorPaid:null;
 const originTotal=model.origin?.reduce((a,b)=>a+b.value,0)??null;
 const tasks=allowed("tasks.read"),crm=allowed("crm.read"),finance=allowed("finance.read"),clients=allowed("clients.read"),projects=allowed("projects.read");
 const link=(to,text)=><Link to={to} className="ref-link">{text}<ArrowUpRight size={13}/></Link>;
 return <section className="atr-reference-home" aria-label="Dashboard operacional">
  <header className="ref-hero"><div><div className="ref-module-tag"><i/> Plataforma</div><h1>Bom dia{name?", "+name:""}</h1><p>Resumo do dia: prioridades, carteira e desempenho da empresa ativa.</p><div className="ref-hero-meta"><span>{lastOperationalAt?"Atualizado "+new Date(lastOperationalAt).toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"}):"Consultando fontes"}</span>{tasks&&model.overdue!==null&&<Link to="/app/tarefas" className={model.overdue?"ref-bad":""}>{model.overdue} tarefas atrasadas</Link>}</div></div><div className="ref-period"><div role="group" aria-label="Período do resumo">{[7,14,30].map(d=><button type="button" key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{d} dias</button>)}</div><button className="ref-refresh" type="button" onClick={reload}>Atualizar</button></div></header>
  <div className="ref-kpis">{finance&&<Kpi Icon={CircleDollarSign} color="#34D399" title="Recebíveis liquidados" value={money(model.paid)} foot={delta==null?"Financeiro · pelo vencimento":(delta>=0?"+":"")+delta.toFixed(1).replace(".",",")+"% vs. período anterior · vencimento"} series={model.financeSeries}/>}
  {clients&&<Kpi Icon={Users} color="#2DD4BF" title="Clientes cadastrados" value={num(model.clients)} foot="Carteira da empresa ativa"/>}
  {crm&&<Kpi Icon={Target} color="#5B8CFF" title="Oportunidades abertas" value={num(model.open)} foot="CRM · etapas abertas"/>}
  {tasks&&<Kpi Icon={CheckCircle2} color="#A78BFA" title="Tarefas de hoje" value={num(model.taskToday)} foot={model.overdue===null?"Sem contagem confirmada":num(model.overdue)+" em atraso"}/>}</div>
  <div className="ref-insights">
   {finance&&<Pane title="Recebíveis dos próximos 7 dias" sub="Lançamentos em aberto · não é receita recebida" action={link("/app/financeiro","Detalhes")}><div className="ref-ring-row"><div className="ref-ring"><Wallet size={30}/></div><div><strong className="ref-big">{money(model.pending)}</strong><p>{model.pendingCount===null?"Fonte não confirmada":num(model.pendingCount)+" contas com vencimento no período"}</p></div></div></Pane>}
   {crm&&<Pane title="De onde vêm os leads" sub="Origem informada no cadastro" action={link("/app/crm","CRM")}><div className="ref-ring-row">{model.origin?.filter(x=>x.value>0).length>=3&&<div className="ref-ring"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={model.origin} nameKey="label" dataKey="value" innerRadius={29} outerRadius={39} isAnimationActive={false} stroke="none">{model.origin.map((x,i)=><Cell key={x.label} fill={colors[i%colors.length]}/>)}</Pie></PieChart></ResponsiveContainer><strong>{num(originTotal)}</strong></div>}<ul className="ref-legend">{model.origin?.slice(0,5).map((x,i)=><li key={x.label}><i style={{background:colors[i%colors.length]}}/><span>{x.label}</span><b>{num(x.value)}</b></li>)}</ul>{!model.origin?.length&&<Empty>{model.origin?"Nenhum lead cadastrado":"Origem indisponível"}</Empty>}</div></Pane>}
   {tasks&&<Pane title="Hoje na agenda" sub="Tarefas com prazo de hoje" action={link("/app/agenda","Agenda")}><ul className="ref-timeline">{model.timeline?.map(t=><li key={t.id}><CalendarDays size={13}/><Link to="/app/tarefas" state={{dashboardSearch:t.title}}>{t.title}</Link><small>Hoje</small></li>)}</ul>{!model.timeline?.length&&<Empty>{model.timeline?"Sem tarefa com prazo hoje":"Tarefas indisponíveis"}</Empty>}</Pane>}
  </div>
  <div className="ref-grid2">
   {crm&&<Pane title="Pipeline comercial" sub="Oportunidades em aberto, por etapa" action={link("/app/crm","Abrir kanban")}><div className="ref-funnel">{model.stages?.map((s,i)=><div key={s.id} style={{"--c":colors[i]}}><span>{s.label}</span><div className="ref-funnel-track"><i style={{width:(model.open?100*s.count/model.open:0)+"%"}}/></div><b>{s.count}</b></div>)}</div>{!model.stages&&<Empty>Fonte comercial indisponível</Empty>}</Pane>}
   {finance&&<Pane title="Fluxo de recebíveis" sub="Liquidados por vencimento, não extrato bancário" action={link("/app/financeiro","Detalhes")}><div className="ref-chart">{model.financeSeries?<ResponsiveContainer width="100%" height="100%"><AreaChart data={model.financeSeries}><defs><linearGradient id="ref-finance-fill" x1="0" y1="0" x2="0" y2="1"><stop stopColor="#34D399" stopOpacity={.34}/><stop offset="1" stopColor="#34D399" stopOpacity={0}/></linearGradient></defs><XAxis dataKey="date" tickFormatter={d=>date(d).slice(0,5)} tick={{fontSize:10}} minTickGap={20} axisLine={false} tickLine={false}/><YAxis tick={{fontSize:10}} tickFormatter={num} width={40}/><Tooltip formatter={money} labelFormatter={date} contentStyle={{background:"#131417",border:"1px solid #333"}}/><Area dataKey="paid" name="Liquidados" stroke="#34D399" strokeWidth={2} fill="url(#ref-finance-fill)" isAnimationActive={false}/></AreaChart></ResponsiveContainer>:<Empty>Sem série de recebíveis confirmada</Empty>}</div></Pane>}
  </div>
  <div className="ref-modules-heading"><div><h2>Funcionalidades</h2><p>Abra o espaço de trabalho de cada módulo.</p></div><span>{modules.length} disponíveis</span></div>
  <div className="ref-modules">{modules.map(({id,to,label,icon:Icon})=><Link key={id} to={to} style={{"--c":moduleTone(id)}}><span><Icon size={19}/></span><b>{label}</b><ArrowUpRight size={13}/></Link>)}</div>
  {projects&&<Pane title="Projetos em andamento" sub="Carteira da empresa ativa" action={link("/app/projetos","Ver projetos")}>{model.projects?.slice(0,3).map(p=><div className="ref-project-row" key={p.id}><div><b>{p.name}</b><small>Prazo: {date(p.end_date)}</small></div><span>{p.status||"Sem status"}</span></div>)}{!model.projects?.length&&<Empty>{model.projects?"Nenhum projeto em aberto":"Projetos indisponíveis"}</Empty>}</Pane>}
 </section>
}
