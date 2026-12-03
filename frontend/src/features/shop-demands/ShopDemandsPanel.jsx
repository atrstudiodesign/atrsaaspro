import { useEffect, useState } from "react";
import { http } from "@/lib/api";
import { demandSummary, estimateInCents, filterDemands, moveDemandPayload, originName, origins, stageName, stages, urgencyName } from "./model.mjs";

const inputClass="block w-full rounded-lg border border-border bg-background p-2 text-sm";
const btn="rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50";
const primary=btn+" border-primary/40 bg-primary/10 text-primary";
const errorText=(error,fallback)=>error?.response?.data?.error||fallback;
const money=value=>new Intl.NumberFormat("pt-BR",{style:"currency",currency:"BRL"}).format(Number(value)/100);
const demandDate=value=>value?.split("-").reverse().join("/");
const displayTime=value=>new Date(value).toLocaleString("pt-BR",{dateStyle:"short",timeStyle:"short"});

export default function ShopDemandsPanel({ writable }) {
  const [page,setPage]=useState(null);
  const [loadError,setLoadError]=useState(false);
  const [version,setVersion]=useState(0);
  const [query,setQuery]=useState("");
  const [stage,setStage]=useState("");
  const [view,setView]=useState("board");
  const [selectedId,setSelectedId]=useState(null);
  const [creating,setCreating]=useState(false);
  const [feedback,setFeedback]=useState("");
  const [moveError,setMoveError]=useState("");
  const [moving,setMoving]=useState(false);
  const [dragged,setDragged]=useState(null);
  async function dropOn(event,nextStage) {
    if(!writable||!dragged||moving)return;
    event.preventDefault();
    const row=rows.find(item=>item.id===dragged);
    setDragged(null);
    const payload=moveDemandPayload(row,nextStage);
    if(!payload)return;
    setMoving(true);setMoveError("");setFeedback("");
    try {
      await http.put("/shop-site-demands/"+row.id,payload);
      setFeedback("Etapa atualizada no histórico.");
      reload();
    } catch(error) {
      setMoveError(errorText(error,"Não foi possível mover a demanda."));
      if(error?.response?.status===409)reload();
    } finally {setMoving(false);}
  }
  const reload=()=>setVersion(n=>n+1);
  useEffect(()=>{
    let active=true;
    setLoadError(false);
    void http.get("/shop-site-demands").then(({data})=>{
      if(!Array.isArray(data?.demands)) throw new Error();
      if(active)setPage(data);
    }).catch(()=>{if(active){setPage(null);setLoadError(true);}});
    return()=>{active=false;};
  },[version]);
  const rows=page?.demands||[];
  const selected=rows.find(x=>x.id===selectedId);
  const visible=filterDemands(rows,stage,query);
  const summary=demandSummary(rows);
  return <section aria-labelledby="shop-demands-title" className="space-y-4">
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div><h2 id="shop-demands-title" className="font-display text-xl font-semibold">Demandas do site</h2>
          <p className="mt-1 text-sm text-muted-foreground">Triagem interna da empresa ativa. O formulário da loja ainda não envia demandas para esta fila.</p></div>
        <div className="flex flex-wrap gap-2"><button type="button" className={btn} onClick={reload}>Atualizar</button>
          {writable&&<button type="button" className={primary} onClick={()=>setCreating(x=>!x)} aria-expanded={creating}>Registrar demanda</button>}</div>
      </div>
      {feedback&&<p role="status" className="mt-2 text-sm">{feedback}</p>}
      {moving&&<p role="status" className="mt-2 text-sm">Salvando etapa…</p>}
      {moveError&&<p role="alert" className="mt-2 text-sm">{moveError}</p>}
    </div>
    {creating&&writable&&<CreateDemand onCancel={()=>setCreating(false)} onSaved={()=>{setFeedback("Demanda registrada.");setCreating(false);reload();}}/>}
    {loadError&&<p role="alert">Não foi possível confirmar a fila. Use Atualizar para tentar novamente.</p>}
    {!page&&!loadError&&<p role="status">Carregando demandas…</p>}
    {page&&<>
      <div className="grid gap-3 sm:grid-cols-3">
        {[["Em aberto",summary.open],["Urgência alta em aberto",summary.high],["Concluídas",summary.done]].map(([name,value])=>
          <div key={name} className="rounded-xl border border-border bg-card p-4"><p className="text-sm text-muted-foreground">{name}</p><p className="text-2xl font-bold">{value}</p></div>)}
      </div>
      {page.has_more&&<p className="text-sm text-muted-foreground">Indicadores e filtros consideram apenas as 200 demandas mais recentes.</p>}
      <div className="grid items-end gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[2fr_1fr_auto]">
        <label className="text-sm">Buscar<input className={inputClass} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome, e-mail ou serviço"/></label>
        <label className="text-sm">Etapa<select className={inputClass} value={stage} onChange={e=>setStage(e.target.value)}><option value="">Todas</option>{stages.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select></label>
        <div className="flex flex-wrap gap-2"><button type="button" className={btn} aria-pressed={view==="board"} onClick={()=>setView("board")}>Kanban</button>
          <button type="button" className={btn} aria-pressed={view==="list"} onClick={()=>setView("list")}>Lista</button></div>
      </div>
      {!visible.length&&<p className="rounded-xl border border-border bg-card p-4 text-sm">{rows.length?"Nenhuma demanda corresponde aos filtros.":"Nenhuma demanda registrada nesta empresa."}</p>}
      {selected&&<DemandDetails key={selected.id} demand={selected} writable={writable} onClose={()=>setSelectedId(null)} onUpdated={reload}/>}
      {!!visible.length&&(view==="board"?<div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stages.filter(([id])=>!stage||stage===id).map(([id,label])=>{
          const group=visible.filter(x=>x.status===id);
          return <section key={id} onDragOver={writable&&dragged&&!moving?event=>event.preventDefault():undefined}
            onDrop={event=>void dropOn(event,id)} className={`rounded-xl border bg-card p-3 ${dragged&&writable?"border-primary/40":"border-border"}`}><h3 className="mb-2 text-sm font-semibold">{label} ({group.length})</h3>
            <ul className="space-y-2">{group.map(row=><DemandRow key={row.id} row={row} select={setSelectedId} selectedId={selectedId}
              onDragStart={writable&&!moving&&!stage?event=>{event.dataTransfer.setData("text/plain","shop-demand");event.dataTransfer.effectAllowed="move";setDragged(row.id);}:undefined}
              onDragEnd={()=>setDragged(null)}/>)}</ul></section>;
        })}
      </div>:<ul className="space-y-2">{visible.map(row=><DemandRow key={row.id} row={row} select={setSelectedId} selectedId={selectedId}/>)}</ul>)}
    </>}
  </section>;
}

function DemandRow({row,select,selectedId,onDragStart,onDragEnd}) {
  return <li draggable={Boolean(onDragStart)} onDragStart={onDragStart} onDragEnd={onDragEnd}><button type="button" aria-expanded={selectedId===row.id} aria-controls={selectedId===row.id?"shop-demand-details":undefined}
    className={btn+" w-full text-left"} onClick={()=>select(selectedId===row.id?null:row.id)}>
    <span className="block break-words">{row.service_name}</span><span className="block text-xs text-muted-foreground">{row.contact_name} · {stageName(row.status)} · {urgencyName(row.urgency)}</span>
  </button></li>;
}

function CreateDemand({onCancel,onSaved}) {
  const [id]=useState(()=>crypto.randomUUID());
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  async function submit(event) {
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);setError("");
    try {
      const {budget,desired_deadline,intake_origin,...request}=values;
      let budgetMinor;
      try {budgetMinor=estimateInCents(budget);} catch(error) {setError(error.message);return;}
      await http.post("/shop-site-demands",{...request,id,budget_minor:budgetMinor,desired_deadline:desired_deadline||null,intake_origin:intake_origin||null});
      onSaved();
    } catch(e) { setError(errorText(e,"Não foi possível registrar a demanda.")); }
    finally {setSaving(false);}
  }
  return <form onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
    <h3 className="font-semibold">Registrar uma demanda recebida</h3>
    <div className="grid gap-3 sm:grid-cols-2">
      {[[ "name","Nome",160,"text",true],["service","Serviço",200,"text",true],["email","E-mail",254,"email",false],["phone","Telefone",40,"tel",false]].map(([name,label,max,type,required])=>
        <label key={name} className="text-sm">{label}<input className={inputClass} name={name} maxLength={max} type={type} required={required} disabled={saving}/></label>)}
      <label className="text-sm">Orçamento estimado (R$)<input name="budget" className={inputClass} inputMode="decimal" placeholder="Ex.: 1500,50" maxLength={12} disabled={saving}/></label>
      <label className="text-sm">Prazo desejado<input name="desired_deadline" className={inputClass} type="date" min="1900-01-01" max="2199-12-31" disabled={saving}/></label>
      <label className="text-sm">Origem<select name="intake_origin" className={inputClass} defaultValue="" disabled={saving}><option value="">Não informada</option>{origins.map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label className="text-sm">Urgência<select name="urgency" className={inputClass} defaultValue="normal" disabled={saving}><option value="low">Baixa</option><option value="normal">Normal</option><option value="high">Alta</option></select></label>
    </div>
    <label className="block text-sm">Descrição<textarea name="description" className={inputClass} maxLength={4000} rows={3} disabled={saving}/></label>
    {error&&<p role="alert" className="text-sm">{error}</p>}
    <div className="flex gap-2"><button className={primary} disabled={saving}>{saving?"Salvando…":"Salvar demanda"}</button><button className={btn} type="button" onClick={onCancel} disabled={saving}>Cancelar</button></div>
  </form>;
}

function DemandDetails({demand,writable,onClose,onUpdated}) {
  const [history,setHistory]=useState(null);
  const [failed,setFailed]=useState(false);
  const [note,setNote]=useState("");
  const [stage,setStage]=useState("");
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState("");
  const [attempt,setAttempt]=useState(0);
  const id=demand.id;
  useEffect(()=>{
    let active=true;
    setFailed(false);
    void http.get("/shop-site-demands/"+id).then(({data})=>{
      if(!Array.isArray(data?.events))throw new Error();
      if(active)setHistory(data);
    }).catch(()=>{if(active){setHistory(null);setFailed(true);}});
    return()=>{active=false;};
  },[id,demand.revision,attempt]);
  async function save(event) {
    event.preventDefault();
    setError("");setSaving(true);
    try {await http.put("/shop-site-demands/"+id,{revision:demand.revision,status:stage||null,note:note.trim()});setNote("");setStage("");onUpdated();}
    catch(e) {setError(errorText(e,"Não foi possível salvar o histórico."));if(e?.response?.status===409)onUpdated();}
    finally {setSaving(false);}
  }
  return <section id="shop-demand-details" aria-label="Detalhes da demanda" className="space-y-3 rounded-xl border border-primary/40 bg-card p-4">
    <div className="flex flex-wrap justify-between gap-2"><div><h3 className="font-semibold">{demand.service_name}</h3><p className="text-sm">{demand.contact_name} · {stageName(demand.status)}</p></div><button type="button" className={btn} onClick={onClose}>Fechar detalhes</button></div>
    {(demand.contact_email||demand.contact_phone)&&<p className="break-words text-sm">{[demand.contact_email,demand.contact_phone].filter(Boolean).join(" · ")}</p>}
    <dl className="grid gap-2 text-sm sm:grid-cols-3">
      <div><dt className="text-muted-foreground">Orçamento estimado</dt><dd>{demand.budget_minor==null?"Não informado":money(demand.budget_minor)}</dd></div>
      <div><dt className="text-muted-foreground">Prazo desejado</dt><dd>{demandDate(demand.desired_deadline)||"Não informado"}</dd></div>
      <div><dt className="text-muted-foreground">Origem</dt><dd>{originName(demand.intake_origin)}</dd></div>
    </dl>
    {demand.description&&<p className="whitespace-pre-wrap break-words text-sm">{demand.description}</p>}
    {writable&&<form onSubmit={save} className="space-y-2">
      <label className="block text-sm">Nova etapa<select className={inputClass} value={stage} onChange={e=>setStage(e.target.value)} disabled={saving}><option value="">Manter a atual</option>{stages.filter(([key])=>key!==demand.status).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      <label className="block text-sm">Observação interna<textarea className={inputClass} value={note} onChange={e=>setNote(e.target.value)} maxLength={2000} disabled={saving}/></label>
      {error&&<p role="alert" className="text-sm">{error}</p>}
      <button className={primary} disabled={saving||(!(stage&&stage!==demand.status)&&!note.trim())}>{saving?"Salvando…":"Salvar no histórico"}</button>
    </form>}
    <h4 className="text-sm font-semibold">Histórico</h4>
    {failed&&<p role="alert" className="text-sm">Histórico indisponível. <button className={btn} type="button" onClick={()=>setAttempt(x=>x+1)}>Tentar novamente</button></p>}
    {!history&&!failed&&<p role="status" className="text-sm">Carregando histórico…</p>}
    {history&&<ol className="space-y-2">{history.events.map(event=><li key={event.revision} className="rounded-lg border border-border p-2 text-sm">
      {event.previous_status&&event.previous_status!==event.status?stageName(event.previous_status)+" → ":""}{stageName(event.status)} · {displayTime(event.created_at)}
      {event.note&&<p className="mt-1 whitespace-pre-wrap break-words">{event.note}</p>}</li>)}</ol>}
    {history?.has_more&&<p className="text-sm">Mostrando os 100 eventos mais recentes.</p>}
  </section>;
}
