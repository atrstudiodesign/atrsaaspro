import { useEffect, useMemo, useRef, useState } from "react";
import { Search, X, Users, FolderKanban, CheckSquare, FileSignature, Wallet } from "lucide-react";
import { http } from "@/lib/api";
import { useNavigate } from "react-router-dom";
import { allowedSearchSources } from "@/lib/workspace-navigation.mjs";

const safe=v=>Array.isArray(v)?v:[];
const rowMaps={
 "Cliente":x=>({title:x.name,detail:x.email||x.whatsapp||"",recordId:x.id,search:x.name,icon:Users}),
 "Projeto":x=>({title:x.name,detail:x.client||"",search:x.name,icon:FolderKanban}),
 "Tarefa":x=>({title:x.title,detail:x.assignee||"",search:x.title,icon:CheckSquare}),
 "Proposta":x=>({title:"#"+x.number+" "+x.title,detail:x.client_name||"",search:String(x.number||x.title||""),icon:FileSignature}),
 "Financeiro":x=>({title:x.description,detail:x.client||"",search:x.description,icon:Wallet})
};
const norm=v=>String(v||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();

export default function GlobalCommand({expandedLabel,groups=[]}={}){
 const [open,setOpen]=useState(false),[q,setQ]=useState(""),[rows,setRows]=useState([]),[status,setStatus]=useState("idle");
 const dialog=useRef(null),input=useRef(null),trigger=useRef(null),navigate=useNavigate(),restoreFocus=useRef(true);
 const plan=useMemo(()=>allowedSearchSources(groups),[groups]);
 const close=()=>{setOpen(false);setQ("");setRows([]);setStatus("idle");};
 useEffect(()=>{
  const h=e=>{
   if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==="k"&&!document.querySelector("dialog[open]")){
    e.preventDefault();restoreFocus.current=true;setOpen(true);
   }
  };
  window.addEventListener("keydown",h);return()=>window.removeEventListener("keydown",h);
 },[]);
 useEffect(()=>{
  const el=dialog.current;
  if(open){if(el&&!el.open)el.showModal();input.current?.focus();}
  else if(el?.open){el.close();}
 },[open]);
 useEffect(()=>{
  if(!open)return undefined;
  const controller=new AbortController();
  setRows([]);setStatus(plan.length?"loading":"ready");
  if(plan.length)Promise.allSettled(plan.map(source=>http.get(source.endpoint,{signal:controller.signal}))).then(results=>{
   if(controller.signal.aborted)return;
   setRows(results.flatMap((r,i)=>r.status==="fulfilled"?safe(r.value.data).map(x=>({type:plan[i].type,to:plan[i].to,...rowMaps[plan[i].type](x)})):[]));
   setStatus(results.some(r=>r.status==="rejected")?"partial":"ready");
  });
  return()=>controller.abort();
 },[open,plan]);

 const filtered=useMemo(()=>{
  const t=norm(q.trim()),modules=groups.flatMap(g=>g.items.map(item=>({type:"Módulo",title:item.label,detail:g.label,to:item.to,icon:item.icon||Search}))),allowed=new Set(modules.map(x=>x.to));
  return [...modules,...(status==="loading"?[]:rows.filter(x=>allowed.has(x.to)))].filter(x=>!t||norm(x.type+" "+x.title+" "+x.detail).includes(t)).slice(0,30);
 },[groups,rows,q,status]);
 const go=x=>{restoreFocus.current=false;close();navigate(x.to,{state:x.type==="Cliente"?{clientId:x.recordId,searchToken:Date.now()}:x.type==="Módulo"?null:{dashboardSearch:x.search||"",searchToken:Date.now()}});};
 return <>
  <button ref={trigger} type="button" onClick={()=>{restoreFocus.current=true;setOpen(true);}} aria-label="Busca global" title="Busca global Ctrl+K" className="flex h-9 items-center gap-2 rounded-md border border-[#263029] bg-[#080b09] px-2 text-[#A7B0AB] hover:border-primary/35 hover:text-primary sm:px-3">{expandedLabel&&<span className="atr-ops-search-label">{expandedLabel}</span>}<Search size={15} aria-hidden="true"/><span className="hidden text-[10px] md:inline">Ctrl K</span></button>
  <dialog ref={dialog} className="workspace-search-dialog rounded-xl border border-border bg-card shadow-2xl text-foreground" aria-labelledby="workspace-search-title" onCancel={event=>{event.preventDefault();close();trigger.current?.focus();}} onClose={()=>{close();if(restoreFocus.current)trigger.current?.focus();}}>
   <div className="flex items-center gap-3 border-b border-border p-3"><Search size={17} className="text-primary" aria-hidden="true"/><label htmlFor="workspace-search-input" id="workspace-search-title" className="sr-only">Busca global no espaço de trabalho</label><input id="workspace-search-input" ref={input} value={q} onChange={e=>setQ(e.target.value)} placeholder="Buscar módulo ou registro…" className="h-10 flex-1 bg-transparent text-sm outline-none"/><button type="button" aria-label="Fechar busca" onClick={close} className="flex h-9 w-9 items-center justify-center rounded-md hover:bg-secondary"><X size={18} aria-hidden="true"/></button></div>
   <div className="max-h-[60vh] overflow-y-auto overscroll-contain p-2" aria-busy={status==="loading"}>{status==="loading"&&<p className="px-3 py-2 text-xs text-muted-foreground" role="status">Consultando registros autorizados… Os módulos já estão disponíveis.</p>}{status==="partial"&&<p className="px-3 py-2 text-xs text-muted-foreground" role="status">Alguns registros não puderam ser consultados. Os módulos continuam disponíveis.</p>}{filtered.map((x,i)=>{const I=x.icon;return <button type="button" key={i} onClick={()=>go(x)} className="flex w-full items-center gap-3 rounded-lg p-3 text-left hover:bg-secondary"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><I size={15} aria-hidden="true"/></span><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{x.title}</p><p className="mt-0.5 truncate text-[11px] text-muted-foreground">{x.type} · {x.detail||"Sem detalhe"}</p></div></button>})}{!filtered.length&&status!=="loading"&&<p className="p-8 text-center text-sm text-muted-foreground">Nenhum resultado disponível.</p>}</div>
  </dialog>
 </>;
}
