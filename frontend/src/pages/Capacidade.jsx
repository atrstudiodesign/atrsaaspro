import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Users, CheckSquare, AlertTriangle, Clock3, Pencil, UserMinus, Search } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { PageHeader, inputCls } from "@/components/ui-kit";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useAuth } from "@/context/AuthContext";
import { localDay } from "@/features/work-views/model";
import { activeAssigneeNames, assignmentPatch, capacityByAssignee, mayAssign } from "@/features/work-views/capacity.mjs";

function Stat({icon:Icon,label,value,detail}) {
  return <article className="atr-module-kpi rounded-xl border border-border bg-card p-4">
    <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">{label}<Icon size={16} className="text-primary"/></div>
    <p className="mt-2 font-display text-2xl font-bold">{value}</p>
    <p className="mt-1 text-xs text-muted-foreground">{detail}</p>
  </article>;
}

const asList = value => Array.isArray(value) ? value : null;
const hours = value => value.toLocaleString("pt-BR",{maximumFractionDigits:1})+" h";
const action = "inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-2.5 py-1.5 text-xs font-semibold hover:border-primary/45 disabled:opacity-50";

export default function Capacidade(){
  const {user}=useAuth();
  const tenant=user?.tenant_id;
  const canEdit=mayAssign(user);
  const [data,setData]=useState(null), [query,setQuery]=useState(""), [group,setGroup]=useState("all");
  const [limit,setLimit]=useState(12), [edit,setEdit]=useState(null), [next,setNext]=useState("");
  const [pending,setPending]=useState(false), [error,setError]=useState(""), [notice,setNotice]=useState("");
  const lock=useRef(false), currentTenant=useRef(tenant);
  currentTenant.current=tenant;
  const load=useCallback(async ()=>{
    const sources=await Promise.allSettled([http.get("/tasks"),http.get("/projects"),http.get("/team")]);
    const value=i=>sources[i].status==="fulfilled"?sources[i].value.data:null;
    if(currentTenant.current===tenant) setData({tenant,tasks:asList(value(0)),projects:asList(value(1)),team:asList(value(2)?.members)});
  },[tenant]);
  useEffect(()=>{ void load(); },[load]);
  const current=data?.tenant===tenant?data:null;
  const today=localDay();
  const rows=useMemo(()=>capacityByAssignee(current?.tasks||[],today),[current,today]);
  const open=rows.flatMap(row=>row.open);
  const names=activeAssigneeNames(current?.team||[]);
  const projects=new Map((current?.projects||[]).map(project=>[project.id,project.name]));
  const filtered=open.filter(task=>{
    const name=String(task.assignee||"").trim();
    return (group==="all"||(group==="unassigned"?!name:!!name)) &&
      [task.title,name,projects.get(task.project_id)].some(x=>String(x||"").toLocaleLowerCase("pt-BR").includes(query.trim().toLocaleLowerCase("pt-BR")));
  });
  const openEditor=(task,remove=false)=>{
    setEdit({task,remove,tenant});setNext("");setError("");setNotice("");
  };
  const close=()=>{if(!lock.current){setEdit(null);setError("");}};
  const submit=async event=>{
    event.preventDefault();
    if(!edit || lock.current || !canEdit || edit.tenant!==tenant || (!edit.remove&&!names.includes(next))) return;
    const {task}=edit, patch=assignmentPatch(task,edit.remove?"":next);
    if(!patch)return;
    lock.current=true;setPending(true);setError("");
    try{
      const {data:updated}=await http.put(`/tasks/${encodeURIComponent(task.id)}`,patch);
      if(updated?.id!==task.id || String(updated.assignee??"").trim()!==patch.assignee) throw new Error("unconfirmed");
      if(currentTenant.current===edit.tenant){
        setData(old=>old?.tenant===edit.tenant?{...old,tasks:old.tasks?.map(t=>t.id===updated.id?{...t,assignee:updated.assignee}:t)}:old);
        setNotice(edit.remove?"Responsável removido. A tarefa foi mantida.":"Responsável atualizado.");
      }
      setEdit(null);
    }catch(err){
      setError(apiError(err.response?.data?.error,"Não foi possível confirmar a alteração. Atualize a página antes de tentar novamente."));
    }finally{lock.current=false;setPending(false);}
  };

  const missing=current?[!current.tasks&&"tarefas",!current.projects&&"projetos",!current.team&&"equipe"].filter(Boolean):[];
  return <div className="rise space-y-5">
    <PageHeader title="Capacidade & horas" subtitle="Distribua a carga e acompanhe as estimativas das tarefas abertas."/>
    <ModuleOverview loading={!current} cards={[["Tarefas cadastradas",current?.tasks?.length??null],["Projetos",current?.projects?.length??null],["Membros ativos",current?.team?.filter(member=>member.is_active).length??null]]}/>
    <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes da capacidade"/>
    {!current&&<p role="status" className="py-10 text-center text-muted-foreground">Carregando capacidade…</p>}
    {missing.length>0&&<div role="alert" className="rounded-lg border border-amber-500/35 p-3 text-sm">Não foi possível carregar: {missing.join(", ")}. <button type="button" className="underline" onClick={load}>Tentar novamente</button></div>}
    {current&&<section className="grid grid-cols-2 gap-2 xl:grid-cols-4" aria-label="Indicadores de capacidade">
      <Stat icon={Users} label="Responsáveis com tarefas abertas" value={current.tasks?rows.filter(row=>row.name&&row.open.length).length:"—"} detail="Pessoas com demanda em aberto"/>
      <Stat icon={CheckSquare} label="Tarefas abertas" value={current.tasks?open.length:"—"} detail="Não inclui tarefas concluídas"/>
      <Stat icon={AlertTriangle} label="Tarefas atrasadas" value={current.tasks?rows.reduce((n,row)=>n+row.late,0):"—"} detail="Com prazo anterior a hoje"/>
      <Stat icon={Clock3} label="Horas estimadas abertas" value={current.tasks?hours(rows.reduce((n,row)=>n+row.hours,0)):"—"} detail="Estimativas, não horas trabalhadas"/>
    </section>}
    {Boolean(current?.tasks)&&<>
      <section aria-labelledby="capacity-distribution" className="rounded-xl border border-border bg-card p-4">
        <h2 id="capacity-distribution" className="font-semibold">Distribuição das horas estimadas</h2>
        <div className="mt-3 grid gap-2 lg:grid-cols-2">
        {rows.map(row=><article key={row.name} className="rounded-lg border border-border p-3">
          <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm"><strong className="break-all">{row.name||"Sem responsável"}</strong><span className="font-mono text-primary">{hours(row.hours)}</span></div>
          <p className="mt-1 text-xs text-muted-foreground">{row.open.length} em aberto · {row.late} em atraso · {row.projects.size} projetos em aberto</p>
          <p className="mt-1 text-xs text-muted-foreground">{Math.round((row.tasks.length-row.open.length)/row.tasks.length*100)}% concluídas · Carga {row.hours>=40?"alta":row.hours>=20?"média":"normal"}</p>
        </article>)}
        {!rows.length&&<p className="text-sm text-muted-foreground">Nenhuma tarefa cadastrada.</p>}
        </div>
      </section>
      <section aria-labelledby="capacity-assignment" className="rounded-xl border border-border bg-card p-4">
        <h2 id="capacity-assignment" className="font-semibold">Responsáveis por tarefa</h2>
        <p className="mt-1 text-xs text-muted-foreground">Alterar ou remover o responsável não exclui a tarefa nem o usuário.</p>
        {notice&&<p role="status" className="mt-2 text-sm text-primary">{notice}</p>}
        <div className="my-3 grid gap-2 sm:grid-cols-[1fr_auto]">
          <label className="relative"><span className="sr-only">Buscar tarefa ou responsável</span><Search size={14} className="pointer-events-none absolute left-3 top-3 text-muted-foreground"/><input className={inputCls+" pl-8"} value={query} placeholder="Buscar tarefa, projeto ou responsável" onChange={e=>{setQuery(e.target.value);setLimit(12);}}/></label>
          <select aria-label="Filtrar atribuições" className={inputCls} value={group} onChange={e=>{setGroup(e.target.value);setLimit(12);}}><option value="all">Todas as atribuições</option><option value="assigned">Com responsável</option><option value="unassigned">Sem responsável</option></select>
        </div>
        <ul className="divide-y divide-border">
        {filtered.slice(0,limit).map(task=><li key={task.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
          <div className="min-w-0"><p className="break-words text-sm font-semibold">{task.title}</p><p className="break-words text-xs text-muted-foreground">{String(task.assignee||"").trim()||"Sem responsável"} · {projects.get(task.project_id)||(task.project_id?"Projeto vinculado":"Sem projeto")}</p></div>
          {canEdit&&<div className="flex flex-wrap gap-1.5">
            <button type="button" className={action} disabled={!names.some(n=>assignmentPatch(task,n))} aria-label={`Alterar responsável: ${task.title}`} onClick={()=>openEditor(task)}><Pencil size={13}/> Alterar</button>
            {!!String(task.assignee||"").trim()&&<button type="button" className={action+" text-destructive"} aria-label={`Remover responsável: ${task.title}`} onClick={()=>openEditor(task,true)}><UserMinus size={13}/> Remover</button>}
          </div>}
        </li>)}
        </ul>
        {canEdit&&!names.length&&open.length>0&&<p className="mt-2 text-xs text-muted-foreground">Não há membros ativos com nome identificável para atribuir nesta tela.</p>}
        {!filtered.length&&<p className="py-4 text-center text-sm text-muted-foreground">Nenhuma tarefa encontrada.</p>}
        {filtered.length>limit&&<button type="button" className={action+" mt-3"} onClick={()=>setLimit(n=>n+12)}>Ver mais tarefas</button>}
      </section>
    </>}
    <Dialog open={Boolean(edit&&edit.tenant===tenant&&canEdit)} onOpenChange={isOpen=>{if(!isOpen)close();}}>
      {edit&&<DialogContent className="max-h-[90dvh] w-[calc(100%-24px)] overflow-y-auto rounded-xl sm:max-w-md">
        <DialogTitle>{edit.remove?"Remover responsável":"Alterar responsável"}</DialogTitle>
        <DialogDescription className="break-words">{edit.task.title}. {edit.remove?"A tarefa ficará sem responsável. Nenhum registro será excluído.":"Escolha um membro ativo da equipe."}</DialogDescription>
        <form onSubmit={submit} className="space-y-3">
          {!edit.remove&&<label className="block text-sm font-semibold">Novo responsável
            <select value={next} onChange={event=>setNext(event.target.value)} required disabled={pending} className={inputCls+" mt-1"}>
              <option value="">Selecione</option>{names.filter(n=>assignmentPatch(edit.task,n)).map(n=><option key={n} value={n}>{n}</option>)}
            </select>
          </label>}
          {error&&<p role="alert" className="text-sm text-destructive">{error}</p>}
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" onClick={close} disabled={pending} className={action}>Cancelar</button>
            <button type="submit" disabled={pending||(!edit.remove&&!next)} className={action+(edit.remove?" bg-destructive text-destructive-foreground":" bg-primary text-primary-foreground")}>{pending?"Salvando…":edit.remove?"Remover responsável":"Salvar responsável"}</button>
          </div>
        </form>
      </DialogContent>}
    </Dialog>
  </div>;
}
