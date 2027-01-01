import {useMemo} from "react";
import {Link,useOutletContext} from "react-router-dom";
import {ArrowUpRight,CalendarDays,CheckCircle2,CircleDollarSign,Target,Users,Wallet,ChevronRight,Headphones,LayoutDashboard} from "lucide-react";
import {Area,AreaChart,ResponsiveContainer,Pie,PieChart,Cell,BarChart,Bar,XAxis,YAxis,CartesianGrid,Tooltip,Legend} from "recharts";
import {moduleTone} from "./linear-theme.mjs";
import {referenceMenu,referenceHomeModel} from "./reference-home-model.mjs";
const num=v=>Number.isFinite(v)?new Intl.NumberFormat("pt-BR").format(v):"—";
const money=v=>Number.isFinite(v)?new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL",maximumFractionDigits:2}).format(v):"—";
const colors=["#5B8CFF","#2DD4BF","#F472B6","#FB923C","#A78BFA","#94A3B8"];
const Empty=({children="Sem dados confirmados"})=><p className="ref-empty">{children}</p>;
function Kpi({Icon,color,title,value,foot,series}){
 return <article className="ref-kpi" style={{"--c":color}}><header><span><Icon size={13}/></span>{title}</header><strong>{value}</strong><p>{foot}</p>{series?.some(d=>d.paid>0)&&<div className="ref-spark" aria-hidden="true"><ResponsiveContainer width="100%" height="100%"><AreaChart data={series}><Area dataKey="paid" stroke={color} fill={color} fillOpacity={.1} strokeWidth={1.5} isAnimationActive={false}/></AreaChart></ResponsiveContainer></div>}</article>
}
const Pane=({title,sub,action,children})=><section className="ref-card"><header><div><h2>{title}</h2>{sub&&<small>{sub}</small>}</div>{action}</header>{children}</section>;
export default function ReferenceHome({user,sources,today,days,setDays,reload,allowed,lastOperationalAt}){
 const groups=useOutletContext()||[];
 const tiles=referenceMenu(groups).filter(group=>group.label!=="Outras funcionalidades").flatMap(group=>group.items);
 const model=useMemo(()=>referenceHomeModel(sources,today,days),[sources,today,days]);
 const name=String(user?.name||"").trim().split(" ")[0]||"";
 const hour=Number(new Intl.DateTimeFormat("en-GB",{hour:"2-digit",hour12:false,timeZone:"America/Sao_Paulo"}).format(new Date()));
 const greeting=hour<12?"Bom dia":hour<18?"Boa tarde":"Boa noite";
 const delta=model.paid!=null&&model.priorPaid>0?100*(model.paid-model.priorPaid)/model.priorPaid:null;
 const originTotal=model.origin?.reduce((a,b)=>a+b.value,0)??null;
 const tasks=allowed("tasks.read"),crm=allowed("crm.read"),finance=allowed("finance.read"),clients=allowed("clients.read"),projects=allowed("projects.read"),support=allowed("support.read");
 const maxStage=Math.max(1,...(model.stages||[]).map(x=>x.count));
 const link=(to,text)=><Link to={to} className="ref-link">{text}<ArrowUpRight size={13}/></Link>;
 return <section className="atr-reference-home" aria-label="Dashboard operacional">
  <header className="ref-hero"><div><div className="ref-module-tag"><i/> Plataforma</div><h1>{greeting}{name?", "+name:""}</h1><p>Resumo do dia: prioridades, carteira e desempenho da empresa ativa.</p><div className="ref-hero-meta"><span>{lastOperationalAt?"Atualizado "+new Date(lastOperationalAt).toLocaleTimeString("pt-BR",{timeZone:"America/Sao_Paulo",hour:"2-digit",minute:"2-digit"}):"Consultando fontes"}</span>{tasks&&model.overdue!==null&&<Link to="/app/tarefas" className={model.overdue?"ref-bad":""}>{model.overdue} tarefas atrasadas</Link>}</div></div><div className="ref-period"><div role="group" aria-label="Período do resumo">{[7,14,30].map(d=><button type="button" key={d} aria-pressed={days===d} onClick={()=>setDays(d)}>{d} dias</button>)}</div><button className="ref-refresh" type="button" onClick={reload}>Atualizar</button></div></header>
  <div className="ref-kpis">{finance&&<Kpi Icon={CircleDollarSign} color="#34D399" title="Recebíveis liquidados" value={money(model.paid)} foot={delta==null?"Financeiro · pelo vencimento":(delta>=0?"+":"")+delta.toFixed(1).replace(".",",")+"% vs. período anterior · vencimento"} series={model.financeSeries}/>}
  {clients&&<Kpi Icon={Users} color="#2DD4BF" title="Clientes cadastrados" value={num(model.clients)} foot="Carteira da empresa ativa"/>}
  {crm&&<Kpi Icon={Target} color="#5B8CFF" title="Oportunidades abertas" value={num(model.open)} foot="CRM · etapas abertas"/>}
  {tasks&&<Kpi Icon={CheckCircle2} color="#A78BFA" title="Tarefas de hoje" value={num(model.taskToday)} foot={model.overdue===null?"Sem contagem confirmada":num(model.overdue)+" em atraso"}/>}</div>
  <div className="ref-insights">
   {finance&&<Pane title="Recebíveis dos próximos 7 dias" sub="Lançamentos em aberto · não é receita recebida" action={link("/app/financeiro","Detalhes")}><div className="ref-ring-row"><div className="ref-ring"><Wallet size={30}/></div><div><strong className="ref-big">{money(model.pending)}</strong><p>{model.pendingCount===null?"Fonte não confirmada":num(model.pendingCount)+" contas com vencimento no período"}</p></div></div></Pane>}
   {crm&&<Pane title="De onde vêm as oportunidades" sub="Origem informada no cadastro" action={link("/app/crm","CRM")}><div className="ref-ring-row">{model.origin?.some(x=>x.value>0)&&<div className="ref-ring"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={model.origin} nameKey="label" dataKey="value" innerRadius={29} outerRadius={39} isAnimationActive={false} stroke="none">{model.origin.map((x,i)=><Cell key={x.label} fill={colors[i%colors.length]}/>)}</Pie></PieChart></ResponsiveContainer><strong>{num(originTotal)}</strong></div>}<ul className="ref-legend">{model.origin?.slice(0,5).map((x,i)=><li key={x.label}><i style={{background:colors[i%colors.length]}}/><span>{x.label}</span><b>{num(x.value)}</b></li>)}</ul>{!model.origin?.length&&<Empty>{model.origin?"Nenhum lead cadastrado":"Origem indisponível"}</Empty>}</div></Pane>}
   {tasks&&<Pane title="Hoje na agenda" sub="Tarefas com prazo de hoje" action={link("/app/agenda","Agenda")}><ul className="ref-timeline">{model.timeline?.map(t=><li key={t.id}><CalendarDays size={13}/><Link to="/app/tarefas" state={{dashboardSearch:t.title}}>{t.title}</Link><small>Hoje</small></li>)}</ul>{!model.timeline?.length&&<Empty>{model.timeline?"Sem tarefa com prazo hoje":"Tarefas indisponíveis"}</Empty>}</Pane>}
  </div>
  <div className="ref-grid2">
   {crm&&<Pane title="Pipeline comercial" sub="Oportunidades abertas por etapa · CRM" action={link("/app/crm","Abrir CRM")}><div className="ref-funnel">{model.stages?.map((x,i)=><div key={x.id}><span>{x.label}</span><span className="ref-funnel-track"><i style={{"--c":colors[i%colors.length],width:(100*x.count/maxStage)+"%"}}/></span><b>{num(x.count)}</b></div>)}</div>{!model.stages&&<Empty>CRM indisponível</Empty>}</Pane>}
   {finance&&<Pane title="Fluxo de caixa · lançamentos" sub="Recebíveis e despesas liquidados pelo vencimento, não extrato bancário" action={link("/app/financeiro","Financeiro")}>{model.financeSeries?.some(x=>x.paid>0||x.expenses>0)?<div className="ref-chart" role="img" aria-label="Recebíveis e despesas liquidados por data de vencimento"><ResponsiveContainer width="100%" height="100%" minWidth={0}><BarChart data={model.financeSeries} margin={{left:-14,right:7,top:6,bottom:0}}><CartesianGrid stroke="rgba(255,255,255,.07)" vertical={false}/><XAxis dataKey="date" tickFormatter={d=>d.slice(5).split("-").reverse().join("/")} tick={{fontSize:10,fill:"#8A8F98"}} tickLine={false}/><YAxis tick={{fontSize:10,fill:"#8A8F98"}} tickLine={false}/><Tooltip formatter={money} contentStyle={{background:"#141518",border:"1px solid #ffffff20",borderRadius:6}}/><Legend iconSize={8} wrapperStyle={{fontSize:11}}/><Bar dataKey="paid" name="Recebíveis" fill="#34D399" radius={[3,3,0,0]} isAnimationActive={false}/><Bar dataKey="expenses" name="Despesas" fill="#F2555A" radius={[3,3,0,0]} isAnimationActive={false}/></BarChart></ResponsiveContainer></div>:<Empty>{model.financeSeries?"Nenhum lançamento liquidado no período":"Dados financeiros indisponíveis"}</Empty>}</Pane>}
  </div>
  {!!tiles.length&&<><div className="ref-modules-heading"><div><h2>Funcionalidades</h2><p>Cada módulo tem sua própria tela.</p></div>{link("/app?secao=aplicativos","Todos os módulos")}</div><div className="musi-tiles">{tiles.slice(0,10).map(item=>{const I=item.icon||LayoutDashboard;return <Link key={item.id} to={item.to} style={{"--c":moduleTone(item.id)}}><span><I size={19} aria-hidden="true"/></span><div><b>{item.label}</b><small>Abrir módulo</small></div><ChevronRight size={14} aria-hidden="true"/></Link>})}</div></>}
  <div className="ref-grid2" style={{marginTop:10}}>
   {projects&&<Pane title="Projetos em andamento" sub="Carteira atual" action={link("/app/projetos","Ver projetos")}>{model.projects?.slice(0,4).map(x=><div className="ref-project-row" key={x.id}><div><b>{x.name}</b><small>{x.end_date?"Prazo: "+String(x.end_date).slice(0,10):"Prazo não informado"}</small></div><small>{x.status||"Sem situação"}</small></div>)}{!model.projects?.length&&<Empty>{model.projects?"Nenhum projeto aberto":"Projetos indisponíveis"}</Empty>}</Pane>}
   {support&&<Pane title="Atendimento" sub="Chamados em aberto" action={link("/app/atendimento","Abrir atendimento")}>{model.tickets?.slice(0,4).map(x=><div className="ref-project-row" key={x.id}><Headphones size={15}/><b>{x.subject||"Chamado"}</b><small>{x.status||"Sem situação"}</small></div>)}{!model.tickets?.length&&<Empty>{model.tickets?"Nenhum chamado aberto":"Atendimento indisponível"}</Empty>}</Pane>}
  </div>
 </section>
}
