import { useEffect, useMemo, useState } from "react";
import { KanbanSquare, Clock3, AlertTriangle, UserRound, CircleDollarSign, ChevronRight, Search } from "lucide-react";
import { toast } from "sonner";
import { http, brlFull, apiError } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";

const COLS=[
 {id:"todo",label:"A fazer"},
 {id:"doing",label:"Em produção"},
 {id:"review",label:"Aguardando cliente / revisão"},
 {id:"done",label:"Concluído"},
];
const fmtDate=(value)=>value?new Date(`${String(value).slice(0,10)}T12:00:00`).toLocaleDateString("pt-BR"):"Sem prazo";

export default function Producao(){
 const [tasks,setTasks]=useState([]),[projects,setProjects]=useState([]),[query,setQuery]=useState(""),[projectFilter,setProjectFilter]=useState("all"),[working,setWorking]=useState("");
 const load=async()=>{try{const [tasksRes,projectsRes]=await Promise.all([http.get("/tasks"),http.get("/projects")]);setTasks(Array.isArray(tasksRes.data)?tasksRes.data:[]);setProjects(Array.isArray(projectsRes.data)?projectsRes.data:[]);}catch(err){toast.error(apiError(err.response?.data?.error||err.response?.data?.detail,"Não foi possível carregar a produção."));}};
 useEffect(()=>{load();},[]);
 const projectMap=useMemo(()=>Object.fromEntries(projects.map(project=>[project.id,project])),[projects]);
 const filtered=useMemo(()=>{const term=query.trim().toLowerCase();return tasks.filter(task=>{const project=projectMap[task.project_id]||{};if(projectFilter!=="all"&&task.project_id!==projectFilter)return false;return !term||`${task.title} ${task.assignee||""} ${project.name||""} ${project.client||""}`.toLowerCase().includes(term);});},[tasks,projectMap,projectFilter,query]);
 const active=tasks.filter(task=>task.status!=="done").length;
 const overdue=tasks.filter(task=>task.status!=="done"&&task.due_date&&task.due_date<new Date().toISOString().slice(0,10)).length;
 const inReview=tasks.filter(task=>task.status==="review").length;
 const pipelineValue=projects.filter(project=>project.status!=="concluido").reduce((sum,project)=>sum+Number(project.budget||0),0);
 const move=async(task,status)=>{setWorking(task.id);try{await http.put(`/tasks/${task.id}`,{status});setTasks(current=>current.map(item=>item.id===task.id?{...item,status}:item));}catch(err){toast.error(apiError(err.response?.data?.error||err.response?.data?.detail,"Não foi possível mover a atividade."));}finally{setWorking("");}};

 return <div className="rise space-y-6" data-testid="producao-page">
  <PageHeader title="Kanban de Produção" subtitle="Visão operacional completa para o gestor: cliente, projeto, responsável, prazo, prioridade, horas e avanço da execução."/>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Em andamento</p><p className="mt-2 font-display text-xl font-bold">{active}</p><p className="mt-1 text-[11px] text-muted-foreground">atividades abertas</p></div>
   <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Aguardando cliente</p><p className="mt-2 font-display text-xl font-bold">{inReview}</p><p className="mt-1 text-[11px] text-muted-foreground">revisão ou aprovação</p></div>
   <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Atrasadas</p><p className={`mt-2 font-display text-xl font-bold ${overdue?"text-destructive":""}`}>{overdue}</p><p className="mt-1 text-[11px] text-muted-foreground">fora do prazo</p></div>
   <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Carteira ativa</p><p className="mt-2 font-display text-xl font-bold">{brlFull(pipelineValue)}</p><p className="mt-1 text-[11px] text-muted-foreground">valor dos projetos em execução</p></div>
  </div>

  <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 md:flex-row md:items-center md:justify-between">
   <label className="relative block w-full md:max-w-sm"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"/><input value={query} onChange={event=>setQuery(event.target.value)} placeholder="Buscar cliente, projeto, responsável..." className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none"/></label>
   <select value={projectFilter} onChange={event=>setProjectFilter(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs"><option value="all">Todos os projetos</option>{projects.map(project=><option key={project.id} value={project.id}>{project.name} · {project.client||"Sem cliente"}</option>)}</select>
  </div>

  <div className="flex gap-4 overflow-x-auto pb-3" data-testid="manager-production-kanban">
   {COLS.map((col,colIndex)=>{const items=filtered.filter(task=>task.status===col.id);return <section key={col.id} className="min-w-[300px] flex-1 rounded-xl border border-border bg-secondary/25"><div className="flex items-center justify-between border-b border-border px-4 py-3"><div className="flex items-center gap-2"><KanbanSquare size={14} className="text-primary"/><p className="text-xs font-semibold uppercase tracking-[.08em]">{col.label}</p></div><span className="rounded-full bg-card px-2 py-0.5 font-mono text-[10px]">{items.length}</span></div><div className="space-y-2.5 p-3">{items.map(task=>{const project=projectMap[task.project_id]||{};const late=task.status!=="done"&&task.due_date&&task.due_date<new Date().toISOString().slice(0,10);const next=COLS[colIndex+1];return <article key={task.id} className="rounded-lg border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="text-sm font-semibold">{task.title}</p><p className="mt-1 truncate text-xs text-muted-foreground">{project.name||"Sem projeto"}</p><p className="mt-0.5 truncate text-[11px] text-muted-foreground">{project.client||"Sem cliente"}</p></div><span className={`rounded-md border px-1.5 py-0.5 text-[9px] uppercase ${task.priority==="urgente"?"border-destructive/30 text-destructive":task.priority==="alta"?"border-amber-500/30 text-amber-500":"border-border text-muted-foreground"}`}>{task.priority||"media"}</span></div><div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3 text-[10px] text-muted-foreground"><span className="inline-flex items-center gap-1"><UserRound size={11}/>{task.assignee||"Não atribuído"}</span><span className={`inline-flex items-center justify-end gap-1 ${late?"font-semibold text-destructive":""}`}><Clock3 size={11}/>{fmtDate(task.due_date)}</span><span className="inline-flex items-center gap-1"><CircleDollarSign size={11}/>{brlFull(project.budget||0)}</span><span className="inline-flex items-center justify-end gap-1">{late&&<AlertTriangle size={11}/>} {Number(task.hours||0)}h previstas</span></div>{next&&<button disabled={working===task.id} onClick={()=>move(task,next.id)} className="mt-3 inline-flex h-8 w-full items-center justify-center gap-1 rounded-md border border-primary/25 text-[11px] font-semibold text-primary hover:bg-primary/5 disabled:opacity-50">Mover para {next.label}<ChevronRight size={12}/></button>}</article>})}{!items.length&&<p className="py-10 text-center text-xs text-muted-foreground">Nenhuma atividade</p>}</div></section>})}
  </div>
 </div>;
}
