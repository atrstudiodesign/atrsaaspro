import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, RefreshCcw } from "lucide-react";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { intelligenceMetrics } from "@/features/intelligence/model.mjs";
import { agendaToday } from "@/features/agenda/model.mjs";
import { http, brlFull } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";

const inputs=[
 ["finance","Financeiro","/finance"],["projects","Projetos","/projects"],["tasks","Tarefas","/tasks"],
 ["opportunities","Oportunidades","/opportunities"],["leads","Leads","/leads"],["clients","Clientes","/clients"],["proposals","Propostas","/commercial/proposals"],
];
const scalar=value=>value??"—";
const currency=value=>value==null?"—":brlFull(value);
const percent=value=>value==null?"—":value.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%";
const statusText={loading:"Consultando dados…",unavailable:"Não foi possível confirmar esta fonte.",restricted:"Sem acesso a esta fonte."};
function Bars({items,format=scalar}){
 const scale=Math.max(0,...items.map(([,value])=>Math.abs(value??0)));
 return <ul className="mt-4 grid gap-2">{items.map(([label,value])=><li key={label} className="grid min-w-0 grid-cols-[minmax(0,1fr)_minmax(38px,1fr)_auto] items-center gap-2 text-xs">
   <span className="break-words">{label}</span>
   <span aria-hidden="true" className="h-1.5 overflow-hidden rounded-full bg-muted"><span className={"block h-full rounded-full "+(value<0?"bg-destructive":"bg-primary")} style={{width:(scale&&value!==null?Math.abs(value)/scale*100:0)+"%"}}/></span>
   <strong className="text-right tabular-nums">{format(value)}</strong>
 </li>)}</ul>;
}
function Panel({title,description,status,to,children}){
 return <section className="atr-ops-box min-w-0">
  <header className="flex flex-wrap items-start justify-between gap-2"><div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-xs text-muted-foreground">{description}</p></div>
   {to&&status==="ready"&&<Link to={to} className="atr-ops-link">Ver módulo <ArrowUpRight size={14} aria-hidden="true"/></Link>}</header>
  {status==="ready"?children:<p className="mt-4 text-sm text-muted-foreground">{statusText[status]}</p>}
 </section>;
}

export default function Inteligencia(){
 const [snapshot,setSnapshot]=useState(null);
 const seq=useRef({value:0});
 async function load(){
  const version=++seq.current.value;
  setSnapshot(null);
  const results=await Promise.allSettled(inputs.map(([, ,path])=>http.get(path)));
  if(version!==seq.current.value)return;
  const data={},statuses={};
  inputs.forEach(([key],index)=>{
   const r=results[index];
   const ready=r.status==="fulfilled"&&Array.isArray(r.value.data);
   statuses[key]=ready?"ready":r.reason?.response?.status===403?"restricted":"unavailable";
   data[key]=ready?r.value.data:null;
  });
  setSnapshot({data,statuses});
 }
 useEffect(()=>{const guard=seq.current;load();return()=>{guard.value++;};},[]);
 const today=agendaToday();
 const m=useMemo(()=>intelligenceMetrics(snapshot?.data??{},today),[snapshot,today]);
 const state=key=>snapshot?.statuses[key]??"loading";
 const unconfirmed=inputs.filter(([key])=>state(key)==="unavailable");
 const f=m.finance,p=m.pipeline;
 const attention=[["Cobranças vencidas",f?.late??null],["Tarefas atrasadas",m.tasksLate],["Projetos atrasados",m.projects?.late??null]];
 const projectRows=m.projects?.results.slice(0,10)??[];
 const projectScale=Math.max(0,...projectRows.map(row=>Math.abs(row.balance??0)));
 return <div className="rise min-w-0 space-y-6" data-testid="intelligence-page">
  <PageHeader title="Inteligência" subtitle="Acompanhe caixa, comercial e operação da empresa ativa, com a origem de cada indicador." action={<button type="button" onClick={load} disabled={!snapshot} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50"><RefreshCcw size={14}/> Atualizar</button>}/>
  <ModuleOverview title="Inteligência da operação" loading={!snapshot} actionLabel="Ir para gráficos" description="Valores do histórico retornado pelas fontes da empresa ativa. Um traço indica dado indisponível ou não aplicável."
   cards={[["Recebimentos baixados",f?.received==null?null:currency(f.received)],["Pipeline em aberto",p?.value==null?null:currency(p.value)],["Clientes na empresa",m.clients],["Projetos ativos",m.projects?.active??null]]}>
   {snapshot&&<ul className="flex flex-wrap gap-2" aria-label="Estado das fontes">{inputs.map(([key,label])=><li key={key} className="rounded-full border border-border px-2.5 py-1 text-xs"><strong>{label}</strong> · {state(key)==="ready"?"Carregada":state(key)==="restricted"?"Sem acesso":"Indisponível"}</li>)}</ul>}
  </ModuleOverview>
  {unconfirmed.length>0&&<p role="alert" className="rounded-xl border border-amber-500/30 p-3 text-sm">Não foi possível confirmar: {unconfirmed.map(([,label])=>label).join(", ")}. <button type="button" className="text-primary underline" onClick={load}>Tentar novamente</button></p>}
  <div id="module-details" tabIndex={-1} className="atr-ops atr-module-details-anchor grid min-w-0 gap-3 xl:grid-cols-2" aria-label="Indicadores detalhados">
   <Panel title="Caixa registrado" description="Recebimentos e pagamentos baixados. Não representa lucro contábil." status={state("finance")} to="/app/financeiro">
    <Bars format={currency} items={[["Recebido",f?.received??null],["Pago",f?.paidOut??null],["Em aberto a receber",f?.open??null],["Vencido a receber",f?.overdue??null]]}/>
    <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">Saldo das baixas: <strong className="text-foreground">{currency(f?.net)}</strong> · Saldo sobre recebimentos: {percent(f?.margin)}</p>
   </Panel>
   <Panel title="Pipeline por etapa" description="Contagem de oportunidades comerciais, sem projetar receita." status={state("opportunities")} to="/app/crm">
    {p?.stages.some(([,n])=>n>0)?<Bars items={p.stages}/>:<p className="mt-4 text-sm text-muted-foreground">Nenhuma oportunidade cadastrada.</p>}
    <p className="mt-3 border-t border-border pt-3 text-xs text-muted-foreground">Conversão entre vendas e perdas: {percent(p?.conversion)} · Ticket médio das vendas: {currency(p?.ticket)}</p>
    <p className="mt-2 text-xs text-muted-foreground">Propostas cadastradas: {scalar(m.proposals)}</p>
   </Panel>
   <Panel title="Origem dos leads" description="Principais origens informadas no cadastro do lead." status={state("leads")} to="/app/crm">
    {m.leadSources?.length?<Bars items={m.leadSources.slice(0,8)}/>:<p className="mt-4 text-sm text-muted-foreground">Sem leads cadastrados.</p>}
    <p className="mt-3 text-xs text-muted-foreground">{scalar(m.leads)} leads cadastrados · {scalar(m.newClients)} novos clientes no mês</p>
   </Panel>
   <Panel title="Prazos que pedem atenção" description="Cobranças, tarefas e projetos vencidos nas fontes disponíveis." status={snapshot?"ready":"loading"} to="/app/agenda">
    <Bars items={attention}/>
   </Panel>
   <div className="min-w-0 xl:col-span-2">
    <Panel title="Resultado estimado por projeto" description="Orçamento menos os custos cadastrados. Até 10 projetos, ordenados pelo saldo estimado. Não é faturamento recebido." status={state("projects")} to="/app/projetos">
     {projectRows.length?<ul className="mt-3 divide-y divide-border" data-testid="intelligence-project-rows">
      {projectRows.map(row=><li key={row.id} className="grid min-w-0 gap-2 py-3 sm:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] sm:items-center">
       <div className="min-w-0 break-words"><p className="text-sm font-semibold">{row.name}</p><p className="text-xs text-muted-foreground">{row.client||"Cliente não informado"} · Orçamento {currency(row.budget)} · Custo {currency(row.cost)}</p></div>
       <div className="grid min-w-0 grid-cols-[minmax(24px,1fr)_auto] items-center gap-2"><span aria-hidden="true" className="h-2 overflow-hidden rounded-full bg-muted"><span className={"block h-full rounded-full "+(row.balance<0?"bg-destructive":"bg-primary")} style={{width:(projectScale&&row.balance!==null?Math.abs(row.balance)/projectScale*100:0)+"%"}}/></span>
        <div className="text-right text-xs"><strong className={row.balance<0?"text-destructive":""}>{currency(row.balance)}</strong><p className="text-muted-foreground">Margem {percent(row.margin)}</p></div></div>
      </li>)}
     </ul>:<p className="mt-4 text-sm text-muted-foreground">Nenhum projeto cadastrado.</p>}
    </Panel>
   </div>
  </div>
 </div>;
}
