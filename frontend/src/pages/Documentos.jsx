import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { FileText, FolderKanban, ClipboardCheck, Ruler, Truck, Upload, Download, Trash2, CheckCircle2, Circle, Plus, ShieldCheck, BarChart3, Users, BriefcaseBusiness, X, Printer, Search, RefreshCw } from "lucide-react";
import { http, apiError, brlFull } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser, printAtrServiceReport } from "@/lib/documents";

import { executionChecklist, searchDocuments, sourceAvailability } from "@/features/documents/model.mjs";

const SOURCES = [
  { id:"client", label:"Clientes", icon:Users, load:()=>http.get("/clients"), title:x=>x.name||x.company||"Cliente", detail:x=>[x.email,x.phone].filter(Boolean).join(" · ")||"Cadastro do cliente" },
  { id:"service", label:"Serviços", icon:BriefcaseBusiness, load:()=>http.get("/services"), title:x=>x.name||"Serviço", detail:x=>[x.category,x.base_price!=null?brlFull(x.base_price):""].filter(Boolean).join(" · ")||"Serviço cadastrado" },
  { id:"project", label:"Projetos", icon:FolderKanban, load:()=>http.get("/projects"), title:x=>x.name, detail:x=>`${x.client||"Sem cliente"} · ${x.status||"—"}` },
  { id:"proposal", label:"Propostas", icon:FileText, load:()=>http.get("/commercial/proposals"), title:x=>`#${x.number} ${x.title}`, detail:x=>`${x.client_name||"Sem cliente"} · ${x.total==null?"Valor não informado":brlFull(x.total)} · ${x.status}` },
  { id:"service_order", label:"Ordens de serviço", icon:ClipboardCheck, load:()=>http.get("/commercial/service-orders"), title:x=>`OS #${x.number} ${x.title}`, detail:x=>`${x.client_name||"Sem cliente"} · ${x.status}` },
  { id:"measurement", label:"Medições", icon:Ruler, load:()=>http.get("/measurements"), title:x=>`Medição #${x.number||"—"}`, detail:x=>`${x.amount==null?"Valor não informado":brlFull(x.amount)} · ${x.status}` },
  { id:"rental", label:"Locações", icon:Truck, load:()=>http.get("/rentals"), title:x=>`Contrato #${x.contract_number||"—"}`, detail:x=>`${x.client||"Sem cliente"} · ${x.status}` },
];

const sizeLabel=n=>n==null||!Number.isFinite(Number(n))?"Tamanho não informado":Number(n)<1024?"< 1 KB":Number(n)<1024*1024?Math.round(Number(n)/1024)+" KB":(Number(n)/(1024*1024)).toFixed(1)+" MB";

export default function Documentos(){
  const {user}=useAuth();
  const [data,setData]=useState({}),[tab,setTab]=useState("project"),[selected,setSelected]=useState(null),[attachments,setAttachments]=useState([]),[checklist,setChecklist]=useState([]),[loading,setLoading]=useState(true),[working,setWorking]=useState("");
  const [reportOpen,setReportOpen]=useState(false);
  const [checklistOpen,setChecklistOpen]=useState(false),[checklistTitle,setChecklistTitle]=useState("");
  const [statuses,setStatuses]=useState({}),[filesState,setFilesState]=useState("idle"),[checkState,setCheckState]=useState("idle");
  const [query,setQuery]=useState(""),[visible,setVisible]=useState(12);
  const requests=useRef({list:0,detail:0,mutation:false});
  const [reportForm,setReportForm]=useState({title:"Relatório de Gestão",client:"",period:"",objective:"",summary:"",deliveries:"",notes:""});
  const source=SOURCES.find(x=>x.id===tab)||SOURCES[0];
  const items=useMemo(()=>Array.isArray(data[tab])?data[tab]:[],[data,tab]);
  const shown=useMemo(()=>searchDocuments(items,query,source.title,source.detail),[items,query,source]);
  const progress=useMemo(()=>executionChecklist(checklist),[checklist]);
  const isAtrStudio=/atr\s*studio/i.test(String(user?.tenant?.name||user?.tenant_name||""));

  async function loadAll(){
    const version=++requests.current.list;
    setLoading(true);
    const results=await Promise.allSettled(SOURCES.map(s=>s.load()));
    if(version!==requests.current.list)return;
    const rows={},states={};
    results.forEach((result,index)=>{const id=SOURCES[index].id;states[id]=sourceAvailability(result);rows[id]=states[id]==="ready"?result.value.data:[];});
    setData(rows);setStatuses(states);setLoading(false);
  }
  useEffect(()=>{const guard=requests.current;loadAll();return()=>{guard.list++;guard.detail++;};},[]);
  function pickTab(id){
    if(id===tab||requests.current.mutation)return;
    requests.current.detail++;
    setTab(id);setSelected(null);setAttachments([]);setChecklist([]);setQuery("");setVisible(12);setFilesState("idle");setCheckState("idle");
  }
  async function loadRelated(item,kind=tab){
    const version=++requests.current.detail;
    setSelected(item);setAttachments([]);setChecklist([]);setFilesState("loading");setCheckState(kind==="service_order"?"loading":"idle");
    const fileReq=http.get("/files/attachments",{params:{entity_type:kind,entity_id:item.id}});
    const related=kind==="service_order"?[fileReq,http.get(`/files/service-orders/${item.id}/checklist`)]:[fileReq];
    const [fileResult,checkResult]=await Promise.allSettled(related);
    if(version!==requests.current.detail)return;
    const fStatus=sourceAvailability(fileResult);
    setAttachments(fStatus==="ready"?fileResult.value.data:[]);setFilesState(fStatus);
    if(checkResult){const cStatus=sourceAvailability(checkResult);setChecklist(cStatus==="ready"?checkResult.value.data:[]);setCheckState(cStatus);}
  }
  async function mutate(action,request,notice){
    if(requests.current.mutation||!selected)return false;
    requests.current.mutation=true;setWorking(action);
    try{await request();await loadRelated(selected);if(notice)toast.success(notice);return true;}
    catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível concluir a alteração."));return false;}
    finally{requests.current.mutation=false;setWorking("");}
  }
  const upload=async(e)=>{
    const file=e.target.files?.[0];e.target.value="";
    if(!file||!selected||filesState!=="ready")return;
    if(file.size>15*1024*1024){toast.error("O arquivo precisa ter até 15 MB.");return;}
    const form=new FormData();form.append("entity_type",tab);form.append("entity_id",selected.id);form.append("file",file);
    await mutate("upload",()=>http.post("/files/attachments",form,{headers:{"Content-Type":"multipart/form-data"}}),"Arquivo anexado");
  };
  const download=async(file)=>{try{const {data}=await http.get(`/files/attachments/${file.id}`);if(data?.url)window.open(data.url,"_blank","noopener,noreferrer");else toast.error("Link do arquivo indisponível.");}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível abrir o arquivo."))}};
  const removeAttachment=file=>{if(!working&&window.confirm(`Excluir ${file.file_name}?`))mutate("delete",()=>http.delete(`/files/attachments/${file.id}`),"Arquivo removido");};
  const addChecklist=async event=>{
    event.preventDefault();
    if(checkState!=="ready"||!checklistTitle.trim()||!selected)return;
    if(await mutate("item",()=>http.post(`/files/service-orders/${selected.id}/checklist`,{label:checklistTitle.trim(),sort_order:checklist.length})))setChecklistOpen(false);
  };
  const toggleChecklist=item=>mutate("item",()=>http.put(`/files/service-orders/${selected.id}/checklist/${item.id}`,{is_done:!item.is_done}));
  const removeChecklist=item=>{if(!working&&window.confirm("Remover este item do checklist?"))mutate("item",()=>http.delete(`/files/service-orders/${selected.id}/checklist/${item.id}`));};

  const openReport=()=>{
    if(!selected||!isAtrStudio)return;
    const now=new Date();
    const period=now.toLocaleDateString("pt-BR",{month:"long",year:"numeric"});
    const client=selected.client_name||selected.client||selected.company||selected.name||"";
    setReportForm({
      title:`Relatório de ${source.label}`,
      client,
      period:period.charAt(0).toUpperCase()+period.slice(1),
      objective:`Consolidar as atividades, entregas e resultados de ${source.label.toLowerCase()} no período.`,
      summary:"",
      deliveries:"",
      notes:"",
    });
    setReportOpen(true);
  };
  const generateReport=()=>{
    if(!reportForm.client.trim())return toast.error("Informe o cliente do relatório.");
    const deliveries=reportForm.deliveries.split("\n").map(line=>line.trim()).filter(Boolean).map(line=>{const [activity,result,status]=line.split("|").map(value=>value?.trim());return {activity,result:result||"Resultado não informado",status:status||"Situação não informada"}});
    try{
      printAtrServiceReport({
        title:reportForm.title,
        client:reportForm.client,
        period:reportForm.period,
        objective:reportForm.objective,
        summary:reportForm.summary,
        deliveries,
        notes:reportForm.notes,
        issuer:documentIssuerFromUser(user),
        responsible:user?.name||user?.full_name||"ATR Studio",
      });
    }catch(err){toast.error(err.message||"Não foi possível gerar o relatório.")}
  };

  return <div className="rise min-w-0 space-y-6" data-testid="documentos-page">
    <PageHeader title="Documentos & Execução" subtitle="Encontre arquivos privados e acompanhe checklists de ordens de serviço por registro." action={<button type="button" onClick={loadAll} disabled={loading||!!working} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw size={14}/> Atualizar registros</button>} />
    <ModuleOverview title="Central de documentos e execução" actionLabel="Ver registros" description="Contagens da categoria e do registro selecionados. Um traço indica informação indisponível ou não aplicável."
      loading={loading} cards={[["Registros em "+source.label,statuses[tab]==="ready"?items.length:null],["Arquivos do registro",filesState==="ready"?attachments.length:null],["Itens concluídos",checkState==="ready"?progress.done:null],["Itens pendentes",checkState==="ready"?progress.remaining:null]]}>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4" aria-label="Categorias de documentos">{SOURCES.map(({id,label,icon:Icon})=>{
        const state=statuses[id];
        return <button type="button" key={id} onClick={()=>pickTab(id)} disabled={!!working} aria-pressed={tab===id} data-testid={"documents-tab-"+id} className={"atr-ops-box flex min-w-0 items-center gap-3 text-left disabled:opacity-50 "+(tab===id?"ring-1 ring-primary":"hover:border-primary/50")}>
          <Icon size={16} className="shrink-0 text-primary" aria-hidden="true"/><span className="min-w-0"><strong className="block text-sm">{label}</strong><small className="text-xs text-muted-foreground">{loading?"Consultando…":state==="ready"?data[id].length+" registros":state==="restricted"?"Sem acesso":"Indisponível"}</small></span>
        </button>;
      })}</div>
    </ModuleOverview>
    <div id="module-details" tabIndex={-1} className="atr-module-details-anchor grid min-w-0 gap-4 xl:grid-cols-[minmax(0,.9fr)_minmax(0,1.1fr)]" aria-label="Registros e arquivos">
      <section className="min-w-0 rounded-xl border border-border bg-card p-3 sm:p-4"><div className="mb-3"><h2 className="font-semibold">{source.label}</h2><p className="mt-1 text-xs text-muted-foreground">Selecione um registro para ver arquivos e execução.</p></div>
        <div className="relative mb-3"><Search size={15} className="pointer-events-none absolute left-3 top-3 text-muted-foreground"/><input aria-label={"Buscar em "+source.label} value={query} onChange={event=>{setQuery(event.target.value);setVisible(12);}} placeholder="Buscar nesta categoria" className={inputCls+" min-w-0 pl-9"}/></div>
        {!loading&&statuses[tab]==="error"?<p role="alert" className="rounded-md border border-amber-500/30 p-3 text-sm">Não foi possível carregar {source.label}. <button type="button" onClick={loadAll} className="text-primary underline">Tentar novamente</button></p>:!loading&&statuses[tab]==="restricted"?<p className="p-3 text-sm text-muted-foreground">Seu perfil não tem acesso a esta categoria.</p>:loading?<p className="p-3 text-sm text-muted-foreground">Carregando registros…</p>:!shown.length?<p className="p-3 text-sm text-muted-foreground">{items.length?"Nenhum registro corresponde à busca.":"Nenhum registro nesta categoria."}</p>:<div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
         {shown.slice(0,visible).map(item=><button type="button" key={item.id} onClick={()=>loadRelated(item)} disabled={!!working} aria-pressed={selected?.id===item.id} data-testid={"document-entity-"+item.id} className={"min-w-0 break-words rounded-lg border border-border p-3 text-left hover:border-primary/50 disabled:opacity-50 "+(selected?.id===item.id?"bg-primary/10 ring-1 ring-primary":"bg-background")}><p className="text-sm font-semibold">{source.title(item)}</p><p className="mt-1 text-xs text-muted-foreground">{source.detail(item)}</p></button>)}
        </div>}
        {shown.length>visible&&<button type="button" onClick={()=>setVisible(current=>current+12)} className="mt-3 rounded-md border border-border px-3 py-2 text-sm">Mostrar mais ({shown.length-visible})</button>}
      </section>
      <section className="min-w-0 space-y-4">{selected?<><div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">{source.label} · registro selecionado</p><h2 className="mt-1 break-words text-base font-bold">{source.title(selected)}</h2></div> {isAtrStudio&&<div className="rounded-xl border border-primary/25 bg-primary/5 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="flex items-center gap-2 text-primary"><BarChart3 size={16}/><h2 className="font-display font-semibold">Relatório timbrado ATR Studio</h2></div><p className="mt-1 text-xs text-muted-foreground">Gere um PDF para qualquer cliente, serviço ou registro selecionado.</p></div><button onClick={openReport} data-testid="atr-report-open" className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"><Printer size={14}/>Gerar relatório</button></div></div>} <div className="rounded-xl border border-border bg-card"><div className="flex flex-wrap items-center justify-between gap-3 border-b border-border p-4"><div><h2 className="font-display font-semibold">Arquivos privados</h2><p className="mt-1 text-xs text-muted-foreground">PDF, imagens, Word, Excel e texto · máximo 15 MB.</p></div><label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground" data-testid="attachment-upload-button"><Upload size={14}/>{working==="upload"?"Enviando…":"Anexar arquivo"}<input type="file" className="hidden" disabled={!!working||filesState!=="ready"} onChange={upload} accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx"/></label></div><div className="divide-y divide-border">{attachments.map(file=><div key={file.id} className="flex items-center gap-3 p-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><FileText size={16}/></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{file.file_name}</p><p className="mt-1 text-[10px] text-muted-foreground">{sizeLabel(file.size_bytes)} · {new Date(file.created_at).toLocaleString("pt-BR")}</p></div><button aria-label={"Abrir "+file.file_name} disabled={!!working} onClick={()=>download(file)} data-testid={`attachment-download-${file.id}`} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-primary"><Download size={14}/></button><button aria-label={"Excluir "+file.file_name} disabled={!!working} onClick={()=>removeAttachment(file)} data-testid={`attachment-delete-${file.id}`} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive"><Trash2 size={14}/></button></div>)}{filesState!=="ready"?<p className="p-4 text-sm text-muted-foreground">{filesState==="loading"?"Consultando arquivos…":filesState==="restricted"?"Sem acesso aos arquivos deste registro.":"Não foi possível confirmar os arquivos."}</p>:!attachments.length&&<div className="p-8 text-center"><ShieldCheck size={22} className="mx-auto text-primary"/><p className="mt-2 text-xs text-muted-foreground">Nenhum arquivo anexado. O armazenamento é privado por empresa.</p></div>}</div></div>
      {tab==="service_order"&&<div className="rounded-xl border border-border bg-card"><div className="flex items-center justify-between border-b border-border p-4"><div><h2 className="font-display font-semibold">Checklist da OS</h2><p className="mt-1 text-xs text-muted-foreground">Cada conclusão registra usuário e horário.</p></div><button type="button" disabled={!!working||checkState!=="ready"} onClick={()=>{setChecklistTitle("");setChecklistOpen(true);}} data-testid="checklist-add-button" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary"><Plus size={14}/> Novo item</button></div>{checkState==="ready"&&progress.percent!==null&&<div className="border-b border-border p-4" data-testid="documents-checklist-progress"><p className="mb-2 text-xs font-semibold">{progress.done} de {progress.total} concluídos · {progress.percent}%</p><progress className="block h-2 w-full accent-primary" aria-label="Progresso do checklist" max={progress.total} value={progress.done}/></div>}<div className="divide-y divide-border">{checklist.map(item=><div key={item.id} className="flex items-start gap-3 p-4"><button aria-label={item.is_done?"Reabrir "+item.label:"Concluir "+item.label} disabled={!!working} onClick={()=>toggleChecklist(item)} data-testid={`checklist-toggle-${item.id}`} className={`mt-0.5 ${item.is_done?"text-primary":"text-muted-foreground"}`}>{item.is_done?<CheckCircle2 size={18}/>:<Circle size={18}/>}</button><div className="min-w-0 flex-1"><p className={`text-sm font-medium ${item.is_done?"line-through text-muted-foreground":""}`}>{item.label}</p>{item.completed_at&&<p className="mt-1 text-[10px] text-muted-foreground">Concluído em {new Date(item.completed_at).toLocaleString("pt-BR")}</p>}</div><button aria-label={"Remover "+item.label} disabled={!!working} onClick={()=>removeChecklist(item)} data-testid={`checklist-delete-${item.id}`} className="text-muted-foreground hover:text-destructive"><Trash2 size={14}/></button></div>)}{checkState!=="ready"?<p className="p-4 text-sm text-muted-foreground">{checkState==="loading"?"Consultando checklist…":checkState==="restricted"?"Sem acesso a este checklist.":"Não foi possível confirmar o checklist."}</p>:!checklist.length&&<p className="p-8 text-center text-xs text-muted-foreground">Nenhum item no checklist.</p>}</div>{selected.accepted_at&&<div className="border-t border-border bg-primary/5 p-4 text-xs"><p className="font-semibold text-primary">Aceite registrado</p><p className="mt-1 text-muted-foreground">{selected.accepted_by_name||"Cliente"} · {new Date(selected.accepted_at).toLocaleString("pt-BR")}{selected.acceptance_source?` · ${selected.acceptance_source}`:""}</p></div>}</div>}</>:<div className="rounded-xl border border-dashed border-border bg-card p-12 text-center"><FileText size={26} className="mx-auto text-primary"/><h2 className="mt-3 font-display font-semibold">Selecione um registro</h2><p className="mt-2 text-sm text-muted-foreground">Os arquivos e ações disponíveis respeitam as permissões do módulo e a empresa ativa.</p></div>}</section>
    </div>
    <Modal open={checklistOpen} onClose={()=>{if(!working)setChecklistOpen(false);}} onSubmit={addChecklist} title="Novo item do checklist" size="compact" submitLabel={working?"Salvando…":"Adicionar item"} testId="documents-new-checklist-item"><Field label="Descrição do item" span><input required maxLength={240} value={checklistTitle} onChange={event=>setChecklistTitle(event.target.value)} className={inputCls}/></Field></Modal>
    {reportOpen&&isAtrStudio&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"><div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl"><div className="sticky top-0 flex items-center justify-between border-b border-border bg-card p-5"><div><h2 className="font-display text-lg font-semibold">Relatório timbrado ATR Studio</h2><p className="mt-1 text-xs text-muted-foreground">Modelo reutilizável para todos os serviços e clientes.</p></div><button onClick={()=>setReportOpen(false)} className="rounded-md border border-border p-2 text-muted-foreground hover:text-foreground"><X size={16}/></button></div><div className="grid gap-4 p-5 md:grid-cols-2"><label className="grid gap-1 text-xs font-semibold">Título<input value={reportForm.title} onChange={e=>setReportForm({...reportForm,title:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold">Cliente<input value={reportForm.client} onChange={e=>setReportForm({...reportForm,client:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Período<input value={reportForm.period} onChange={e=>setReportForm({...reportForm,period:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Objetivo<textarea rows={3} value={reportForm.objective} onChange={e=>setReportForm({...reportForm,objective:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Entregas <span className="font-normal text-muted-foreground">Uma por linha: Serviço | Resultado | Status</span><textarea rows={6} value={reportForm.deliveries} onChange={e=>setReportForm({...reportForm,deliveries:e.target.value})} placeholder="Gestão de Instagram | 12 publicações realizadas | Concluído" className="rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Resumo executivo<textarea rows={4} value={reportForm.summary} onChange={e=>setReportForm({...reportForm,summary:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Observações<textarea rows={3} value={reportForm.notes} onChange={e=>setReportForm({...reportForm,notes:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label></div><div className="flex justify-end gap-2 border-t border-border p-5"><button onClick={()=>setReportOpen(false)} className="rounded-md border border-border px-4 py-2 text-sm font-semibold">Cancelar</button><button onClick={generateReport} data-testid="atr-report-generate" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Printer size={15}/>Abrir PDF</button></div></div></div>}
  </div>;
}
