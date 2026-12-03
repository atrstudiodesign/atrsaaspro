import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { FileText, FolderKanban, ClipboardCheck, Ruler, Truck, Upload, Download, Trash2, CheckCircle2, Circle, Plus, ShieldCheck, BarChart3, Users, BriefcaseBusiness, X, Printer } from "lucide-react";
import { http, apiError, brlFull } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser, printAtrServiceReport } from "@/lib/documents";

const SOURCES = [
  { id:"client", label:"Clientes", icon:Users, load:()=>http.get("/clients"), title:x=>x.name||x.company||"Cliente", detail:x=>[x.email,x.phone].filter(Boolean).join(" · ")||"Cadastro do cliente" },
  { id:"service", label:"Serviços", icon:BriefcaseBusiness, load:()=>http.get("/services"), title:x=>x.name||"Serviço", detail:x=>[x.category,x.price!=null?brlFull(x.price):""].filter(Boolean).join(" · ")||"Serviço cadastrado" },
  { id:"project", label:"Projetos", icon:FolderKanban, load:()=>http.get("/projects"), title:x=>x.name, detail:x=>`${x.client||"Sem cliente"} · ${x.status||"—"}` },
  { id:"proposal", label:"Propostas", icon:FileText, load:()=>http.get("/commercial/proposals"), title:x=>`#${x.number} ${x.title}`, detail:x=>`${x.client_name||"Sem cliente"} · ${brlFull(x.total)} · ${x.status}` },
  { id:"service_order", label:"Ordens de serviço", icon:ClipboardCheck, load:()=>http.get("/commercial/service-orders"), title:x=>`OS #${x.number} ${x.title}`, detail:x=>`${x.client_name||"Sem cliente"} · ${x.status}` },
  { id:"measurement", label:"Medições", icon:Ruler, load:()=>http.get("/measurements"), title:x=>`Medição #${x.number||"—"}`, detail:x=>`${brlFull(x.amount)} · ${x.status}` },
  { id:"rental", label:"Locações", icon:Truck, load:()=>http.get("/rentals"), title:x=>`Contrato #${x.contract_number||"—"}`, detail:x=>`${x.client||"Sem cliente"} · ${x.status}` },
];

const sizeLabel = (n) => Number(n||0) < 1024*1024 ? `${Math.max(1,Math.round(Number(n||0)/1024))} KB` : `${(Number(n||0)/(1024*1024)).toFixed(1)} MB`;

export default function Documentos(){
  const {user}=useAuth();
  const [data,setData]=useState({}),[tab,setTab]=useState("project"),[selected,setSelected]=useState(null),[attachments,setAttachments]=useState([]),[checklist,setChecklist]=useState([]),[loading,setLoading]=useState(true),[working,setWorking]=useState("");
  const [reportOpen,setReportOpen]=useState(false);
  const [reportForm,setReportForm]=useState({title:"Relatório de Gestão",client:"",period:"",objective:"",summary:"",deliveries:"",notes:""});
  const source=SOURCES.find(x=>x.id===tab)||SOURCES[0];
  const items=useMemo(()=>Array.isArray(data[tab])?data[tab]:[],[data,tab]);
  const isAtrStudio=/atr\s*studio/i.test(String(user?.tenant?.name||user?.tenant_name||""));

  const loadAll=async()=>{setLoading(true);const results=await Promise.allSettled(SOURCES.map(s=>s.load()));const next={};results.forEach((r,i)=>{next[SOURCES[i].id]=r.status==="fulfilled"&&Array.isArray(r.value.data)?r.value.data:[]});setData(next);setLoading(false)};
  useEffect(()=>{loadAll()},[]);
  useEffect(()=>{setSelected(null);setAttachments([]);setChecklist([])},[tab]);

  const loadRelated=async(item)=>{setSelected(item);setWorking("load");try{const {data:a}=await http.get("/files/attachments",{params:{entity_type:tab,entity_id:item.id}});setAttachments(Array.isArray(a)?a:[]);if(tab==="service_order"){const {data:c}=await http.get(`/files/service-orders/${item.id}/checklist`);setChecklist(Array.isArray(c)?c:[])}else setChecklist([])}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível carregar os documentos."))}finally{setWorking("")}};
  const upload=async(e)=>{const file=e.target.files?.[0];e.target.value="";if(!file||!selected)return;const form=new FormData();form.append("entity_type",tab);form.append("entity_id",selected.id);form.append("file",file);setWorking("upload");try{await http.post("/files/attachments",form,{headers:{"Content-Type":"multipart/form-data"}});await loadRelated(selected);toast.success("Arquivo enviado com segurança")}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível enviar o arquivo."))}finally{setWorking("")}};
  const download=async(file)=>{try{const {data}=await http.get(`/files/attachments/${file.id}`);if(data?.url)window.open(data.url,"_blank","noopener,noreferrer")}catch(err){toast.error(apiError(err.response?.data?.error,"Não foi possível abrir o arquivo."))}};
  const removeAttachment=async(file)=>{if(!window.confirm(`Excluir ${file.file_name}?`))return;try{await http.delete(`/files/attachments/${file.id}`);await loadRelated(selected);toast.success("Arquivo removido") }catch(err){toast.error(apiError(err.response?.data?.error))}};
  const addChecklist=async()=>{if(!selected)return;const label=window.prompt("Novo item do checklist");if(!label?.trim())return;try{await http.post(`/files/service-orders/${selected.id}/checklist`,{label:label.trim(),sort_order:checklist.length});await loadRelated(selected)}catch(err){toast.error(apiError(err.response?.data?.error))}};
  const toggleChecklist=async(item)=>{try{await http.put(`/files/service-orders/${selected.id}/checklist/${item.id}`,{is_done:!item.is_done});await loadRelated(selected)}catch(err){toast.error(apiError(err.response?.data?.error))}};
  const removeChecklist=async(item)=>{try{await http.delete(`/files/service-orders/${selected.id}/checklist/${item.id}`);await loadRelated(selected)}catch(err){toast.error(apiError(err.response?.data?.error))}};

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
    const deliveries=reportForm.deliveries.split("\n").map(line=>line.trim()).filter(Boolean).map(line=>{const [activity,result,status]=line.split("|").map(value=>value?.trim());return {activity,result:result||"Realizado conforme escopo",status:status||"Concluído"}});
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

  if(loading)return <div className="py-20 text-center text-sm text-muted-foreground">Carregando documentos e execução…</div>;
  return <div className="rise space-y-6" data-testid="documentos-page">
    <PageHeader title="Documentos & Execução" subtitle="Arquivos privados por empresa, checklists de OS e rastreabilidade operacional em um único lugar." />
  <ModuleOverview loading={loading} cards={[["Registros disponíveis nesta aba",countRows(items)],["Anexos do registro aberto",selected?countRows(attachments):null],["Itens do checklist aberto",selected?countRows(checklist):null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

    <div className="rounded-xl border border-border bg-card p-3"><div className="flex flex-wrap gap-2">{SOURCES.map(({id,label,icon:Icon})=><button key={id} onClick={()=>setTab(id)} data-testid={`documents-tab-${id}`} className={`inline-flex items-center gap-2 rounded-md px-3 py-2 text-xs font-semibold ${tab===id?"bg-primary text-primary-foreground":"border border-border bg-background text-muted-foreground hover:text-foreground"}`}><Icon size={14}/>{label}<span className="font-mono text-[10px] opacity-70">{Array.isArray(data[id])?data[id].length:0}</span></button>)}</div></div>
    <div className="grid gap-4 xl:grid-cols-[.9fr_1.1fr]">
      <section className="rounded-xl border border-border bg-card"><div className="border-b border-border p-4"><h2 className="font-display font-semibold">{source.label}</h2><p className="mt-1 text-xs text-muted-foreground">Selecione um registro para ver arquivos e execução.</p></div><div className="max-h-[620px] overflow-y-auto divide-y divide-border">{items.map(item=><button key={item.id} onClick={()=>loadRelated(item)} data-testid={`document-entity-${item.id}`} className={`block w-full px-4 py-3 text-left hover:bg-secondary/40 ${selected?.id===item.id?"bg-primary/5 ring-1 ring-inset ring-primary/15":""}`}><p className="text-sm font-semibold">{source.title(item)}</p><p className="mt-1 text-xs text-muted-foreground">{source.detail(item)}</p></button>)}{!items.length&&<p className="p-8 text-center text-sm text-muted-foreground">Nenhum registro disponível para seu acesso.</p>}</div></section>
      <section className="space-y-4">{selected?<> {isAtrStudio&&<div className="rounded-xl border border-primary/25 bg-primary/5 p-4"><div className="flex flex-wrap items-center justify-between gap-3"><div><div className="flex items-center gap-2 text-primary"><BarChart3 size={16}/><h2 className="font-display font-semibold">Relatório timbrado ATR Studio</h2></div><p className="mt-1 text-xs text-muted-foreground">Gere um PDF para qualquer cliente, serviço ou registro selecionado.</p></div><button onClick={openReport} data-testid="atr-report-open" className="inline-flex items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground"><Printer size={14}/>Gerar relatório</button></div></div>} <div className="rounded-xl border border-border bg-card"><div className="flex items-center justify-between gap-3 border-b border-border p-4"><div><h2 className="font-display font-semibold">Arquivos privados</h2><p className="mt-1 text-xs text-muted-foreground">PDF, imagens, Word, Excel e texto · máximo 15 MB.</p></div><label className="inline-flex cursor-pointer items-center gap-2 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground" data-testid="attachment-upload-button"><Upload size={14}/>{working==="upload"?"Enviando…":"Anexar arquivo"}<input type="file" className="hidden" disabled={working==="upload"} onChange={upload} accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.docx,.xlsx"/></label></div><div className="divide-y divide-border">{attachments.map(file=><div key={file.id} className="flex items-center gap-3 p-4"><div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary"><FileText size={16}/></div><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold">{file.file_name}</p><p className="mt-1 text-[10px] text-muted-foreground">{sizeLabel(file.size_bytes)} · {new Date(file.created_at).toLocaleString("pt-BR")}</p></div><button onClick={()=>download(file)} data-testid={`attachment-download-${file.id}`} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-primary"><Download size={14}/></button><button onClick={()=>removeAttachment(file)} data-testid={`attachment-delete-${file.id}`} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive"><Trash2 size={14}/></button></div>)}{!attachments.length&&<div className="p-8 text-center"><ShieldCheck size={22} className="mx-auto text-primary"/><p className="mt-2 text-xs text-muted-foreground">Nenhum arquivo anexado. O armazenamento é privado por empresa.</p></div>}</div></div>
      {tab==="service_order"&&<div className="rounded-xl border border-border bg-card"><div className="flex items-center justify-between border-b border-border p-4"><div><h2 className="font-display font-semibold">Checklist da OS</h2><p className="mt-1 text-xs text-muted-foreground">Cada conclusão registra usuário e horário.</p></div><button onClick={addChecklist} data-testid="checklist-add-button" className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary"><Plus size={14}/>Item</button></div><div className="divide-y divide-border">{checklist.map(item=><div key={item.id} className="flex items-start gap-3 p-4"><button onClick={()=>toggleChecklist(item)} data-testid={`checklist-toggle-${item.id}`} className={`mt-0.5 ${item.is_done?"text-primary":"text-muted-foreground"}`}>{item.is_done?<CheckCircle2 size={18}/>:<Circle size={18}/>}</button><div className="min-w-0 flex-1"><p className={`text-sm font-medium ${item.is_done?"line-through text-muted-foreground":""}`}>{item.label}</p>{item.completed_at&&<p className="mt-1 text-[10px] text-muted-foreground">Concluído em {new Date(item.completed_at).toLocaleString("pt-BR")}</p>}</div><button onClick={()=>removeChecklist(item)} data-testid={`checklist-delete-${item.id}`} className="text-muted-foreground hover:text-destructive"><Trash2 size={14}/></button></div>)}{!checklist.length&&<p className="p-8 text-center text-xs text-muted-foreground">Nenhum item no checklist.</p>}</div>{selected.accepted_at&&<div className="border-t border-border bg-primary/5 p-4 text-xs"><p className="font-semibold text-primary">Aceite registrado</p><p className="mt-1 text-muted-foreground">{selected.accepted_by_name||"Cliente"} · {new Date(selected.accepted_at).toLocaleString("pt-BR")}{selected.acceptance_source?` · ${selected.acceptance_source}`:""}</p></div>}</div>}</>:<div className="rounded-xl border border-dashed border-border bg-card p-12 text-center"><FileText size={26} className="mx-auto text-primary"/><h2 className="mt-3 font-display font-semibold">Selecione um registro</h2><p className="mt-2 text-sm text-muted-foreground">Os arquivos e ações disponíveis respeitam as permissões do módulo e a empresa ativa.</p></div>}</section>
    </div>
    {reportOpen&&isAtrStudio&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"><div className="max-h-[92vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl"><div className="sticky top-0 flex items-center justify-between border-b border-border bg-card p-5"><div><h2 className="font-display text-lg font-semibold">Relatório timbrado ATR Studio</h2><p className="mt-1 text-xs text-muted-foreground">Modelo reutilizável para todos os serviços e clientes.</p></div><button onClick={()=>setReportOpen(false)} className="rounded-md border border-border p-2 text-muted-foreground hover:text-foreground"><X size={16}/></button></div><div className="grid gap-4 p-5 md:grid-cols-2"><label className="grid gap-1 text-xs font-semibold">Título<input value={reportForm.title} onChange={e=>setReportForm({...reportForm,title:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold">Cliente<input value={reportForm.client} onChange={e=>setReportForm({...reportForm,client:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Período<input value={reportForm.period} onChange={e=>setReportForm({...reportForm,period:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Objetivo<textarea rows={3} value={reportForm.objective} onChange={e=>setReportForm({...reportForm,objective:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Entregas <span className="font-normal text-muted-foreground">Uma por linha: Serviço | Resultado | Status</span><textarea rows={6} value={reportForm.deliveries} onChange={e=>setReportForm({...reportForm,deliveries:e.target.value})} placeholder="Gestão de Instagram | 12 publicações realizadas | Concluído" className="rounded-md border border-border bg-background px-3 py-2 font-mono text-xs"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Resumo executivo<textarea rows={4} value={reportForm.summary} onChange={e=>setReportForm({...reportForm,summary:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label><label className="grid gap-1 text-xs font-semibold md:col-span-2">Observações<textarea rows={3} value={reportForm.notes} onChange={e=>setReportForm({...reportForm,notes:e.target.value})} className="rounded-md border border-border bg-background px-3 py-2 text-sm"/></label></div><div className="flex justify-end gap-2 border-t border-border p-5"><button onClick={()=>setReportOpen(false)} className="rounded-md border border-border px-4 py-2 text-sm font-semibold">Cancelar</button><button onClick={generateReport} data-testid="atr-report-generate" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Printer size={15}/>Abrir PDF</button></div></div></div>}
  </div>;
}
