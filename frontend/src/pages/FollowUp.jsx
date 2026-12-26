import { useAuth } from "@/context/AuthContext";
import { activeAssignees, originLink, postServiceCandidates } from "@/features/follow-up/model.mjs";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Clock3, Target, FileSignature, Users, ClipboardCheck, RefreshCw, Plus, CheckCircle2, RotateCcw, Search } from "lucide-react";
import { toast } from "sonner";
import { http, brlFull, apiError } from "@/lib/api";
import { PageHeader, inputCls } from "@/components/ui-kit";

const day=v=>String(v||"").slice(0,10);
const ago=n=>{const d=new Date();d.setDate(d.getDate()-n);return d.toISOString().slice(0,10)};
const fmt=v=>v?new Date(day(v)+"T12:00:00").toLocaleDateString("pt-BR"):"—";
const emptyAction={kind:"contato",channel:"whatsapp",assignee:"",due_date:"",priority:"media",description:""};
const labels={contato:"Contato inicial",retorno:"Retorno comercial",negociacao:"Negociação",pos_venda:"Pós-venda",cobranca:"Conferir pendência",outro:"Outra ação"};
const sources=[["all","Todas as origens"],["hunter","Caçador ATR Studio"],["lead","Leads"],["opportunity","Oportunidades"],["proposal","Propostas"],["service_order","Ordens de serviço"]];
function Card({icon:Icon,label,value,detail}){return <div className="atr-module-kpi rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 font-display text-2xl font-bold">{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{detail}</p></div><Icon size={17} className="text-primary"/></div></div>}
export default function FollowUp(){
 const {user}=useAuth();
 return <FollowUpWorkspace key={user?.tenant_id} user={user}/>;
}
function FollowUpWorkspace({user}){
 const has=key=>user?.is_super_admin===true||user?.effective_permissions?.[key]===true;
 const canWrite=has("tasks.read")&&has("tasks.write"),canReadSupport=has("support.read"),canReadTasks=has("tasks.read");
 const canReadTeam=canWrite&&(user?.is_super_admin===true||["owner","admin"].includes(user?.role));
 const [data,setData]=useState(null),[busy,setBusy]=useState(""),[query,setQuery]=useState(""),[source,setSource]=useState("all"),[scope,setScope]=useState("all");
 const [selected,setSelected]=useState(null),[form,setForm]=useState(emptyAction);
 const loading=useRef({version:0});
 const load=useCallback(async()=>{
  const token=++loading.current.version;
  const endpoints=[["leads","/leads","leads",true],["opps","/opportunities","oportunidades",true],["proposals","/commercial/proposals","propostas",true],["orders","/commercial/service-orders","ordens de serviço",canReadSupport],["tasks","/tasks","tarefas",canReadTasks],["team","/team","equipe",canReadTeam]];
  const results=await Promise.allSettled(endpoints.map(([,url,,allowed])=>allowed?http.get(url):Promise.resolve(null)));
  const next={failed:[],available:{}};
  endpoints.forEach(([key,,label,allowed],i)=>{
   const result=results[i],payload=result.value?.data;
   const rows=key==="team"?payload?.members:payload;
   next[key]=allowed&&Array.isArray(rows)?rows:[];
   next.available[key]=allowed&&result.status==="fulfilled"&&Array.isArray(rows);
   if(allowed&&!next.available[key])next.failed.push(label);
  });
  if(loading.current.version===token)setData(next);
 },[canReadSupport,canReadTasks,canReadTeam]);
 useEffect(()=>{const guard=loading.current;load();return()=>{guard.version++;};},[load]);
 const m=useMemo(()=>{
  if(!data)return null;
  const today=day(new Date().toISOString()),d3=ago(3),d7=ago(7);
  const leads=data.leads.filter(x=>["novo","contato"].includes(String(x.status||"").toLowerCase())&&day(x.created_at)&&day(x.created_at)<=d3);
  const opps=data.opps.filter(x=>!["venda","perdido"].includes(String(x.stage||"").toLowerCase())&&x.expected_close&&day(x.expected_close)<today);
  const proposals=data.proposals.filter(x=>!["approved","signed","rejected","cancelled","canceled"].includes(String(x.status||"").toLowerCase())&&day(x.created_at)&&day(x.created_at)<=d3);
  const orders=postServiceCandidates(data.orders,ago(30),today);
  const rows=[
   ...leads.map(x=>({id:x.id,source:"lead",kind:"Lead",icon:Users,title:x.name||"Lead",detail:(x.company||"Sem empresa")+" · origem "+(x.source||"não informada"),date:x.created_at,to:"/app/crm",priority:day(x.created_at)<=d7?"P0":"P1"})),
   ...opps.map(x=>({id:x.id,source:"opportunity",hunter:Boolean(x.niche_data?.hunter_id),kind:x.niche_data?.hunter_id?"Oportunidade · Caçador":"Oportunidade",icon:Target,title:x.title||"Oportunidade",detail:(x.client||"Cliente")+" · "+brlFull(x.value),date:x.expected_close,to:"/app/crm",priority:"P0"})),
   ...proposals.map(x=>({id:x.id,source:"proposal",kind:"Proposta",icon:FileSignature,title:"#"+x.number+" "+x.title,detail:(x.client_name||"Cliente")+" · "+brlFull(x.total),date:x.created_at,to:"/app/propostas",priority:"P1"})),
   ...orders.map(x=>({id:x.id,source:"service_order",kind:"Pós-venda",icon:ClipboardCheck,title:(x.number?"OS #"+x.number+" · ":"")+x.title,detail:(x.client_name||"Cliente")+" · Conferir satisfação e próximos serviços",date:x.accepted_at||x.created_at,priority:"P1"}))
  ].sort((a,b)=>String(a.date).localeCompare(String(b.date)));
  const actions=data.tasks.filter(x=>x.niche_data?.follow_up===true);
  return {leads,opps,proposals,orders,rows,actions};
 },[data]);
 const createAction=async(e)=>{
  e.preventDefault();if(!selected||!canWrite||!data?.available.tasks||busy)return;
  if(!form.due_date||!form.assignee.trim()){toast.error("Informe responsável e prazo.");return;}
  if(data?.tasks?.some(task=>task.status!=="done"&&task.niche_data?.follow_up===true&&task.niche_data?.source_type===selected.source&&String(task.niche_data?.source_id)===String(selected.id)&&task.niche_data?.action_kind===form.kind)){toast.error("Já existe uma ação aberta deste tipo para este registro. Conclua ou reabra a ação existente antes de duplicar.");return;}
  setBusy("create");
  try{
   await http.post("/tasks",{title:labels[form.kind]+" — "+selected.title,description:form.description||selected.detail,assignee:form.assignee.trim(),priority:form.priority,status:"todo",due_date:form.due_date,niche_data:{follow_up:true,source_type:selected.source,source_id:selected.id,source_title:selected.title,channel:form.channel,action_kind:form.kind,...(selected.hunter?{hunter_id:selected.id}:{})}});
   setSelected(null);setForm(emptyAction);await load();toast.success("Acompanhamento registrado na agenda de tarefas.");
  }catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível registrar o acompanhamento."))}finally{setBusy("")}
 };
 const setStatus=async(action,status)=>{
  if(!canWrite||!data?.available.tasks||busy)return;
  setBusy(action.id);
  try{await http.put("/tasks/"+action.id,{status});await load();toast.success(status==="done"?"Acompanhamento concluído":"Acompanhamento reaberto")}
  catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível atualizar o acompanhamento."))}
  finally{setBusy("")}
 };
 if(!m)return <div className="py-20 text-center text-sm text-muted-foreground">Carregando follow-up…</div>;
 const today=day(new Date().toISOString());
 const matches=x=>(source==="all"||(source==="hunter"?x.hunter===true:x.source===source))&&(!query||[x.title,x.detail,x.kind].join(" ").toLowerCase().includes(query.toLowerCase()));
 const rows=m.rows.filter(x=>matches(x)&&(scope==="all"||(scope==="critical"&&x.priority==="P0")));
 const roster=activeAssignees(data.team),canChange=canWrite&&data.available.tasks;
 const confirmedQueue=data.available.leads&&data.available.opps&&data.available.proposals&&(!canReadSupport||data.available.orders);
 const actions=m.actions.filter(x=>(source==="all"||(source==="hunter"?Boolean(x.niche_data?.hunter_id):x.niche_data?.source_type===source))&&(!query||[x.title,x.assignee,x.description].join(" ").toLowerCase().includes(query.toLowerCase()))&&(scope==="all"||(scope==="open"&&x.status!=="done")||(scope==="done"&&x.status==="done")||(scope==="overdue"&&x.status!=="done"&&(day(x.due_date)&&day(x.due_date)<today))));
 return <div className="rise space-y-6">
  <PageHeader title="Follow-up comercial" subtitle="Vendas e pós-venda: acompanhe retornos, propostas e clientes. Chamados e execução de ordens ficam no Atendimento." action={<button onClick={load} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold"><RefreshCw size={14}/> Atualizar</button>}/>
  <ModuleOverview cards={[["Oportunidades de contato",confirmedQueue?m.rows.length:null],["Prioridade P0",confirmedQueue?m.rows.filter(x=>x.priority==="P0").length:null],["Acompanhamentos",data.available.tasks?m.actions.length:null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

  {data.failed?.length>0&&<div role="alert" className="rounded-xl border border-amber-500/30 p-4 text-xs"><strong>Dados parciais:</strong> falha em {data.failed.join(", ")}. A ausência de registros não é conclusiva.</div>}
  {canReadSupport&&<a className="inline-flex rounded-md border border-border px-3 py-2 text-sm hover:bg-secondary" href="/app/atendimento">Ir para Atendimento: chamados, ordens e SLA</a>}
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5"><Card icon={Users} label="Leads parados" value={data.available.leads?m.leads.length:"—"} detail="Criados há 3+ dias e ainda em contato"/><Card icon={Target} label="Oportunidades do Caçador" value={data.available.opps?m.opps.filter(x=>x.niche_data?.hunter_id).length:"—"} detail="Handoffs reais do Caçador"/><Card icon={Target} label="Fechamentos vencidos" value={data.available.opps?m.opps.length:"—"} detail="Previsão ultrapassada"/><Card icon={FileSignature} label="Propostas sem avanço" value={data.available.proposals?m.proposals.length:"—"} detail="Pendentes há 3+ dias"/><Card icon={Clock3} label="Ações abertas" value={data.available.tasks?m.actions.filter(x=>x.status!=="done").length:"—"} detail="Acompanhamentos registrados"/></div>
  <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-3"><label className="relative flex min-w-[180px] flex-1 items-center"><Search size={15} className="absolute left-3 text-muted-foreground"/><input aria-label="Buscar follow-up" placeholder="Buscar cliente, assunto, responsável..." className={inputCls+" w-full pl-9"} value={query} onChange={e=>setQuery(e.target.value)}/></label><select className={inputCls} aria-label="Filtrar origem" value={source} onChange={e=>setSource(e.target.value)}>{sources.map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><select className={inputCls} aria-label="Filtrar situação" value={scope} onChange={e=>setScope(e.target.value)}><option value="all">Todas as situações</option><option value="critical">Prioridade P0</option><option value="open">Ações abertas</option><option value="overdue">Ações vencidas</option><option value="done">Ações concluídas</option></select></div>
  <section className="overflow-hidden rounded-xl border border-border bg-card"><div className="border-b border-border p-4"><h2 className="font-semibold">Oportunidades de contato · {rows.length}</h2><p className="text-xs text-muted-foreground">Os registros vêm do Comercial, Propostas e pós-venda. Uma ação de acompanhamento é uma tarefa, não um chamado.</p></div>{rows.map(x=>{const I=x.icon;const origin=originLink(x.source,x.id);return <div key={x.source+":"+x.id} className="flex flex-wrap items-center gap-3 border-b border-border/60 p-4"><span className={"rounded px-2 py-1 text-[10px] font-semibold "+(x.priority==="P0"?"text-destructive":"text-amber-500")}>{x.priority}</span><I size={18} className="text-primary"/><div className="min-w-[180px] flex-1"><p className="truncate text-sm font-semibold">{x.title}</p><p className="truncate text-xs text-muted-foreground">{x.kind} · {x.detail} · {fmt(x.date)}</p></div>{origin&&<a href={origin} className="rounded-md border border-border px-3 py-2 text-xs">Abrir registro</a>}{x.hunter&&<a href="/app/cacador-leads" className="rounded-md border border-primary/30 px-3 py-2 text-xs text-primary">Abrir Caçador</a>}{canChange&&<button type="button" onClick={()=>{setSelected(x);setForm({...emptyAction,kind:x.source==="service_order"?"pos_venda":"retorno",due_date:today})}} className="inline-flex items-center gap-1 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"><Plus size={13}/> Agendar ação</button>}</div>})}{!rows.length&&<p className="p-8 text-center text-sm text-muted-foreground">Nenhum registro encontrado neste filtro.</p>}</section>
  <section className="overflow-hidden rounded-xl border border-border bg-card"><div className="border-b border-border p-4"><h2 className="font-semibold">Agenda e histórico de acompanhamentos · {actions.length}</h2><p className="text-xs text-muted-foreground">Ações reais registradas como tarefas, isoladas por empresa e vinculadas à origem.</p></div>{actions.map(x=><div key={x.id} className="flex flex-wrap items-center gap-3 border-b border-border/60 p-4"><span className={"rounded px-2 py-1 text-[10px] "+(x.status==="done"?"text-primary":(day(x.due_date)&&day(x.due_date)<today)?"text-destructive":"text-amber-500")}>{x.status==="done"?"Concluído":(day(x.due_date)&&day(x.due_date)<today)?"Atrasado":"Aberto"}</span><div className="min-w-[190px] flex-1"><p className="text-sm font-semibold">{x.title}</p><p className="text-xs text-muted-foreground">{x.assignee||"Sem responsável"} · {fmt(x.due_date)} · {x.niche_data?.channel||"—"} · {x.description||"Sem observações"}</p></div>{canChange&&<button type="button" disabled={!!busy} onClick={()=>setStatus(x,x.status==="done"?"todo":"done")} className="inline-flex items-center gap-1 rounded-md border border-border px-3 py-2 text-xs">{x.status==="done"?<RotateCcw size={13}/>:<CheckCircle2 size={13}/>} {x.status==="done"?"Reabrir":"Concluir"}</button>}</div>)}{!actions.length&&<p className="p-8 text-center text-sm text-muted-foreground">Nenhum acompanhamento registrado neste filtro.</p>}</section>
  {selected&&<div role="dialog" aria-modal="true" aria-label="Agendar follow-up" className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3"><form onSubmit={createAction} className="max-h-[90vh] w-full max-w-xl space-y-4 overflow-y-auto rounded-xl border border-border bg-card p-5"><div><h2 className="text-lg font-semibold">Agendar acompanhamento</h2><p className="text-sm text-muted-foreground">{selected.title}</p></div><div className="grid gap-3 sm:grid-cols-2"><label className="text-xs">Tipo de ação<select className={inputCls+" mt-1 w-full"} value={form.kind} onChange={e=>setForm(v=>({...v,kind:e.target.value}))}>{Object.entries(labels).map(([v,l])=><option key={v} value={v}>{l}</option>)}</select></label><label className="text-xs">Canal<select className={inputCls+" mt-1 w-full"} value={form.channel} onChange={e=>setForm(v=>({...v,channel:e.target.value}))}><option value="whatsapp">WhatsApp</option><option value="telefone">Telefone</option><option value="email">E-mail</option><option value="reuniao">Reunião</option><option value="interno">Ação interna</option></select></label><label className="text-xs">Responsável<input required className={inputCls+" mt-1 w-full"} value={form.assignee} list={roster.length?"follow-up-assignees":undefined} onChange={e=>setForm(v=>({...v,assignee:e.target.value}))}/>{roster.length>0&&<datalist id="follow-up-assignees">{roster.map(name=><option key={name} value={name}/>)}</datalist>}</label><label className="text-xs">Prazo<input required type="date" className={inputCls+" mt-1 w-full"} value={form.due_date} onChange={e=>setForm(v=>({...v,due_date:e.target.value}))}/></label><label className="text-xs">Prioridade<select className={inputCls+" mt-1 w-full"} value={form.priority} onChange={e=>setForm(v=>({...v,priority:e.target.value}))}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></label></div><label className="block text-xs">Notas e próximo passo<textarea rows={3} className={inputCls+" mt-1 w-full"} value={form.description} onChange={e=>setForm(v=>({...v,description:e.target.value}))}/></label><div className="flex justify-end gap-2"><button type="button" className="rounded-md border border-border px-4 py-2 text-sm" onClick={()=>setSelected(null)}>Cancelar</button><button disabled={!!busy} type="submit" className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Salvar acompanhamento</button></div></form></div>}
 </div>;
}
