import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, CheckSquare, FolderKanban, Wallet, FileSignature, Target, RefreshCw } from "lucide-react";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { agendaSources, agendaRanges, agendaToday, agendaGroups, agendaSelection, buildAgenda } from "@/features/agenda/model.mjs";
import { http, brlFull } from "@/lib/api";
import { PageHeader, inputCls } from "@/components/ui-kit";
const icons={tarefa:CheckSquare,projeto:FolderKanban,financeiro:Wallet,proposta:FileSignature,comercial:Target};
const PAGE_SIZE=10;
const dateLabel=day=>new Intl.DateTimeFormat("pt-BR",{weekday:"long",day:"2-digit",month:"long",year:"numeric",timeZone:"UTC"}).format(new Date(day+"T12:00:00Z"));
const button="inline-flex min-h-9 items-center justify-center gap-2 rounded-md border border-border px-3 text-sm disabled:opacity-50";

export default function Agenda(){
 const [snapshot,setSnapshot]=useState(null),[sourceFilter,setSourceFilter]=useState("all"),[range,setRange]=useState("week"),[page,setPage]=useState(1);
 const revision=useRef({value:0});
 const anchor=useRef(null);
 async function load(){
  const version=++revision.current.value;
  setSnapshot(null);
  const results=await Promise.allSettled(agendaSources.map(source=>http.get(source.path)));
  if(version!==revision.current.value)return;
  const rows={},statuses={};
  agendaSources.forEach(({type},index)=>{
   const result=results[index];
   const ready=result.status==="fulfilled"&&Array.isArray(result.value.data);
   statuses[type]=ready?"ready":result.reason?.response?.status===403?"restricted":"unavailable";
   rows[type]=ready?result.value.data:[];
  });
  setSnapshot({rows,statuses});
 }
 useEffect(()=>{const current=revision.current;load();return()=>{current.value++;};},[]);
 const today=agendaToday();
 const events=useMemo(()=>snapshot?buildAgenda(snapshot.rows,brlFull):[],[snapshot]);
 const scope=sourceFilter==="all"?events:events.filter(event=>event.type===sourceFilter);
 const requestedSources=agendaSources.filter(source=>sourceFilter==="all"||source.type===sourceFilter);
 const available=requestedSources.filter(source=>snapshot?.statuses[source.type]==="ready");
 const restricted=requestedSources.filter(source=>snapshot?.statuses[source.type]==="restricted");
 const failed=requestedSources.filter(source=>snapshot?.statuses[source.type]==="unavailable");
 const confirmed=available.length>0;
 const partial=confirmed&&available.length!==requestedSources.length;
 const count=value=>confirmed?value:null;
 const selected=agendaSelection(scope,today,range);
 const pages=Math.max(1,Math.ceil(selected.length/PAGE_SIZE)),currentPage=Math.min(page,pages);
 const groups=agendaGroups(selected.slice((currentPage-1)*PAGE_SIZE,currentPage*PAGE_SIZE));
 const changePage=next=>{setPage(next);anchor.current?.focus();anchor.current?.scrollIntoView({block:"start"});};

 return <div className="rise min-w-0 space-y-6" data-testid="agenda-page">
  <PageHeader title="Agenda executiva" subtitle="Veja os prazos da empresa por dia, sem precisar percorrer todo o histórico."
   action={<button type="button" onClick={load} disabled={!snapshot} className={button}><RefreshCw size={14}/> Atualizar agenda</button>}/>
  <ModuleOverview title="Panorama de prazos" description="Indicadores das fontes selecionadas. A lista abaixo começa com hoje e os próximos sete dias." loading={!snapshot} actionLabel="Ver prazos"
   cards={[
    ["Vencidos",count(agendaSelection(scope,today,"late").length),partial?"Dados parciais":null],
    ["Hoje",count(agendaSelection(scope,today,"today").length),partial?"Dados parciais":null],
    ["Até 7 dias",count(agendaSelection(scope,today,"week").length),"Inclui hoje"],
    ["Até 30 dias",count(agendaSelection(scope,today,"month").length),"Inclui hoje"],
   ]}>
   {snapshot&&<div className="atr-ops-box">
    <h3 className="mb-2 text-sm font-semibold">Fontes da agenda</h3>
    <ul className="flex flex-wrap gap-2" aria-label="Estado de cada fonte">{agendaSources.map(({type,label})=>{
     const status=snapshot.statuses[type];
     return <li key={type} className="rounded-full border border-border px-2.5 py-1 text-xs"><span className="font-semibold">{label}</span> · {status==="ready"?"Carregada":status==="restricted"?"Sem acesso":"Indisponível"}</li>;
    })}</ul>
   </div>}
  </ModuleOverview>
  {failed.length>0&&<div role="alert" className="rounded-xl border border-amber-500/35 p-3 text-sm">Não foi possível confirmar {failed.map(source=>source.label).join(", ")}. <button type="button" className="text-primary underline" onClick={load}>Tentar novamente</button></div>}
  {restricted.length>0&&<p className="text-xs text-muted-foreground">Fora do seu acesso: {restricted.map(source=>source.label).join(", ")}.</p>}
  <section id="module-details" ref={anchor} tabIndex={-1} className="atr-module-details-anchor min-w-0 space-y-4" aria-label="Prazos por dia">
   <div className="flex flex-wrap items-baseline justify-between gap-2"><h2 className="text-lg font-bold">Prazos por dia</h2>{confirmed&&<span className="text-xs text-muted-foreground" aria-live="polite">{selected.length} {selected.length===1?"prazo":"prazos"}{partial?" nas fontes disponíveis":""}</span>}</div>
   <div className="grid gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <label className="min-w-0 text-xs text-muted-foreground">Período<select value={range} onChange={event=>{setRange(event.target.value);setPage(1);}} className={inputCls+" mt-1 min-w-0"}>{Object.entries(agendaRanges).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label className="min-w-0 text-xs text-muted-foreground">Tipo de prazo<select value={sourceFilter} onChange={event=>{setSourceFilter(event.target.value);setPage(1);}} className={inputCls+" mt-1 min-w-0"}><option value="all">Todos os tipos</option>{agendaSources.map(({type,label})=><option key={type} value={type}>{label}</option>)}</select></label>
   </div>
   {groups.length>0?<div className="atr-ops grid gap-3" data-testid="agenda-groups">
    {groups.map(([day,rows])=><article key={day} className="atr-ops-box min-w-0" data-testid={"agenda-day-"+day}>
     <header className="mb-2 flex flex-wrap items-center justify-between gap-2"><h3 className="text-sm font-semibold"><time dateTime={day}>{day===today?"Hoje · ":""}{dateLabel(day)}</time></h3>{day<today&&<span className="rounded-full border border-destructive/30 px-2 py-0.5 text-[11px] text-destructive">Vencido</span>}</header>
     <ul className="divide-y divide-border">
      {rows.map(event=>{const Icon=icons[event.type];return <li key={event.id}>
       <Link to={event.to} className="flex min-w-0 items-center gap-3 rounded-md py-2.5 hover:bg-secondary/40">
        <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary" aria-hidden="true"><Icon size={16}/></span>
        <span className="min-w-0 flex-1 break-words"><span className="block text-sm font-semibold">{event.title}</span><span className="block text-xs text-muted-foreground">{event.detail}</span></span>
        <span className="hidden shrink-0 text-xs text-muted-foreground sm:block">{agendaSources.find(source=>source.type===event.type).label}</span>
        <ArrowUpRight size={15} className="shrink-0 text-muted-foreground" aria-hidden="true"/>
       </Link>
      </li>;})}
     </ul>
    </article>)}
   </div>:<p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{!snapshot?"Carregando agenda…":!confirmed?"Nenhuma fonte pôde ser consultada neste filtro.":partial?"Nenhum prazo encontrado nas fontes disponíveis.":"Nenhum prazo neste período e tipo."}</p>}
   {pages>1&&<nav aria-label="Páginas da agenda" className="flex flex-wrap items-center justify-between gap-3"><span className="text-xs text-muted-foreground">Página {currentPage} de {pages}</span><div className="flex gap-2"><button className={button} onClick={()=>changePage(currentPage-1)} disabled={currentPage===1}>Anterior</button><button className={button} onClick={()=>changePage(currentPage+1)} disabled={currentPage===pages}>Próxima</button></div></nav>}
  </section>
 </div>;
}
