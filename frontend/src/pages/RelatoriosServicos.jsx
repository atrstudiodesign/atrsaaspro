import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { FileText, RefreshCw, Download, Send, CheckCircle2, Clock3, Users, ClipboardList } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { PageHeader, inputCls } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser, printAtrServiceReport } from "@/lib/documents";

const statusLabel={draft:"Rascunho",issued:"Emitido",delivered:"Entregue ao cliente",archived:"Arquivado"};
const dateBR=(value)=>value?new Date(String(value).length===10?String(value)+"T12:00:00":value).toLocaleDateString("pt-BR"):"—";
const periodLabel=(r)=>r.period_start||r.period_end?dateBR(r.period_start)+" a "+dateBR(r.period_end):"Todo o histórico";
const sourceLabel={project:"Projeto",task:"Atividade",service_order:"Ordem de serviço",ticket:"Atendimento",manual:"Registro manual"};
function Kpi({label,value,icon:Icon}){return <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-center justify-between gap-3"><div><p className="text-xs text-muted-foreground">{label}</p><p className="mt-2 text-2xl font-bold">{value}</p></div><Icon size={19} className="text-primary"/></div></div>}
export default function RelatoriosServicos(){
 const {user}=useAuth();
 const [clients,setClients]=useState([]),[reports,setReports]=useState([]),[selected,setSelected]=useState(null);
 const [clientId,setClientId]=useState(""),[periodStart,setPeriodStart]=useState(""),[periodEnd,setPeriodEnd]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState("");
 const [manualTitle,setManualTitle]=useState(""),[manualDescription,setManualDescription]=useState(""),[manualDate,setManualDate]=useState("");
 const [pupilaReportOpen,setPupilaReportOpen]=useState(false);
 const [pupilaPostMetrics,setPupilaPostMetrics]=useState({period:"Período do resumo encaminhado (data não especificada)",postsPublished:"",reach:"",likes:"",comments:"",shares:"",clicks:""});
 const load=async()=>{setLoading(true);try{const [c,r]=await Promise.all([http.get("/service-reports/clients"),http.get("/service-reports/reports")]);setClients(Array.isArray(c.data)?c.data:[]);setReports(Array.isArray(r.data)?r.data:[]);}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível carregar os relatórios."));}finally{setLoading(false);}};
 useEffect(()=>{load();},[]);
 const openReport=async(id)=>{setBusy("detail");try{const {data}=await http.get("/service-reports/reports/"+id);setSelected(data);}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível abrir o relatório."));}finally{setBusy("");}};
 const generate=async(targetClient=clientId)=>{if(!targetClient){toast.error("Selecione um cliente.");return null;}setBusy("generate");try{const {data}=await http.post("/service-reports/reports",{client_id:targetClient,period_start:periodStart||null,period_end:periodEnd||null});setSelected(data);await load();toast.success("Relatório gerado como rascunho com dados operacionais vinculados.");return data;}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível gerar o relatório."));return null;}finally{setBusy("");}};
 const generateAll=async()=>{if(!clients.length)return;setBusy("all");let ok=0,fail=0;for(const client of clients){try{await http.post("/service-reports/reports",{client_id:client.id,period_start:periodStart||null,period_end:periodEnd||null});ok++;}catch(_){fail++;}}await load();setBusy("");toast.success("Geração em lote concluída: "+ok+" criado(s), "+fail+" com falha.");};
 const action=async(id,kind)=>{setBusy(kind);try{const {data}=await http.post("/service-reports/reports/"+id+"/"+kind,{});setSelected(data);await load();toast.success(kind==="deliver"?"Relatório disponibilizado no portal do cliente.":"Relatório emitido.");}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível atualizar o relatório."));}finally{setBusy("");}};
 const remove=async(id)=>{if(!window.confirm("Excluir este rascunho?"))return;try{await http.delete("/service-reports/reports/"+id);setSelected(null);await load();toast.success("Rascunho excluído.");}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível excluir o rascunho."));}};
 const addManual=async()=>{if(!selected||!manualTitle.trim())return;setBusy("manual");try{const {data}=await http.post("/service-reports/reports/"+selected.id+"/items",{title:manualTitle,description:manualDescription,performed_at:manualDate||new Date().toISOString()});setSelected(data);setManualTitle("");setManualDescription("");setManualDate("");await load();toast.success("Entrega adicionada ao relatório.");}catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível adicionar a entrega."));}finally{setBusy("");}};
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
   client:selected.clients?.name||clientName(selected),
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
 const filtered=useMemo(()=>reports,[reports]);
 const openPupilaMetricsReport=()=>{
  const pupila=clients.find(client=>/pupila/i.test(String(client.name||client.company||"")));
  if(!pupila){toast.error("Ótica Pupila não foi encontrada na carteira desta empresa.");return;}
  setClientId(pupila.id);
  setPupilaPostMetrics({
   period:"Período do resumo encaminhado (data não especificada)",
   postsPublished:"",reach:"",likes:"",comments:"",shares:"",clicks:"",
  });
  setPupilaReportOpen(true);
 };
 const generatePupilaMetricsReport=async()=>{
  const pupila=clients.find(client=>client.id===clientId&&/pupila/i.test(String(client.name||client.company||"")))
    ||clients.find(client=>/pupila/i.test(String(client.name||client.company||"")));
  if(!pupila){toast.error("Ótica Pupila não foi encontrada na carteira.");return;}
  const optional=(value)=>String(value||"").trim()?String(value).trim():"Não informado";
  const postMetrics=[
   ["Publicações realizadas",pupilaPostMetrics.postsPublished],
   ["Alcance das publicações",pupilaPostMetrics.reach],
   ["Curtidas",pupilaPostMetrics.likes],
   ["Comentários",pupilaPostMetrics.comments],
   ["Compartilhamentos",pupilaPostMetrics.shares],
   ["Cliques nas publicações",pupilaPostMetrics.clicks],
  ];
  const postsProvided=postMetrics.some(([,value])=>String(value||"").trim());
  const title="Relatório consolidado — Gestão Google e publicações";
  const summary="O resumo recebido informa 1.095 visualizações e 318 interações no Google. O resultado demonstra exposição e atividade do público no perfil. A prioridade é transformar essa atenção em acessos ao site, contatos e oportunidades comerciais. Os indicadores quantitativos de posts ainda precisam ser registrados.";
  let createdReportId="";
  setBusy("pupila");
  try{
   const {data:created}=await http.post("/service-reports/reports",{
    client_id:pupila.id,
    period_start:periodStart||null,
    period_end:periodEnd||null,
    title,
    summary,
   });
   createdReportId=created?.id||"";
   if(!createdReportId)throw new Error("A API não retornou o identificador do rascunho.");
   let saved=created;
   const manualEntries=[
    {title:"Perfil da Empresa no Google",description:"1.095 visualizações e 318 interações, conforme resumo de desempenho fornecido.",public_notes:"Números reproduzidos conforme material enviado. Não foram validados por sincronização automática do Google."},
    {title:"Gestão de posts e publicações",description:postsProvided?postMetrics.map(([label,value])=>label+": "+optional(value)).join("; "):"Quantidade e indicadores de desempenho dos posts ainda não informados.",public_notes:"Campos sem dados foram mantidos como Não informado. Não foram estimados."},
   ];
   for(const entry of manualEntries){
    const {data:updated}=await http.post("/service-reports/reports/"+createdReportId+"/items",entry);
    saved=updated||saved;
   }
   const {data:finalReport}=await http.get("/service-reports/reports/"+createdReportId);
   await load();
   setSelected(finalReport||saved);
   const reportItems=Array.isArray(finalReport?.service_report_items)?finalReport.service_report_items:[];
   const metrics=[
    {label:"Visualizações no Google",value:"1.095"},
    {label:"Interações no Google",value:"318"},
    {label:"Posts publicados",value:optional(pupilaPostMetrics.postsPublished)},
    {label:"Alcance dos posts",value:optional(pupilaPostMetrics.reach)},
   ];
   printAtrServiceReport({
    title,
    client:"Ótica Pupila — Caxias do Sul",
    period:pupilaPostMetrics.period||"Período não informado",
    objective:"Apresentar o desempenho informado do Perfil da Empresa no Google e organizar os indicadores das publicações digitais da Ótica Pupila.",
    summary,
    metrics,
    deliveries:reportItems.map(item=>({
     activity:item.title||sourceLabel[item.source_type]||"Entrega",
     result:item.public_notes||item.description||"Entrega registrada",
     status:item.status||"Concluído",
    })),
    sections:[
     {title:"Desempenho do Google",content:"Visualizações: 1.095. Interações: 318. Próxima melhoria: reforçar os caminhos de conversão, principalmente cliques para o site e chamadas para contato."},
     {title:"Desempenho dos posts",content:postMetrics.map(([label,value])=>label+": "+optional(value)).join("\n")+"\nOs campos sem informação não foram estimados nem preenchidos com valores presumidos."},
     {title:"Próximas ações",content:"1. Melhorar chamadas para ação nas publicações e no Perfil da Empresa no Google.\n2. Reforçar links e botões que direcionam ao site da Ótica Pupila.\n3. Acompanhar cliques no site, contatos e solicitações para medir conversão, além das visualizações.\n4. Registrar por publicação alcance, curtidas, comentários, compartilhamentos e cliques."},
     {title:"Fonte e qualidade dos dados",content:"Os números de 1.095 visualizações e 318 interações foram fornecidos no resumo enviado. O período exato não foi especificado. Os indicadores de posts foram deixados como não informados quando não havia números disponíveis. A integração ao vivo do Perfil da Empresa no Google não está conectada nesta conta; portanto, estes dados não foram validados por sincronização automática."},
    ],
    notes:"Rascunho salvo no histórico de relatórios do ATR SAAS. Não foi entregue ao cliente. Métricas do Google reproduzidas conforme o resumo fornecido; métricas de posts são editáveis e não são inventadas.",
    issuer:documentIssuerFromUser(user),
    responsible:user?.name||user?.full_name||"ATR Studio",
   });
   setPupilaReportOpen(false);
   toast.success("Relatório consolidado salvo como rascunho e PDF timbrado aberto. Não foi enviado ao cliente.");
  }catch(err){
   if(createdReportId)await load();
   toast.error(apiError(err.response?.data?.error,createdReportId?"O rascunho foi criado, mas não foi possível concluir todas as entregas do relatório.":"Não foi possível salvar o relatório consolidado."));
   console.error("ATR SAAS: falha ao gerar relatório consolidado da Ótica Pupila",err);
  }finally{setBusy("");}
 };
 return <div className="rise space-y-6" data-testid="service-reports-page">
  <PageHeader title="Relatórios de serviços" subtitle="Consolide entregas concluídas de projetos, tarefas e ordens de serviço por cliente, com emissão e disponibilização no portal." action={<button onClick={load} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm"><RefreshCw size={14}/> Atualizar</button>}/>
  <div className="grid gap-3 sm:grid-cols-3"><Kpi label="Clientes na carteira" value={clients.length} icon={Users}/><Kpi label="Relatórios gerados" value={reports.length} icon={FileText}/><Kpi label="Entregues ao cliente" value={reports.filter(r=>r.status==="delivered").length} icon={CheckCircle2}/></div>
  <section className="rounded-xl border border-border bg-card p-4 space-y-4 print:hidden">
   <div><h2 className="font-semibold">Gerar relatório</h2><p className="mt-1 text-xs text-muted-foreground">A leitura é feita no momento da geração. Somente itens concluídos e vinculados ao cliente selecionado entram no documento.</p></div>
   <div className="grid gap-3 md:grid-cols-4">
    <label className="text-xs text-muted-foreground md:col-span-2">Cliente<select value={clientId} onChange={e=>setClientId(e.target.value)} className={inputCls+" mt-1"}><option value="">Selecione um cliente</option>{clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
    <label className="text-xs text-muted-foreground">Data inicial<input type="date" value={periodStart} onChange={e=>setPeriodStart(e.target.value)} className={inputCls+" mt-1"}/></label>
    <label className="text-xs text-muted-foreground">Data final<input type="date" value={periodEnd} onChange={e=>setPeriodEnd(e.target.value)} className={inputCls+" mt-1"}/></label>
   </div>
   <div className="flex flex-wrap gap-2"><button disabled={!!busy||!clientId} onClick={()=>generate()} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50"><FileText size={15}/> Gerar para cliente</button><button disabled={!!busy||!clients.length} onClick={generateAll} className="inline-flex h-10 items-center gap-2 rounded-md border border-border px-4 text-sm font-semibold disabled:opacity-50"><Users size={15}/> Gerar para todos os clientes</button><button type="button" disabled={!!busy||!clients.some(c=>/pupila/i.test(String(c.name||c.company||"")))} onClick={openPupilaMetricsReport} className="inline-flex h-10 items-center gap-2 rounded-md border border-primary/30 px-4 text-sm font-semibold text-primary disabled:opacity-50">Relatório Ótica Pupila · Google + Posts</button></div>
  </section>
  {selected&&<section className="rounded-xl border border-border bg-card p-5 space-y-4" data-testid="service-report-detail">
   <div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-[10px] uppercase tracking-wider text-muted-foreground">Relatório #{selected.report_number||"—"} · {statusLabel[selected.status]||selected.status}</p><h2 className="mt-1 text-lg font-bold">{selected.title}</h2><p className="mt-1 text-sm text-muted-foreground">{selected.clients?.name||clientName(selected)} · {periodLabel(selected)}</p></div><div className="flex flex-wrap gap-2 print:hidden"><button onClick={print} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm"><Download size={14}/> PDF / Imprimir</button>{selected.status==="draft"&&<button disabled={!!busy} onClick={()=>action(selected.id,"issue")} className="inline-flex h-9 items-center gap-2 rounded-md border border-border px-3 text-sm"><CheckCircle2 size={14}/> Emitir</button>}{["draft","issued"].includes(selected.status)&&<button disabled={!!busy} onClick={()=>action(selected.id,"deliver")} className="inline-flex h-9 items-center gap-2 rounded-md bg-primary px-3 text-sm font-semibold text-primary-foreground"><Send size={14}/> Disponibilizar ao cliente</button>}{selected.status==="draft"&&<button onClick={()=>remove(selected.id)} className="h-9 rounded-md border border-destructive/30 px-3 text-sm text-destructive">Excluir rascunho</button>}<button onClick={()=>setSelected(null)} className="h-9 rounded-md border border-border px-3 text-sm">Fechar</button></div></div>
   <p className="text-sm leading-6">{selected.summary}</p>
   {selected.status==="draft"&&<div className="grid gap-2 rounded-lg border border-dashed border-border p-3 md:grid-cols-[1.2fr_1.5fr_170px_auto] print:hidden"><input value={manualTitle} onChange={e=>setManualTitle(e.target.value)} placeholder="Serviço / entrega adicional" className={inputCls}/><input value={manualDescription} onChange={e=>setManualDescription(e.target.value)} placeholder="Descrição visível ao cliente" className={inputCls}/><input type="date" value={manualDate} onChange={e=>setManualDate(e.target.value)} className={inputCls}/><button disabled={!!busy||!manualTitle.trim()} onClick={addManual} className="h-10 rounded-md border border-border px-3 text-xs font-semibold disabled:opacity-50">Adicionar entrega</button></div>}
   <div className="overflow-x-auto rounded-lg border border-border"><table className="w-full min-w-[640px] text-sm"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase text-muted-foreground"><th className="px-3 py-2">Data</th><th className="px-3 py-2">Tipo</th><th className="px-3 py-2">Serviço / entrega</th><th className="px-3 py-2">Descrição</th><th className="px-3 py-2">Status</th></tr></thead><tbody>{(selected.service_report_items||[]).map(item=><tr key={item.id} className="border-b border-border/60"><td className="px-3 py-3 whitespace-nowrap">{dateBR(item.performed_at)}</td><td className="px-3 py-3">{sourceLabel[item.source_type]||item.source_type}</td><td className="px-3 py-3 font-medium">{item.title}</td><td className="px-3 py-3 text-muted-foreground">{item.public_notes||item.description||"—"}</td><td className="px-3 py-3">{item.status||"Concluído"}</td></tr>)}{!(selected.service_report_items||[]).length&&<tr><td colSpan="5" className="p-8 text-center text-sm text-muted-foreground">Nenhuma entrega concluída foi encontrada no período.</td></tr>}</tbody></table></div>
   <div className="flex flex-wrap justify-between gap-2 border-t border-border pt-3 text-[11px] text-muted-foreground"><span>Emitido: {dateBR(selected.issued_at)}</span><span>Entregue: {dateBR(selected.delivered_at)}</span><span>Total de itens: {selected.total_items||0}</span></div>
   <p className="text-[10px] text-muted-foreground">Documento gerado a partir dos registros operacionais vinculados ao cliente. Informações internas, financeiras e de outros clientes não são incluídas.</p>
  </section>}
  <section className="rounded-xl border border-border bg-card">
   <div className="border-b border-border p-4"><h2 className="font-semibold">Histórico de relatórios</h2></div>
   <div className="divide-y divide-border">{filtered.map(r=><div key={r.id} className="flex flex-wrap items-center justify-between gap-3 p-4"><div className="min-w-0"><p className="text-sm font-semibold">{r.title}</p><p className="mt-1 text-xs text-muted-foreground">{clientName(r)} · {periodLabel(r)} · {r.total_items||0} entrega(s)</p></div><div className="flex items-center gap-2"><span className="rounded-md border border-border px-2 py-1 text-[10px]">{statusLabel[r.status]||r.status}</span><button onClick={()=>openReport(r.id)} disabled={!!busy} className="h-8 rounded-md border border-border px-3 text-xs">Abrir</button></div></div>)}{!filtered.length&&<p className="p-10 text-center text-sm text-muted-foreground">{loading?"Carregando...":"Nenhum relatório gerado."}</p>}</div>
  </section>
  {pupilaReportOpen&&<div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/75 p-3" role="dialog" aria-modal="true" aria-label="Relatório consolidado da Ótica Pupila"><div className="max-h-[92vh] w-full max-w-2xl overflow-y-auto rounded-xl border border-border bg-card shadow-2xl"><div className="flex items-center justify-between border-b border-border p-5"><div><h2 className="font-semibold">Ótica Pupila — Google + Posts</h2><p className="mt-1 text-xs text-muted-foreground">PDF com timbrado ATR Studio. Métricas do Google conforme resumo recebido; indicadores dos posts editáveis.</p></div><button type="button" onClick={()=>setPupilaReportOpen(false)} className="rounded-md border border-border p-2">×</button></div><div className="grid gap-3 p-5 sm:grid-cols-2"><label className="grid gap-1 text-xs font-semibold sm:col-span-2">Período<input value={pupilaPostMetrics.period} onChange={e=>setPupilaPostMetrics(v=>({...v,period:e.target.value}))} className={inputCls}/></label><div className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">Visualizações no Google</p><p className="mt-1 text-xl font-bold">1.095</p></div><div className="rounded-lg border border-border p-3"><p className="text-xs text-muted-foreground">Interações no Google</p><p className="mt-1 text-xl font-bold">318</p></div><p className="text-xs font-semibold sm:col-span-2">Indicadores das publicações (preencha apenas os dados que tiver)</p><label className="grid gap-1 text-xs">Posts publicados<input type="number" min="0" value={pupilaPostMetrics.postsPublished} onChange={e=>setPupilaPostMetrics(v=>({...v,postsPublished:e.target.value}))} className={inputCls}/></label><label className="grid gap-1 text-xs">Alcance<input type="number" min="0" value={pupilaPostMetrics.reach} onChange={e=>setPupilaPostMetrics(v=>({...v,reach:e.target.value}))} className={inputCls}/></label><label className="grid gap-1 text-xs">Curtidas<input type="number" min="0" value={pupilaPostMetrics.likes} onChange={e=>setPupilaPostMetrics(v=>({...v,likes:e.target.value}))} className={inputCls}/></label><label className="grid gap-1 text-xs">Comentários<input type="number" min="0" value={pupilaPostMetrics.comments} onChange={e=>setPupilaPostMetrics(v=>({...v,comments:e.target.value}))} className={inputCls}/></label><label className="grid gap-1 text-xs">Compartilhamentos<input type="number" min="0" value={pupilaPostMetrics.shares} onChange={e=>setPupilaPostMetrics(v=>({...v,shares:e.target.value}))} className={inputCls}/></label><label className="grid gap-1 text-xs">Cliques<input type="number" min="0" value={pupilaPostMetrics.clicks} onChange={e=>setPupilaPostMetrics(v=>({...v,clicks:e.target.value}))} className={inputCls}/></label><p className="text-xs text-muted-foreground sm:col-span-2">Os números de posts não foram encontrados em uma fonte conectada. Campos vazios aparecerão como “Não informado” no PDF.</p></div><div className="flex justify-end gap-2 border-t border-border p-5"><button type="button" onClick={()=>setPupilaReportOpen(false)} className="rounded-md border border-border px-4 py-2 text-sm">Cancelar</button><button type="button" onClick={generatePupilaMetricsReport} disabled={!!busy} className="rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">Gerar PDF timbrado</button></div></div></div>}
 </div>;
}
