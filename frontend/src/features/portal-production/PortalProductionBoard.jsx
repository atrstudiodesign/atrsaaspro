import { useMemo, useState } from "react";
import { CalendarDays, KanbanSquare } from "lucide-react";
import { displayDeadline, portalStage, portalStages, productionView } from "./model.mjs";

const filterStyle="w-full rounded-md border border-input bg-background px-3 py-2 text-sm sm:min-w-40";
export default function PortalProductionBoard({production}) {
  const [project,setProject]=useState("all");
  const [stage,setStage]=useState("all");
  const projects=useMemo(()=>new Map(production.projects.map(row=>[row.id,row.name])),[production.projects]);
  const view=useMemo(()=>productionView(production.tasks,project,stage),[production.tasks,project,stage]);
  const columns=portalStages.filter(({id})=>(stage==="all"||id===stage)&&(id!=="unknown"||view.counts.unknown>0));
  return <section id="portal-production" tabIndex={-1} aria-labelledby="portal-production-title"
    className="atr-portal-section rounded-xl border border-border bg-card" data-testid="portal-production-kanban">
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-border p-4">
      <div className="min-w-0">
        <div className="flex items-center gap-2"><KanbanSquare size={17} className="text-primary" aria-hidden="true"/><h2 id="portal-production-title" className="font-display font-semibold">Produção dos seus projetos</h2></div>
        <p className="mt-1 text-xs text-muted-foreground">Acompanhe o status e o prazo das atividades que sua equipe compartilhou neste vínculo.</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <label className="text-xs font-medium">Projeto<select value={project} onChange={event=>{setProject(event.target.value);setStage("all");}} className={filterStyle} data-testid="portal-production-project-filter">
          <option value="all">Todos os projetos</option>{production.projects.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}
        </select></label>
        <label className="text-xs font-medium">Status<select className={filterStyle} value={stage} onChange={event=>setStage(event.target.value)}>
          <option value="all">Todos os status</option>{portalStages.filter(({id})=>id!=="unknown"||view.counts.unknown).map(({id,label})=><option key={id} value={id}>{label}</option>)}
        </select></label>
      </div>
    </div>
    <div className="space-y-4 p-4">
      <div className="rounded-lg border border-border bg-secondary/20 p-3">
        <p className="text-sm font-semibold" aria-live="polite">{view.total?view.counts.done+" de "+view.total+" atividades concluídas":"Sem atividades compartilhadas "+(project==="all"?"neste vínculo":"neste projeto")}</p>
        {view.percent!==null&&<progress aria-label="Progresso das atividades compartilhadas" className="mt-2 h-2 w-full accent-primary" max={100} value={view.percent}/>}
      </div>
      {!!view.total&&!view.visible.length&&<p role="status" className="text-sm text-muted-foreground">Nenhuma atividade neste status.</p>}
      {!!view.visible.length&&<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {columns.map(({id,label,color})=><section key={id} className="min-w-0 rounded-lg border border-border bg-secondary/20">
          <h3 className="border-b border-border px-3 py-2 text-xs font-semibold">{label} <span className="text-muted-foreground">({view.counts[id]})</span></h3>
          <div className="space-y-2 p-2">{view.visible.filter(task=>portalStage(task.status)===id).map(task=>
            <article key={task.id} className="min-w-0 rounded-lg border border-border bg-card p-3" data-testid={`portal-production-task-${task.id}`}>
              <p className="break-words text-sm font-semibold">{task.title}</p>
              <p className="mt-1 break-words text-xs text-muted-foreground">{projects.get(task.project_id)||"Projeto"}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-border pt-2 text-xs">
                <span className={`rounded-md px-1.5 py-0.5 font-semibold ${color}`} aria-label={`Status: ${label}`}>{label}</span>
                <span className="inline-flex items-center gap-1 text-muted-foreground"><CalendarDays size={12} aria-hidden="true"/>{displayDeadline(task.due_date)}</span>
              </div>
            </article>)}{!view.counts[id]&&<p className="p-2 text-xs text-muted-foreground">Nenhuma atividade</p>}</div>
        </section>)}
      </div>}
    </div>
  </section>;
}
