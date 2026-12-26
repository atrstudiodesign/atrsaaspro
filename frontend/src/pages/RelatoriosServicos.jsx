import EvidenceBreakdown,{countCategories} from "@/features/premium-workspace/EvidenceBreakdown";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, RefreshCw, Download, Send, CheckCircle2, Search, ArrowUpRight } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { Modal, PageHeader, inputCls } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser, printAtrServiceReport } from "@/lib/documents";

import { reportStatuses as statusLabel, filterServiceReports, summarizeServiceReports, toggleReportStatus } from "@/features/service-reports/model.mjs";
import "@/features/service-reports/reports.css";
const dateBR=(value)=>value?new Date(String(value).length===10?String(value)+"T12:00:00":value).toLocaleDateString("pt-BR"):"—";
const periodLabel=(r)=>r.period_start||r.period_end?dateBR(r.period_start)+" a "+dateBR(r.period_end):"Todo o histórico";
const sourceLabel={project:"Projeto",task:"Atividade",service_order:"Ordem de serviço",ticket:"Atendimento",manual:"Registro manual"};
const clientName=(report)=>report?.clients?.name||report?.client?.name||report?.client_name||report?.clientName||"Cliente";
const buttonCls = "inline-flex min-h-9 items-center gap-2 rounded-md border border-border px-3 py-1.5 text-sm disabled:opacity-50";
const emptyHistory = "Nenhum relatório gerado para esta empresa.";
export default function RelatoriosServicos(){
 const {user}=useAuth();
 return <ServiceReportsWorkspace key={JSON.stringify([user?.id,user?.tenant_id])} user={user}/>;
}

function ServiceReportsWorkspace({user}){
 const [clients,setClients]=useState([]),[reports,setReports]=useState([]),[selected,setSelected]=useState(null);
 const [clientId,setClientId]=useState(""),[periodStart,setPeriodStart]=useState(""),[periodEnd,setPeriodEnd]=useState("");
 const [reportsSource,setReportsSource]=useState("loading"),[clientsSource,setClientsSource]=useState("loading");
 const [busy,setBusy]=useState(""),[showGenerate,setShowGenerate]=useState(false);
 const [query,setQuery]=useState(""),[filterClient,setFilterClient]=useState(""),[filterStatus,setFilterStatus]=useState("");
 const [manualTitle,setManualTitle]=useState(""),[manualDescription,setManualDescription]=useState(""),[manualDate,setManualDate]=useState("");
 const loadVersion=useRef({number:0});
 const lastDetailTrigger=useRef(null);
 const canWrite=Boolean(user?.is_super_admin||["owner","admin"].includes(user?.role)||user?.permissions?.["reports.write"]===true);
 const periodInvalid=Boolean(periodStart&&periodEnd&&periodStart>periodEnd);
 function load(){
  const version=++loadVersion.current.number;
  setReportsSource("loading");
  setClientsSource("loading");
  const fetchRows=async(path, setRows, setState)=>{
   try {
    const {data}=await http.get(path);
    if(!Array.isArray(data))throw new Error("Resposta inválida");
    if(version===loadVersion.current.number){setRows(data);setState("ready");}
   }catch{
    if(version===loadVersion.current.number){setRows([]);setState("error");}
   }
  };
  return Promise.all([fetchRows("/service-reports/clients",setClients,setClientsSource),fetchRows("/service-reports/reports",setReports,setReportsSource)]);
 }
 useEffect(()=>{const version=loadVersion.current;load();return()=>{version.number++;};},[]);
 const names=useMemo(()=>new Map(clients.map(client=>[client.id,client.name])),[clients]);
 const scoped=useMemo(()=>filterServiceReports(reports,names,{query,clientId:filterClient}),[reports,names,query,filterClient]);
 const summary=useMemo(()=>summarizeServiceReports(scoped),[scoped]);
 const filtered=useMemo(()=>filterServiceReports(scoped,names,{status:filterStatus}),[scoped,names,filterStatus]);
 const displayName=report=>names.get(report?.client_id)||clientName(report);
 const closeDetail=()=>{if(busy)return;setSelected(null);requestAnimationFrame(()=>lastDetailTrigger.current?.focus());};
 const showDetail=(data)=>{setManualTitle("");setManualDescription("");setManualDate("");setSelected(data);};
 const openReport=async(id,event)=>{
  lastDetailTrigger.current=event.currentTarget;
  setBusy("detail");
  try{const {data}=await http.get("/service-reports/reports/"+id);showDetail(data);}
  catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível abrir o relatório."));}
  finally{setBusy("");}
 };
 const generate=async()=>{
  if(!canWrite||busy||!clientId||periodInvalid||clientsSource!=="ready"||!names.has(clientId))return;
  setBusy("generate");
  try{
   const {data}=await http.post("/service-reports/reports",{client_id:clientId,period_start:periodStart||null,period_end:periodEnd||null});
   setShowGenerate(false);showDetail(data);await load();
   toast.success("Relatório gerado como rascunho com dados operacionais vinculados.");
  }catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível gerar o relatório."));}
  finally{setBusy("");}
 };
 const generateAll=async()=>{
  if(!canWrite||busy||!clients.length||periodInvalid||clientsSource!=="ready")return;
  if(!window.confirm("Gerar um rascunho para cada um dos "+clients.length+" clientes? Nada será entregue automaticamente."))return;
  setBusy("all");let ok=0,fail=0;
  for(const client of clients){try{await http.post("/service-reports/reports",{client_id:client.id,period_start:periodStart||null,period_end:periodEnd||null});ok++;}catch{fail++;}}
  await load();setBusy("");setShowGenerate(false);
  toast[fail?"warning":"success"]("Geração em lote: "+ok+" criado(s), "+fail+" com falha.");
 };
 const action=async(id,kind)=>{if(!canWrite||busy)return;setBusy(kind);try{const {data}=await http.post("/service-reports/reports/"+id+"/"+kind,{});setSelected(data);await load();toast.success(kind==="deliver"?"Relatório disponibilizado no portal do cliente.":"Relatório emitido.");}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível atualizar o relatório."));}finally{setBusy("");}};
 const remove=async(id)=>{if(!canWrite||busy||!window.confirm("Excluir este rascunho?"))return;setBusy("remove");try{await http.delete("/service-reports/reports/"+id);setSelected(null);await load();toast.success("Rascunho excluído.");}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível excluir o rascunho."));}finally{setBusy("");}};
 const addManual=async()=>{if(!canWrite||busy||!selected||!manualTitle.trim())return;setBusy("manual");try{const {data}=await http.post("/service-reports/reports/"+selected.id+"/items",{title:manualTitle,description:manualDescription,performed_at:manualDate||new Date().toISOString()});showDetail(data);await load();toast.success("Entrega adicionada ao relatório.");}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível adicionar a entrega."));}finally{setBusy("");}};
 const print=()=>{
  if(!selected)return;
  const items=Array.isArray(selected.service_report_items)?selected.service_report_items:[];
  const deliveries=items.map(item=>({
   activity:sourceLabel[item.source_type]||item.source_type||"Entrega",
   result:[item.title,item.public_notes||item.description].filter(Boolean).join(" — ")||"Entrega registrada",
   status:item.status||"Concluído",
  }));
  printAtrServiceReport({
   title:selected.title||"Relatório de serviços",
   client:displayName(selected),
   period:periodLabel(selected),
   objective:"Consolidar os serviços e entregas concluídos e registrados para o cliente no período.",
   summary:selected.summary||"Relatório consolidado a partir dos registros operacionais vinculados ao cliente.",
   deliveries,
   metrics:[
    {label:"Entregas registradas",value:String(selected.total_items??items.length)},
    {label:"Período",value:periodLabel(selected)},
   ],
   sections:[{
    title:"Rastreabilidade",
    content:"As entregas listadas foram extraídas dos registros operacionais vinculados ao cliente. Nenhum dado de outros clientes é incluído.",
   }],
   notes:"Emitido em "+new Date().toLocaleString("pt-BR")+".",
   issuer:documentIssuerFromUser(user),
   responsible:user?.name||user?.full_name||"ATR Studio",
  });
 };
 const value=n=>reportsSource==="ready"?n:null;
 const reportItems=Array.isArray(selected?.service_report_items)?selected.service_report_items:[];
 const clearFilters=()=>{setQuery("");setFilterClient("");setFilterStatus("");};
 const selectChartStatus=status=>setFilterStatus(current=>toggleReportStatus(current,status));
 const stateLabel=status=>Object.hasOwn(statusLabel,status)?statusLabel[status]:"Situação não reconhecida";
 return <div className="rise min-w-0 space-y-6" data-testid="service-reports-page">
  <PageHeader title="Relatórios de serviços" subtitle="Acompanhe as entregas da empresa ativa e organize os relatórios enviados ao portal." action={<div className="flex flex-wrap gap-2"><button type="button" onClick={load} disabled={!!busy||reportsSource==="loading"||clientsSource==="loading"} className={buttonCls}><RefreshCw size={14}/> Atualizar</button>{canWrite&&<button type="button" data-testid="new-service-report" onClick={event=>{lastDetailTrigger.current=event.currentTarget;setShowGenerate(true);}} className={buttonCls+" border-primary bg-primary font-semibold text-primary-foreground"}><FileText size={15}/> Gerar relatório</button>}</div>}/>
  <ModuleOverview title="Visão das entregas" description="Indicadores da busca e do cliente selecionado. O filtro de situação afeta apenas o histórico." actionLabel="Ver histórico" loading={reportsSource==="loading"} cards={[["Relatórios da seleção",value(summary.total)],["Rascunhos",value(summary.stages.draft)],["Entregues no portal",value(summary.stages.delivered)],["Entregas nos relatórios",value(summary.items),"Soma dos itens dos documentos, não de entregas únicas."]]}><EvidenceBreakdown title="Relatórios por situação" description="Quantidade de documentos, não de entregas únicas." source="Relatórios · seleção por cliente e busca" confirmed={reportsSource==="ready"} allowDonut initialView="donut" values={countCategories(scoped,x=>statusLabel[x.status]||"Outros")}/></ModuleOverview>

  {(reportsSource==="error"||clientsSource==="error")&&<div role="alert" className="rounded-lg border border-amber-500/30 p-3 text-sm">{reportsSource==="error"?"Não foi possível confirmar o histórico. ":""}{clientsSource==="error"?"Não foi possível confirmar os nomes dos clientes. ":""}<button type="button" onClick={load} className="text-primary underline">Tentar novamente</button></div>}
  <div className="atr-reports-workspace">
  <section id="module-details" tabIndex={-1} className="atr-module-details-anchor min-w-0 space-y-4">
   <div className="flex flex-wrap items-center justify-between gap-2"><h2 className="text-lg font-bold">Histórico de relatórios</h2>{reportsSource==="ready"&&<span className="text-sm text-muted-foreground" aria-live="polite">{filtered.length} de {reports.length} relatórios</span>}</div>
   <div className="atr-reports-filters grid min-w-0 items-end gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-2">
    <label className="relative min-w-0 text-xs text-muted-foreground">Buscar no histórico<Search size={15} className="pointer-events-none absolute bottom-3 left-3"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Título, número ou cliente" className={inputCls+" mt-1 min-w-0 pl-9"} /></label>
    <label className="min-w-0 text-xs text-muted-foreground">Cliente do histórico<select value={filterClient} onChange={e=>setFilterClient(e.target.value)} disabled={clientsSource!=="ready"} className={inputCls+" mt-1 min-w-0"}><option value="">Todos os clientes</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="min-w-0 text-xs text-muted-foreground">Situação<select value={filterStatus} onChange={e=>setFilterStatus(e.target.value)} className={inputCls+" mt-1 min-w-0"}><option value="">Todas as situações</option>{Object.entries(statusLabel).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <button type="button" className={buttonCls} disabled={!query&&!filterClient&&!filterStatus} onClick={clearFilters}>Limpar</button>
   </div>
   {reportsSource==="ready"&&!!filtered.length?<div className="atr-ops atr-reports-grid">
    {filtered.map(report=><article key={report.id} className="atr-ops-box" data-testid={"report-card-"+report.id}>
     <div className="flex flex-wrap items-center justify-between gap-2"><span className="text-xs font-medium text-muted-foreground">{report.report_number?"#"+report.report_number:"Relatório"}</span><span className="rounded-full border border-border px-2 py-1 text-[11px] font-semibold">{stateLabel(report.status)}</span></div>
     <h3 className="mt-3">{report.title||"Relatório de serviços"}</h3><p className="text-sm text-muted-foreground">{displayName(report)}</p>
     <dl className="my-3 grid gap-2 text-xs"><div><dt className="text-muted-foreground">Período coberto</dt><dd>{periodLabel(report)}</dd></div><div><dt className="text-muted-foreground">Entregas registradas</dt><dd>{report.total_items??"—"}</dd></div></dl>
     <div className="mt-auto border-t border-border pt-3"><button type="button" onClick={event=>openReport(report.id,event)} disabled={!!busy} className="atr-ops-link disabled:opacity-50">Abrir relatório <ArrowUpRight size={14} aria-hidden="true"/></button></div>
    </article>)}
   </div>:<p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{reportsSource==="loading"?"Carregando relatórios…":reportsSource==="error"?"Histórico indisponível.":reports.length?"Nenhum relatório corresponde aos filtros.":emptyHistory}</p>}
  </section>
   <aside className="atr-ops atr-reports-overview" aria-label="Resumo de apoio dos relatórios">
    <section className="atr-ops-box" aria-label="Relatórios por situação"><h3>Relatórios por situação</h3><small>Distribuição pela busca e pelo cliente. Selecione uma situação para filtrar o histórico.</small>
     {reportsSource==="error"?<p className="mt-3 text-sm">Dados dos relatórios não confirmados.</p>:reportsSource==="loading"?<p className="mt-3 text-sm">Consultando histórico…</p>:!summary.total?<p className="mt-3 text-sm">Nenhum relatório nesta seleção.</p>:<ul className="atr-reports-chart">{[...Object.entries(statusLabel),...(summary.other?[["other","Outras situações"]]:[])].map(([key,label])=>{
      const count=key==="other"?summary.other:summary.stages[key];
      return <li key={key}>{key==="other"?<div className="atr-reports-chart-row"><span>{label}</span><strong>{count}</strong><span className="atr-reports-track" aria-hidden="true"><span style={{width:(count/summary.total*100)+"%"}}/></span></div>:
       <button type="button" className="atr-reports-chart-row rounded-md px-2 py-1.5 text-left hover:bg-primary/5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary" aria-pressed={filterStatus===key} onClick={()=>selectChartStatus(key)}><span>{label}</span><strong>{count}</strong><span className="atr-reports-track" aria-hidden="true"><span style={{width:(count/summary.total*100)+"%"}}/></span></button>}</li>;
     })}</ul>}
    </section>
    <section className="atr-ops-box"><h3>Do rascunho ao portal</h3><small>Emita, baixe o PDF timbrado ou disponibilize ao cliente. Gerar um relatório não envia nada automaticamente.</small></section>
   </aside>
  </div>

  {canWrite&&<Modal open={showGenerate} hideFooter onSubmit={event=>event.preventDefault()} onClose={()=>{if(!busy){setShowGenerate(false);requestAnimationFrame(()=>lastDetailTrigger.current?.focus());}}} title="Gerar relatório de serviços" size="compact" testId="generate-service-report">
   <div className="min-w-0 space-y-4 sm:col-span-2">
    <p className="text-sm text-muted-foreground">Somente entregas concluídas e vinculadas ao cliente selecionado entram no relatório.</p>
    <label className="block text-xs text-muted-foreground">Cliente<select value={clientId} disabled={clientsSource!=="ready"} onChange={e=>setClientId(e.target.value)} className={inputCls+" mt-1"}><option value="">Selecione um cliente</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <div className="grid gap-3 sm:grid-cols-2"><label className="min-w-0 text-xs text-muted-foreground">Data inicial<input type="date" value={periodStart} onChange={e=>setPeriodStart(e.target.value)} className={inputCls+" mt-1"}/></label><label className="min-w-0 text-xs text-muted-foreground">Data final<input type="date" value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)} className={inputCls+" mt-1"}/></label></div>
    {periodInvalid&&<p role="alert" className="text-sm text-destructive">A data final deve ser igual ou posterior à inicial.</p>}
    {clientsSource!=="ready"&&<p role="status" className="text-sm text-muted-foreground">{clientsSource==="loading"?"Carregando clientes…":"Não foi possível carregar clientes. Atualize o painel e tente novamente."}</p>}
    <div className="flex flex-wrap gap-2"><button type="button" disabled={!!busy||!names.has(clientId)||periodInvalid||clientsSource!=="ready"} onClick={generate} className={buttonCls+" bg-primary font-semibold text-primary-foreground"}>{busy==="generate"?"Gerando…":"Gerar para cliente"}</button><button type="button" disabled={!!busy||!clients.length||periodInvalid||clientsSource!=="ready"} onClick={generateAll} className={buttonCls}>{busy==="all"?"Gerando em lote…":"Gerar para todos os clientes"}</button></div>
   </div>
  </Modal>}
  {selected&&<Modal open hideFooter onSubmit={event=>event.preventDefault()} onClose={closeDetail} title="Detalhes do relatório" size="normal" testId="service-report-detail">
   <div className="min-w-0 space-y-4 sm:col-span-2">
    <div className="rounded-xl border border-border bg-card p-4">
     <p className="text-xs font-semibold text-primary">{stateLabel(selected.status)}{selected.report_number?" · #"+selected.report_number:""}</p><h2 className="mt-1 break-words text-lg font-bold">{selected.title||"Relatório de serviços"}</h2>
     <p className="mt-1 break-words text-sm text-muted-foreground">{displayName(selected)} · {periodLabel(selected)}</p>{selected.summary&&<p className="mt-3 break-words text-sm leading-6">{selected.summary}</p>}
     <div className="mt-3 flex flex-wrap gap-2 print:hidden"><button type="button" onClick={print} className={buttonCls}><Download size={14}/> PDF / Imprimir</button>{canWrite&&selected.status==="draft"&&<button type="button" disabled={!!busy} onClick={()=>action(selected.id,"issue")} className={buttonCls}><CheckCircle2 size={14}/> Emitir</button>}{canWrite&&["draft","issued"].includes(selected.status)&&<button type="button" disabled={!!busy} onClick={()=>action(selected.id,"deliver")} className={buttonCls+" bg-primary font-semibold text-primary-foreground"}><Send size={14}/> Disponibilizar ao cliente</button>}{canWrite&&selected.status==="draft"&&<button type="button" disabled={!!busy} onClick={()=>remove(selected.id)} className={buttonCls+" border-destructive/30 text-destructive"}>Excluir rascunho</button>}</div>
    </div>
    {canWrite&&selected.status==="draft"&&<div className="grid min-w-0 gap-2 rounded-lg border border-dashed border-border p-3 sm:grid-cols-2 print:hidden"><label className="text-xs text-muted-foreground">Serviço / entrega adicional<input value={manualTitle} onChange={e=>setManualTitle(e.target.value)} className={inputCls+" mt-1"}/></label><label className="text-xs text-muted-foreground">Descrição visível ao cliente<input value={manualDescription} onChange={e=>setManualDescription(e.target.value)} className={inputCls+" mt-1"}/></label><label className="min-w-0 text-xs text-muted-foreground">Data da entrega<input type="date" value={manualDate} onChange={e=>setManualDate(e.target.value)} className={inputCls+" mt-1"}/></label><button type="button" disabled={!!busy||!manualTitle.trim()} onClick={addManual} className={buttonCls+" self-end justify-center"}>Adicionar entrega</button></div>}
    <section aria-label="Entregas do relatório"><h3 className="mb-2 font-semibold">Entregas registradas</h3><div className="atr-ops atr-reports-grid">{reportItems.map(item=><article key={item.id} className="atr-ops-box"><p className="mb-1 text-xs text-muted-foreground">{dateBR(item.performed_at)} · {sourceLabel[item.source_type]||"Entrega"}</p><h3>{item.title}</h3><p className="text-sm text-muted-foreground">{item.public_notes||item.description||"Sem descrição."}</p><p className="mt-2 text-xs font-medium">{item.status||"Concluído"}</p></article>)}</div>{!reportItems.length&&<p className="rounded-lg border border-border p-5 text-sm text-muted-foreground">Nenhuma entrega concluída foi encontrada no período.</p>}</section>
    <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3 text-xs text-muted-foreground"><span>Emitido: {dateBR(selected.issued_at)}</span><span>Entregue: {dateBR(selected.delivered_at)}</span><span>Total de itens: {selected.total_items??reportItems.length}</span></div>
   </div>
  </Modal>}
 </div>;
}
