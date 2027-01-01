import { MusiSegments } from "@/features/premium-workspace/MusiModule";
import EvidenceBreakdown,{countCategories} from "@/features/premium-workspace/EvidenceBreakdown";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import "@/features/clients/portfolio.css";
import { clientKind, clientTags, hasClientContact, matchesClientRecord, paginateClients, selectClients, summarizeClients } from "@/features/clients/portfolio.mjs";
import { confirmedClientLink, duplicateClientIdentity, linkCounts, tenantRows } from "@/features/clients/identity.mjs";
import ClientBilling from "@/components/ClientBilling";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { Plus, Search, Building2, UserRound, RefreshCw, MapPin, SlidersHorizontal, X, Target, FileSignature, FolderKanban, Wallet } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { PageHeader, Field, Modal, inputCls, useForm } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import RecordActions from "@/components/RecordActions";
import { documentIssuerFromUser } from "@/lib/documents";

const normalizeClientTags = (tags) => Array.isArray(tags) ? tags.filter(Boolean).join(", ") : typeof tags === "string" ? tags : "";
const normalizeClientAddress = (address) => address && typeof address === "object" && !Array.isArray(address) ? address : {};
const fallbackFields = [
  { key: "service_location", label: "Local de atendimento", type: "text" },
  { key: "contact", label: "Contato operacional", type: "text" },
  { key: "sla", label: "SLA acordado", type: "text" },
];

function DynamicField({ field, value, onChange }) {
  const testId = `client-niche-${field.key}`;
  if (field.type === "textarea") {
    return <textarea rows="3" value={value || ""} onChange={onChange} className={inputCls} data-testid={testId} />;
  }
  if (field.type === "select") {
    return (
      <select value={value || ""} onChange={onChange} className={inputCls} data-testid={testId}>
        <option value="">Selecione…</option>
        {(field.options || []).map((option) => <option key={option} value={option}>{option}</option>)}
      </select>
    );
  }
  const type = field.type === "currency" || field.type === "number" ? "number" : field.type === "url" ? "url" : "text";
  return <input type={type} step={field.type === "currency" ? "0.01" : undefined} value={value || ""} onChange={onChange} className={inputCls} data-testid={testId} />;
}

export default function Clientes() {
  const { user } = useAuth();
  return <ClientDirectory key={JSON.stringify([user?.id, user?.tenant_id])} user={user}/>;
}

function ClientDirectory({user}) {
  const { state } = useLocation();
  const [clientView,setClientView]=useState("cadastros");
  const [selectedClientId,setSelectedClientId]=useState(null);
  const [items, setItems] = useState([]);
  const [source,setSource]=useState("loading");
  const [linkReviewRows,setLinkReviewRows]=useState({projects:null,seo:null,hosting:null}),[linkReviewLoading,setLinkReviewLoading]=useState(true);
  const linkReviewRequest=useRef(0);
  const refreshLinkReview=useCallback(async()=>{
    const token=++linkReviewRequest.current;setLinkReviewLoading(true);
    const result=await Promise.allSettled([http.get("/projects"),http.get("/growth/seo-sites"),http.get("/hosting")]);
    if(token!==linkReviewRequest.current)return;
    const rows=result.map(entry=>entry.status==="fulfilled"&&Array.isArray(entry.value?.data)?entry.value.data.map(row=>({tenant_id:row?.tenant_id,client_id:row?.client_id})):null);
    setLinkReviewRows({projects:rows[0],seo:rows[1],hosting:rows[2]});setLinkReviewLoading(false);
  },[]);
  useEffect(()=>{const guard=linkReviewRequest;refreshLinkReview();return()=>{guard.current++}},[refreshLinkReview]);
  const [page,setPage]=useState(1);
  const resultsHeading=useRef(null);
  const [kindFilter,setKindFilter]=useState(""),[contactFilter,setContactFilter]=useState(""),[sort,setSort]=useState("name");
  const requests=useRef({clients:0,detail:0});
  const canEdit=Boolean(user?.is_super_admin||user?.effective_permissions?.["clients.write"]===true);

  const [vercelProjects, setVercelProjects] = useState([]);
  const [vercelLoadError,setVercelLoadError] = useState("");
  const [vercelLoading,setVercelLoading]=useState(true);
  const [linkingProject, setLinkingProject] = useState("");
  const [niches, setNiches] = useState([]);
  const [query, setQuery] = useState(() => typeof state?.dashboardSearch === "string" ? state.dashboardSearch : "");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [detail, setDetail] = useState(null);
  const [detailData, setDetailData] = useState({ opportunities: [], proposals: [], projects: [], finance: [] });
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailLoadError, setDetailLoadError] = useState("");
  const [reportFrom, setReportFrom] = useState("");
  const [reportTo, setReportTo] = useState("");
  const niche = user?.tenant?.niche_code || "servicos";
  const f = useForm({
    kind: "company", name: "", legal_name: "", tax_id: "", email: "", phone: "", whatsapp: "", tags: "", notes: "",
    address: { street: "", number: "", district: "", city: "", state: "", zip: "", country: "Brasil" }, niche_data: {},
  });

  const reload = useCallback(async () => {
    const version=++requests.current.clients;
    setSource("loading");
    try {
      const {data}=await http.get("/clients");
      if(!Array.isArray(data)||data.some(row=>row.tenant_id!==user?.tenant_id)) throw new Error("Resposta inválida");
      if(version===requests.current.clients){setItems(tenantRows(data,user?.tenant_id));setSource("ready");}
    }catch(err){
      if(version!==requests.current.clients)return;
      setItems([]);setSource("error");
      toast.error(apiError(err.response?.data?.error,"Não foi possível carregar os clientes."));
    }
  },[user?.tenant_id]);
  useEffect(()=>{
    let active=true;
    const guard=requests.current;
    reload();
    http.get("/niches").then(({data})=>{if(active&&Array.isArray(data))setNiches(data);}).catch(()=>{});
    return ()=>{active=false;guard.clients++;guard.detail++;};
  },[reload]);
  useEffect(()=>{if(typeof state?.dashboardSearch==="string"){setQuery(state.dashboardSearch);setPage(1);}},[state?.dashboardSearch]);
  const nicheConfig = useMemo(() => niches.find((item) => item.code === niche), [niches, niche]);
  const configuredFields = nicheConfig?.field_schema?.client_fields;
  const clientFields = Array.isArray(configuredFields) ? configuredFields.filter(field => field && typeof field.key === "string" && field.key) : fallbackFields;
  const filtered=useMemo(()=>selectClients(items,{query,kind:kindFilter,contact:contactFilter,sort}),[items,query,kindFilter,contactFilter,sort]);
  const paging=paginateClients(filtered,page);
  const changePage=next=>{setPage(next);resultsHeading.current?.focus();};
  const metrics=useMemo(()=>summarizeClients(items),[items]);
  const metric=value=>source==="ready"?value:null;
  const duplicateMatches=useMemo(()=>duplicateClientIdentity(f.form,items,user?.tenant_id,editingId),[f.form,items,user?.tenant_id,editingId]);
  const linkReview=useMemo(()=>Object.fromEntries(Object.entries(linkReviewRows).map(([key,rows])=>[key,linkCounts(rows,user?.tenant_id,source==="ready"?items:null)])),[linkReviewRows,user?.tenant_id,source,items]);
  const linkableVercel=(project)=>project.tenant_id===user?.tenant_id&&((!project.client_id&&project.assignment_status==="unassigned"&&!project.suspension_allowed)||(project.client_id===editingId&&project.assignment_status==="client_exclusive"));
  const clearFilters=()=>{setPage(1);setQuery("");setKindFilter("");setContactFilter("");setSort("name");};
  const kindLabels={company:"Empresa",person:"Pessoa física",unknown:"Tipo não informado"};
  const setNiche = (key) => (event) => f.setForm((state) => ({ ...state, niche_data: { ...(state.niche_data || {}), [key]: event.target.value } }));
  const setAddress = (key) => (event) => f.setForm((state) => ({ ...state, address: { ...(state.address || {}), [key]: event.target.value } }));

  const loadVercelProjects=async()=>{
    setVercelLoading(true);
    try{const {data}=await http.get("/vercel-inventory");if(!Array.isArray(data))throw new Error();setVercelProjects(data);setVercelLoadError("");}
    catch(err){setVercelLoadError(apiError(err.response?.data?.error,"Não foi possível carregar projetos da Vercel."));}
    finally{setVercelLoading(false);}
  };
  useEffect(()=>{loadVercelProjects()},[]);
  const openCreate = () => { setEditingId(null); f.reset(); setOpen(true); };
  const createToken=useRef(null);
  useEffect(()=>{if(canEdit&&state?.openCreate&&state?.createToken!==createToken.current){createToken.current=state?.createToken;setEditingId(null);f.reset();setOpen(true);setClientView("cadastros");}},[canEdit,state?.openCreate,state?.createToken,f]);
  const openEdit = (client) => {
    setEditingId(client.id);
    f.setForm({kind: client.kind || "company", name: client.name || "", legal_name: client.legal_name || "", tax_id: client.tax_id || "", email: client.email || "", phone: client.phone || "", whatsapp: client.whatsapp || "", tags: normalizeClientTags(client.tags), notes: client.notes || "", address: {street:"",number:"",district:"",city:"",state:"",zip:"",country:"",...normalizeClientAddress(client.address)}, niche_data: client.niche_data || {}});
    loadVercelProjects();
    setOpen(true);
  };


  const assignProject = async (project,assign) => {
    if(!editingId||!linkableVercel(project)||project.suspension_allowed)return;
    if(assign && project.client_id && project.client_id!==editingId){toast.error("Projeto já vinculado a outro cliente. Desvincule-o primeiro.");return;}
    setLinkingProject(project.id);
    try {
      await http.put(`/vercel-inventory/${project.id}`,{client_id:assign?editingId:null,assignment_status:assign?"client_exclusive":"unassigned"});
      const {data}=await http.get("/vercel-inventory");setVercelProjects(Array.isArray(data)?data:[]);
      toast.success(assign?"Projeto vinculado ao cliente":"Projeto desvinculado");
    }catch(err){toast.error(apiError(err.response?.data?.error,"Falha ao atualizar vínculo do projeto"))}
    finally{setLinkingProject("")}
  };

  const save = async (event) => {
    event.preventDefault();
    if (saving) return;
    if(source!=="ready"){toast.error("Atualize a lista de clientes antes de salvar.");return;}
    if(duplicateMatches.length){toast.error("Já existe um cadastro com este documento e país. Reutilize o cadastro existente.");return;}
    setSaving(true);
    try {
      const payload = {
        ...f.form,
        tags: String(f.form.tags || "").split(",").map((item) => item.trim()).filter(Boolean),
      };
      if (editingId) await http.put(`/clients/${editingId}`, payload);
      else await http.post("/clients", payload);
      setOpen(false);
      setEditingId(null);
      f.reset();
      await reload();
      toast.success(editingId ? "Cliente atualizado" : "Cliente cadastrado");
    } catch (err) {
      const reason=apiError(err.response?.data?.error, "Não foi possível salvar o cliente.");
      if(reason.includes("clients_declared_tax_identity_uq")){toast.error("Já existe um cliente com este documento e país. Atualize a lista e reutilize o cadastro.");await reload();}
      else toast.error(reason);
    } finally { setSaving(false); }
  };

  const open360 = useCallback(async (client) => {
    const version=++requests.current.detail;
    setDetail(client);
    setDetailLoading(true);
    setDetailLoadError("");
    setDetailData({ opportunities: [], proposals: [], projects: [], finance: [] });
    try {
      const responses = await Promise.all([
        http.get("/opportunities"), http.get("/commercial/proposals"),
        http.get("/projects"), http.get("/finance"),
      ]);
      if (responses.some(({data}) => !Array.isArray(data))) throw new Error("Uma fonte retornou dados inválidos.");
      const [opportunities, proposals, projects, finance] = responses.map(({data}) => data);
      if(version!==requests.current.detail)return;
      const belongsToClient=(row, field)=>matchesClientRecord(row,client,field,items);
      setDetailData({
        opportunities: opportunities.filter(x => belongsToClient(x, "client")),
        proposals: proposals.filter(x => belongsToClient(x, "client_name")),
        projects: projects.filter(x => confirmedClientLink(x,client,user?.tenant_id)),
        finance: finance.filter(x => belongsToClient(x, "client")),
      });
    } catch (err) {
      if(version===requests.current.detail)setDetailLoadError(apiError(err.response?.data?.error, err.message || "Não foi possível carregar os registros vinculados."));
    } finally {
      if(version===requests.current.detail)setDetailLoading(false);
    }
  },[items,user?.tenant_id]);
  const close360=()=>{requests.current.detail++;setDetail(null);};
  const openedSearch=useRef(null);
  useEffect(()=>{
    const id=state?.clientId;
    if(!id||source!=="ready"||openedSearch.current===state?.searchToken)return;
    const client=items.find(item=>String(item.id)===String(id));
    if(client){openedSearch.current=state?.searchToken;open360(client);}
  },[state?.clientId,state?.searchToken,source,items,open360]);

  const reportRowsForPeriod = (records, field) => records.filter(record => {
    const raw = record[field] || record.created_at;
    if (!raw) return !reportFrom && !reportTo;
    const date = String(raw).slice(0, 10);
    return (!reportFrom || date >= reportFrom) && (!reportTo || date <= reportTo);
  });
  const exportCompanyReport = () => {
    if (!detail || detailLoading || detailLoadError || (reportFrom && reportTo && reportFrom > reportTo)) return;
    const projects = reportRowsForPeriod(detailData.projects, "start_date");
    const finance = reportRowsForPeriod(detailData.finance, "due_date");
    const opportunities = reportRowsForPeriod(detailData.opportunities, "created_at");
    const proposals = reportRowsForPeriod(detailData.proposals, "created_at");
    const rows = [
      ["Relatório", "ATR Studio — Empresa 360°"],
      ["Cliente", detail.name], ["ID do cliente", detail.id],
      ["Data inicial", reportFrom || "Sem limite"], ["Data final", reportTo || "Sem limite"],
      ["Emissão", new Date().toISOString()],
      ["Oportunidades", opportunities.length], ["Propostas", proposals.length],
      ["Projetos", projects.length], ["Registros financeiros", finance.length],
      ["Valor financeiro registrado (R$)", finance.reduce((total, item) => total + (Number(item.amount) || 0), 0).toFixed(2)],
      ["Horas alocadas", "Não aferidas: fonte não integrada"],
      ["Chamados", "Não aferidos: fonte não integrada"],
      ["Fonte", "APIs autenticadas de CRM, Comercial, Projetos e Financeiro"],
      ["Observação", "Valores financeiros são registros, não comprovantes de pagamento"],
    ];
    const escapeCsv = value => {
      const text = String(value ?? "");
      const safe = /^[=+@\t\r-]/.test(text) ? "'" + text : text;
      return '"' + safe.replace(/"/g, '""') + '"';
    };
    const csv = rows.map(row => row.map(escapeCsv).join(";")).join(String.fromCharCode(13, 10));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "atr-empresa-" + String(detail.id).slice(0, 8) + ".csv";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  };

  const exportGrowthReport = () => {
    if (!detail || detailLoading || detailLoadError) return;
    const g = detail.niche_data || {};
    const steps = ["kickoff","access","audit","tracking","business","seo","website","dashboard","qa","handoff"];
    const rows = [
      ["Relatório", "ATR Studio - implantação de crescimento"],
      ["Cliente", detail.name],
      ["Emissão", new Date().toISOString().slice(0,10)],
      ["Segmento", g.growth_segment || "Não informado"],
      ["Modelo", g.growth_delivery_model || "Não definido"],
      ["Objetivo", g.growth_goal || "Não definido"],
      ["Meta de contatos", g.growth_monthly_leads_target || "Não definida"],
      ["Etapas verificadas", steps.filter(k => g["growth_setup_" + k] === true).length],
      ["Total de etapas", steps.length],
      ["Oportunidades registradas", detailData.opportunities.length],
      ["Propostas registradas", detailData.proposals.length],
      ["Projetos registrados", detailData.projects.length],
      ["Indicadores Google", "Não aferidos neste relatório"],
    ];
    const csv = rows.map(row => row.map(value => JSON.stringify(String(value ?? ""))).join(";")).join("\n");
    const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "atr-growth-" + String(detail.id).slice(0,8) + ".csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const remove = async (id) => {
    const client = items.find((item) => item.id === id);
    if (!window.confirm(`Excluir o cliente "${client?.name || "selecionado"}"? Esta ação não pode ser desfeita.`)) return;
    try {
      await http.delete(`/clients/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      toast.success("Cliente removido");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível remover o cliente."));
    }
  };

  const previewClient=source==="ready"?(filtered.find(row=>row.id===selectedClientId)||filtered[0]):null;
  return (
    <div className="rise customers-management-page min-w-0 space-y-6" data-testid="clientes-page">
      <PageHeader title="Clientes" subtitle="Carteira de clientes da empresa ativa."/><nav className="atr-local-views" aria-label="Áreas de clientes"><button type="button" onClick={()=>setClientView("cadastros")} aria-current={clientView==="cadastros"?"page":undefined}>Cadastros</button><button type="button" onClick={()=>setClientView("vinculos")} aria-current={clientView==="vinculos"?"page":undefined}>Vínculos e infraestrutura</button></nav><ModuleOverview title="Carteira de clientes" description="Indicadores da empresa ativa. A busca e os filtros atualizam apenas a seleção." actionLabel="Ir para os clientes" loading={source==="loading"}
        cards={[["Clientes cadastrados",metric(metrics.count)],["Com WhatsApp",metric(metrics.whatsapp)],["Sem contato cadastrado",metric(metrics.noContact)],["Resultados da seleção",metric(filtered.length)]]}><EvidenceBreakdown title="Perfil da carteira" description="Tipos de clientes no resultado dos filtros." source="Cadastro de clientes · seleção atual" confirmed={source==="ready"} allowDonut initialView="donut" values={countCategories(filtered,x=>({company:"Pessoa jurídica",person:"Pessoa física",unknown:"Não informado"})[clientKind(x)])}/></ModuleOverview>

      {clientView==="cadastros"&&<MusiSegments title="Composição da carteira" confirmed={source==="ready"} rows={Object.entries(kindLabels).map(([k,label])=>[label,metrics[k]||0])}/>}
      {source==="error"&&<div role="alert" className="rounded-xl border border-destructive/30 p-3 text-sm">Não foi possível confirmar a carteira. <button type="button" onClick={reload} className="text-primary underline">Tentar novamente</button></div>}
      <div className="atr-clients-workspace atr-clients-single-view" data-client-view={clientView}>
      {clientView==="cadastros"&&<>        <div className="musi-client-filterbar musi-client-global-filters atr-clients-filters grid min-w-0 items-end gap-3 rounded-xl border border-border bg-card p-3 sm:grid-cols-2">
          <label className="relative min-w-0 text-xs text-muted-foreground">Buscar cliente<Search size={15} className="pointer-events-none absolute bottom-3 left-3"/><input value={query} onChange={e=>{setQuery(e.target.value);setPage(1);}} placeholder="Nome, documento, contato ou cidade" className={inputCls+" mt-1 min-w-0 pl-9"} data-testid="clients-search"/></label>
          <label className="min-w-0 text-xs text-muted-foreground">Tipo de cliente<select value={kindFilter} onChange={e=>{setKindFilter(e.target.value);setPage(1);}} className={inputCls+" mt-1 min-w-0"}><option value="">Todos os tipos</option>{Object.entries(kindLabels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
          <label className="min-w-0 text-xs text-muted-foreground">Contato<select value={contactFilter} onChange={e=>{setContactFilter(e.target.value);setPage(1);}} className={inputCls+" mt-1 min-w-0"}><option value="">Todos os contatos</option><option value="whatsapp">Com WhatsApp</option><option value="missing">Sem contato</option></select></label>
          <label className="min-w-0 text-xs text-muted-foreground">Ordenar por<select value={sort} onChange={e=>{setSort(e.target.value);setPage(1);}} className={inputCls+" mt-1 min-w-0"}><option value="name">Nome (A–Z)</option><option value="recent">Mais recentes</option></select></label>
          <button type="button" onClick={clearFilters} disabled={!query&&!kindFilter&&!contactFilter&&sort==="name"} className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">Limpar</button>
        </div>
<div className="musi-split musi-client-master-detail" data-testid="musi-client-master-detail"><section id="module-details" tabIndex={-1} className="atr-module-details-anchor musi-panel min-w-0 space-y-4">
        <header className="flex flex-wrap items-center justify-between gap-3"><div><h2 ref={resultsHeading} tabIndex={-1} className="text-lg font-bold">Clientes cadastrados</h2>{source==="ready"&&<p className="text-xs text-muted-foreground" aria-live="polite">{filtered.length} de {items.length} na seleção</p>}</div>
          <div className="flex flex-wrap gap-2"><button type="button" onClick={reload} disabled={source==="loading"} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50"><RefreshCw size={14}/> Atualizar</button>
          {canEdit&&<button type="button" onClick={openCreate} data-testid="new-client-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground"><Plus size={15}/> Novo cliente</button>}</div>
        </header>
        {source==="ready"&&filtered.length>0?<>
        <div className="linear-client-table-wrap"><table className="linear-client-table" aria-label="Clientes cadastrados"><thead><tr>{["Cliente","Contato","Localidade e documento","Ações"].map(label=><th key={label} scope="col">{label}</th>)}</tr></thead><tbody>
          {paging.rows.map(item=>{
            const kind=clientKind(item),Icon=kind==="company"?Building2:UserRound;
            const location=[item.address?.city,item.address?.state].filter(Boolean).join(" / ");
            const tags=clientTags(item.tags);
            return <tr key={item.id} data-selected={previewClient?.id===item.id||undefined} data-testid={"client-card-"+item.id}><td data-label="Cliente">
              <div className="flex items-start gap-3"><span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary" aria-hidden="true"><Icon size={17}/></span><div className="min-w-0"><p className="text-xs text-muted-foreground">{kindLabels[kind]}</p><h3 className="text-base font-semibold"><button type="button" className="musi-client-name" aria-pressed={previewClient?.id===item.id} onClick={()=>{setSelectedClientId(item.id);if(window.matchMedia("(max-width: 1150px)").matches)requestAnimationFrame(()=>document.getElementById("musi-client-selected")?.scrollIntoView({block:"start",behavior:"instant"}));}}>{item.name}</button></h3>{item.legal_name&&item.legal_name!==item.name&&<p className="text-xs text-muted-foreground">{item.legal_name}</p>}</div></div>
              </td><td data-label="Contato"><div>{item.email||item.whatsapp||item.phone||"Sem contato cadastrado"}{item.email&&(item.whatsapp||item.phone)&&<span className="block">{item.whatsapp||item.phone}</span>}</div></td><td data-label="Localidade e documento"><span>{location||"Não informada"}</span><small className="block text-muted-foreground">{item.tax_id||"Documento não informado"}</small>
              {tags.length>0&&<ul aria-label="Tags" className="mb-3 flex flex-wrap gap-1">{tags.slice(0,4).map((tag,index)=><li key={tag+index} className="rounded-full border border-border px-2 py-1 text-[10px]">{tag}</li>)}{tags.length>4&&<li className="rounded-full border border-border px-2 py-1 text-[10px]">+{tags.length-4} tags</li>}</ul>}
              </td><td data-label="Ações"><div className="musi-client-row-actions flex items-center justify-end gap-1">
                <RecordActions testIdPrefix={"client-"+item.id} title={item.name} text={(hasClientContact(item)?item.email||item.whatsapp||item.phone:"Sem contato")+" · "+(location||"Sem localidade")} onEdit={canEdit?()=>openEdit(item):null} onDelete={canEdit?()=>remove(item.id):null} document={{type:"FICHA DE CLIENTE",number:String(item.id).slice(0,8).toUpperCase(),title:item.name,subtitle:item.legal_name||"Cadastro de cliente",company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Documento",value:item.tax_id||"Não informado"},{label:"E-mail",value:item.email||"Não informado"},{label:"Telefone",value:item.whatsapp||item.phone||"Não informado"},{label:"Localidade",value:location||"Não informada"}],sections:[{title:"Tags",content:normalizeClientTags(item.tags)||"Sem tags"},{title:"Observações",content:item.notes||"Sem observações."}],responsible:user?.name||"Responsável"}}/>
              </div></td></tr>;
          })}
        </tbody></table></div>
        {paging.pageCount>1&&<nav aria-label="Paginação dos clientes" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-3">
          <p className="text-sm text-muted-foreground" aria-live="polite">{paging.from} a {paging.to} de {filtered.length} clientes</p>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50" disabled={paging.page===1} onClick={()=>changePage(paging.page-1)}>Anterior</button>
            <span className="text-xs">Página {paging.page} de {paging.pageCount}</span>
            <button type="button" className="rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50" disabled={paging.page===paging.pageCount} onClick={()=>changePage(paging.page+1)}>Próxima</button>
          </div>
        </nav>}
        </>:<p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{source==="loading"?"Carregando clientes…":source==="error"?"Carteira indisponível.":items.length?"Nenhum cliente corresponde aos filtros.":"Nenhum cliente cadastrado nesta empresa."}</p>}
      </section><aside id="musi-client-selected" className="musi-panel musi-client-detail" aria-label="Ficha do cliente"><header><h2>Ficha do cliente</h2><span className="musi-caption">Empresa ativa</span></header>{previewClient?<><div className="musi-person"><span className="musi-avatar">{String(previewClient.name||"?").slice(0,2).toUpperCase()}</span><div><h3>{previewClient.name}</h3><p>{kindLabels[clientKind(previewClient)]}</p></div></div><dl className="musi-detail-facts">{[["E-mail",previewClient.email],["Telefone",previewClient.whatsapp||previewClient.phone],["Localidade",[previewClient.address?.city,previewClient.address?.state].filter(Boolean).join(" / ")],["Documento",previewClient.tax_id]].map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||"Não informado"}</dd></div>)}</dl><div className="musi-inline-actions"><button type="button" className="musi-main-action" onClick={()=>open360(previewClient)}>Ficha completa · 360°</button>{canEdit&&<button type="button" onClick={()=>openEdit(previewClient)}>Editar</button>}{user?.is_super_admin===true&&user.role!=="client"&&<Link className="musi-client-access" to={`/app/portal-cliente?cadastro=${encodeURIComponent(previewClient.id)}`}>Configurar acesso ao painel</Link>}</div></>:<p className="musi-empty">{source==="ready"?"Selecione um cadastro.":"Carteira não confirmada."}</p>}</aside></div></>}
      {clientView==="vinculos"&&<aside className="atr-ops atr-clients-support" aria-label="Dados de apoio da carteira">
          <section className="atr-ops-box" aria-label="Clientes por tipo"><h3 className="mb-1 text-sm font-semibold">Carteira por tipo</h3><small>Distribuição dos cadastros carregados, sem filtros.</small>
            {source==="loading"?<p className="mt-2 text-sm">Carregando carteira…</p>:source==="error"?<p className="mt-2 text-sm">Dados da carteira não confirmados.</p>:!metrics.count?<p className="mt-2 text-sm">Nenhum cliente cadastrado.</p>:<ul className="atr-client-chart">{Object.entries(kindLabels).filter(([key])=>key!=="unknown"||metrics.unknown>0).map(([key,label])=><li key={key}><span>{label}</span><strong>{metrics[key]}</strong><span className="atr-client-track" aria-hidden="true"><i style={{width:metrics[key]/metrics.count*100+"%"}}/></span></li>)}</ul>}
          </section>
      <section className="atr-ops-box" data-testid="client-link-review"><div className="flex flex-wrap items-center justify-between gap-2"><div><h3 className="text-sm font-semibold">Integridade dos cadastros e vínculos</h3><p className="text-xs text-muted-foreground">Empresa ativa · sem fusões automáticas por nome, telefone ou e-mail.</p></div><button type="button" onClick={refreshLinkReview} disabled={linkReviewLoading} className="rounded-md border border-border px-2 py-1 text-xs">Atualizar vínculos</button></div>
          <ul className="mt-3 space-y-2 text-sm">
            <li>Cadastros sem documento: <strong>{source==="ready"?items.filter(row=>!String(row.tax_id??"").trim()).length:"—"}</strong></li>
            {[["Projetos de execução","projects","/app/projetos"],["Sites SEO","seo","/app/seo"],["Hospedagens","hosting","/app/financeiro"]].map(([label,key,to])=><li key={key} className="flex flex-wrap justify-between gap-2"><span>{label} sem cliente confirmado</span><strong>{linkReviewLoading?"…":linkReview[key]?.unlinked??"—"}{!linkReviewLoading&&linkReview[key]&&<> / {linkReview[key].total}{linkReview[key].invalid>0&&<small className="ml-1 text-destructive">({linkReview[key].invalid} vínculo não confirmado)</small>}</>}</strong>{!linkReviewLoading&&linkReview[key]&&<Link to={to} className="text-xs text-primary underline">Revisar</Link>}</li>)}
          </ul><p className="mt-2 text-xs text-muted-foreground">“—” = fonte indisponível ou não autorizada. Sites e hospedagens próprios podem permanecer sem cliente; não atribua sem confirmação.</p></section>
      <section className="atr-ops-box" data-testid="vercel-projects-summary"><div className="flex flex-wrap items-center justify-between gap-3"><div><h3 className="text-sm font-semibold">Projetos Vercel dos clientes</h3><p className="text-sm text-muted-foreground">{vercelLoading?"Consultando inventário…":vercelLoadError?"Inventário não confirmado.":vercelProjects.length+" projetos no inventário · "+vercelProjects.filter(p=>p.client_id).length+" vinculados · "+vercelProjects.filter(p=>p.assignment_status==="unassigned"&&!p.client_id).length+" sem atribuição · "+vercelProjects.filter(p=>p.assignment_status==="internal").length+" internos."} {canEdit&&"Para vincular: escolha um cliente e clique em Editar."}</p></div><button type="button" onClick={loadVercelProjects} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Atualizar projetos</button></div>{vercelLoadError&&<p role="alert" className="mt-3 text-sm text-destructive">Erro ao consultar a Vercel: {vercelLoadError}</p>}</section>
      <section className="atr-ops-box"><h3 className="text-sm font-semibold">Perfil operacional</h3><small>{nicheConfig?.name||niche}. A visão 360° reúne os registros vinculados ao cliente que você pode acessar.</small></section>
      </aside>}
      </div>
      {detail && <Client360Dialog onDismiss={close360} header={
            <div className="min-w-0 break-words"><button type="button" onClick={exportGrowthReport} disabled={detailLoading || !!detailLoadError} className="mb-2 rounded-md border border-border px-3 py-1 text-xs font-semibold disabled:opacity-50">Exportar relatório CSV</button><p className="text-[10px] font-semibold uppercase tracking-[.12em] text-primary">Cliente 360°</p><h2 id="atr-client360-title" className="mt-1 font-display text-xl font-bold">{detail.name}</h2><p className="mt-1 text-xs text-muted-foreground">{detail.email || detail.whatsapp || detail.phone || "Sem contato cadastrado"}</p></div>
          }>
          <div className="flex flex-wrap items-end gap-2 border-b border-border px-4 py-3"><label className="text-xs">De<input aria-label="Data inicial do relatório" type="date" className="mt-1 block rounded-md border border-input bg-background p-2" value={reportFrom} onChange={e=>setReportFrom(e.target.value)}/></label><label className="text-xs">Até<input aria-label="Data final do relatório" type="date" className="mt-1 block rounded-md border border-input bg-background p-2" value={reportTo} onChange={e=>setReportTo(e.target.value)}/></label><button type="button" onClick={exportCompanyReport} disabled={detailLoading||!!detailLoadError||!!(reportFrom&&reportTo&&reportFrom>reportTo)} className="rounded-md border border-primary px-3 py-2 text-xs font-semibold disabled:opacity-50">Relatório por empresa CSV</button><button type="button" onClick={()=>open360(detail)} disabled={detailLoading} className="rounded-md border border-border px-3 py-2 text-xs">Atualizar dados</button></div><div className="p-4 sm:p-5">
            {detailLoading ? <p className="py-16 text-center text-sm text-muted-foreground">Carregando visão 360°…</p> : detailLoadError ? <div role="alert" className="rounded-lg border border-destructive p-4"><p className="text-sm font-semibold">Relatório indisponível: dados incompletos</p><p className="mt-2 text-xs">{detailLoadError}</p><button type="button" className="mt-3 rounded-md border border-border px-3 py-2 text-xs" onClick={() => open360(detail)}>Tentar novamente</button></div> : <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-border bg-background p-4"><Target size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Oportunidades</p><p className="mt-1 font-display text-2xl font-bold">{detailData.opportunities.length}</p></div>
                <div className="rounded-lg border border-border bg-background p-4"><FileSignature size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Propostas</p><p className="mt-1 font-display text-2xl font-bold">{detailData.proposals.length}</p></div>
                <div className="rounded-lg border border-border bg-background p-4"><FolderKanban size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Projetos</p><p className="mt-1 font-display text-2xl font-bold">{detailData.projects.length}</p></div>
                <div className="rounded-lg border border-border bg-background p-4"><Wallet size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Financeiro</p><p className="mt-1 font-display text-2xl font-bold">{detailData.finance.length}</p></div>
              </div>
              {(() => {const g=detail.niche_data||{};const steps=[["kickoff","Kick-off e coleta"],["access","Acessos e credenciais"],["audit","Auditoria inicial"],["tracking","Tracking e Analytics"],["business","Perfil da Empresa no Google"],["seo","SEO local"],["website","Site e conversão"],["dashboard","Dashboard e indicadores"],["qa","Testes e QA"],["handoff","Entrega e treinamento"]];const completed=steps.filter(([k])=>g[`growth_setup_${k}`]===true).length;return <section className="mt-5 rounded-lg border border-border bg-background p-4" data-testid="client-growth-overview"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Crescimento digital</p><p className="text-xs text-muted-foreground">Checklist informado no cadastro · não confirma a conexão das integrações</p></div><span className="text-xs font-semibold">{completed} de {steps.length} etapas marcadas no cadastro</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:`${completed/steps.length*100}%`}} /></div><div className="mt-4 grid gap-3 text-xs sm:grid-cols-2"><p><span className="text-muted-foreground">Segmento:</span> {g.growth_segment||"Não informado"}</p><p><span className="text-muted-foreground">Serviço prioritário:</span> {g.growth_primary_service||"Não informado"}</p><p><span className="text-muted-foreground">Modelo:</span> {g.growth_delivery_model==="new_site"?"Novo site + crescimento":g.growth_delivery_model==="optimize_site"?"Otimização do site + crescimento":"Não definido"}</p><p><span className="text-muted-foreground">Área:</span> {g.growth_service_area||"Não informada"}</p><p><span className="text-muted-foreground">Horário:</span> {g.growth_business_hours||"Não informado"}</p><p><span className="text-muted-foreground">GA4:</span> {g.growth_ga4_measurement_id||"Não configurado"}</p><p><span className="text-muted-foreground">Search Console:</span> {g.growth_gsc_property||"Não configurado"}</p><p><span className="text-muted-foreground">Google Business (local):</span> {g.growth_gbp_location_id||"Não configurado"}</p><p><span className="text-muted-foreground">Meta mensal de contatos:</span> {g.growth_monthly_leads_target||"Não definida"}</p><p><span className="text-muted-foreground">Canal prioritário:</span> {g.growth_priority_channel||"Não definido"}</p><p className="sm:col-span-2"><span className="text-muted-foreground">Objetivo:</span> {g.growth_goal||"Não definido"}</p><p className="sm:col-span-2"><span className="text-muted-foreground">Palavras-chave:</span> {g.growth_keywords||"Não informadas"}</p>{g.growth_website&&<p className="break-all">Site: <a className="text-primary underline" href={g.growth_website} target="_blank" rel="noopener noreferrer">{g.growth_website}</a></p>}{g.growth_business_profile&&<p className="break-all">Google: <a className="text-primary underline" href={g.growth_business_profile} target="_blank" rel="noopener noreferrer">{g.growth_business_profile}</a></p>}</div><div className="mt-4 grid gap-2 sm:grid-cols-2">{steps.map(([key,label])=><div key={key} className="flex items-center gap-2 text-xs"><span className={g[`growth_setup_${key}`]===true?"text-primary":"text-muted-foreground"}>{g[`growth_setup_${key}`]===true?"✓":"○"}</span>{label}</div>)}</div><div className="mt-4 border-t border-border pt-3"><p className="text-xs font-semibold">Próximas ações recomendadas</p><div className="mt-2 space-y-2">{[...(!g.growth_website?[["Cadastrar o site do cliente","Permite preparar a auditoria técnica e o rastreamento."]]:[]),...(!g.growth_business_profile?[["Vincular o Perfil da Empresa no Google","Necessário para planejar a presença local."]]:[]),...(!g.growth_keywords?[["Definir palavras-chave prioritárias","Documente os termos e localidades relevantes."]]:[]),...(!g.growth_monthly_leads_target?[["Definir uma meta de contatos","Meta não representa conversões realizadas."]]:[]),...steps.filter(([key])=>g[`growth_setup_${key}`]!==true).slice(0,3).map(([,label])=>[`Concluir: ${label}`,"Validar a execução antes de marcar como concluída."])].slice(0,6).map(([title,description])=><div key={title} className="rounded-md border border-border p-2"><p className="text-xs font-medium">{title}</p><p className="text-[11px] text-muted-foreground">{description}</p></div>)}{completed===steps.length&&g.growth_website&&g.growth_business_profile&&g.growth_keywords&&g.growth_monthly_leads_target&&<p className="text-xs text-muted-foreground">Cadastro e checklist completos. Indicadores de resultado dependem das fontes reais conectadas.</p>}</div></div><p className="mt-3 text-[11px] text-muted-foreground">Para atualizar os dados e as etapas, edite o cadastro do cliente. Resultados GA4, GSC e Google Business só serão exibidos após integração real.</p></section>})()}
              <ClientBilling client={detail} />
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <section className="rounded-lg border border-border bg-background"><div className="border-b border-border p-3 text-xs font-semibold">Comercial</div><div className="divide-y divide-border">{detailData.opportunities.slice(0,8).map(x => <div key={x.id} className="p-3"><div className="flex justify-between gap-3"><p className="text-sm font-semibold">{x.title}</p><span className="font-mono text-xs text-primary">R$ {Number(x.value||0).toLocaleString("pt-BR")}</span></div><p className="mt-1 text-[10px] uppercase text-muted-foreground">{x.stage}</p></div>)}{!detailData.opportunities.length && <p className="p-6 text-center text-xs text-muted-foreground">Sem oportunidades.</p>}</div></section>
                <section className="rounded-lg border border-border bg-background"><div className="border-b border-border p-3 text-xs font-semibold">Financeiro</div><div className="divide-y divide-border">{detailData.finance.slice(0,8).map(x => <div key={x.id} className="p-3"><div className="flex justify-between gap-3"><p className="text-sm font-semibold">{x.description}</p><span className="font-mono text-xs">R$ {Number(x.amount||0).toLocaleString("pt-BR")}</span></div><p className="mt-1 text-[10px] uppercase text-muted-foreground">{x.kind} · {x.status}</p></div>)}{!detailData.finance.length && <p className="p-6 text-center text-xs text-muted-foreground">Sem lançamentos vinculados.</p>}</div></section>
              </div>
            </>}
          </div>
      </Client360Dialog>}

      <Modal open={open} onClose={() => { if (!saving) setOpen(false); }} title={editingId ? "Editar cliente" : "Novo cliente"} onSubmit={save} testId="client-modal">
        <Field label="Tipo"><select value={f.form.kind} onChange={f.set("kind")} className={inputCls} data-testid="client-kind"><option value="company">Empresa</option><option value="person">Pessoa física</option></select></Field>
        <Field label="Nome / nome fantasia"><input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="client-name" /></Field>
        <Field label="Razão social"><input value={f.form.legal_name} onChange={f.set("legal_name")} className={inputCls} data-testid="client-legal-name" /></Field>
        <Field label="CPF / CNPJ / NIF"><input value={f.form.tax_id} onChange={f.set("tax_id")} className={inputCls} data-testid="client-tax-id" /></Field>
        {duplicateMatches.length>0&&<div role="alert" className="sm:col-span-2 rounded-md border border-amber-500/40 bg-amber-500/10 p-3 text-xs"><p className="font-semibold">Documento já cadastrado no mesmo país.</p><p className="mt-1">Não crie outro cadastro; reutilize o existente.</p>{duplicateMatches.map(row=><button type="button" key={row.id} onClick={()=>{if(window.confirm("Abrir o cadastro existente? Os dados não salvos deste formulário serão descartados."))openEdit(row)}} className="mt-2 block rounded border border-border px-2 py-1 text-primary">{row.name} · Abrir cadastro</button>)}</div>}
        <Field label="E-mail"><input type="email" value={f.form.email} onChange={f.set("email")} className={inputCls} data-testid="client-email" /></Field>
        <Field label="Telefone"><input value={f.form.phone} onChange={f.set("phone")} className={inputCls} data-testid="client-phone" /></Field>
        <Field label="WhatsApp"><input value={f.form.whatsapp} onChange={f.set("whatsapp")} className={inputCls} data-testid="client-whatsapp" /></Field>
        <Field label="Tags"><input value={f.form.tags} onChange={f.set("tags")} placeholder="vip, recorrente, indicação" className={inputCls} data-testid="client-tags" /></Field>

        <div className="sm:col-span-2 mt-2 flex items-center gap-2 border-t border-border pt-4"><MapPin size={14} className="text-primary" /><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Endereço</p></div>
        <Field label="Logradouro" span><input value={f.form.address?.street || ""} onChange={setAddress("street")} className={inputCls} data-testid="client-street" /></Field>
        <Field label="Número"><input value={f.form.address?.number || ""} onChange={setAddress("number")} className={inputCls} data-testid="client-number" /></Field>
        <Field label="Bairro"><input value={f.form.address?.district || ""} onChange={setAddress("district")} className={inputCls} data-testid="client-district" /></Field>
        <Field label="Cidade"><input value={f.form.address?.city || ""} onChange={setAddress("city")} className={inputCls} data-testid="client-city" /></Field>
        <Field label="Estado"><input value={f.form.address?.state || ""} onChange={setAddress("state")} className={inputCls} data-testid="client-state" /></Field>
        <Field label="CEP"><input value={f.form.address?.zip || ""} onChange={setAddress("zip")} className={inputCls} data-testid="client-zip" /></Field>
        <Field label="País"><input value={f.form.address?.country || ""} onChange={setAddress("country")} className={inputCls} data-testid="client-country" /></Field>

        <div className="sm:col-span-2 mt-2 flex items-center gap-2 border-t border-border pt-4"><SlidersHorizontal size={14} className="text-primary" /><div><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Campos do nicho</p><p className="mt-0.5 text-[11px] text-muted-foreground">{nicheConfig?.name || niche}</p></div></div>
        {clientFields.map((field) => <Field key={field.key} label={field.label} span={field.type === "textarea"}><DynamicField field={field} value={f.form.niche_data?.[field.key]} onChange={setNiche(field.key)} /></Field>)}
        <div className="sm:col-span-2 mt-2 flex items-center gap-2 border-t border-border pt-4"><Target size={14} className="text-primary" /><div><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Crescimento digital · onboarding</p><p className="mt-0.5 text-[11px] text-muted-foreground">Dados operacionais do cliente; não altera contratos, faturamento ou métricas.</p></div></div>
        <Field label="Segmento / nicho"><input className={inputCls} value={f.form.niche_data?.growth_segment||""} onChange={setNiche("growth_segment")} placeholder="Ex.: clínica, oficina, ótica" /></Field>
        <Field label="Serviço prioritário"><input className={inputCls} value={f.form.niche_data?.growth_primary_service||""} onChange={setNiche("growth_primary_service")} /></Field>
        <Field label="Site do cliente"><input type="url" className={inputCls} value={f.form.niche_data?.growth_website||""} onChange={setNiche("growth_website")} placeholder="https://..." /></Field>
        <Field label="Perfil da Empresa no Google"><input type="url" className={inputCls} value={f.form.niche_data?.growth_business_profile||""} onChange={setNiche("growth_business_profile")} placeholder="https://..." /></Field>
        <Field label="Meta mensal de contatos"><input type="number" min="0" step="1" className={inputCls} value={f.form.niche_data?.growth_monthly_leads_target||""} onChange={setNiche("growth_monthly_leads_target")} placeholder="Meta, não resultado" /></Field>
        <Field label="Canal prioritário"><select className={inputCls} value={f.form.niche_data?.growth_priority_channel||""} onChange={setNiche("growth_priority_channel")}><option value="">Selecionar</option><option value="google">Google / SEO local</option><option value="ads">Anúncios</option><option value="social">Redes sociais</option><option value="referrals">Indicações</option></select></Field>
        <Field label="Modelo de entrega"><select className={inputCls} value={f.form.niche_data?.growth_delivery_model||""} onChange={setNiche("growth_delivery_model")}><option value="">A definir</option><option value="new_site">Empresa sem site · criar site e rastreamento</option><option value="optimize_site">Empresa com site · otimizar conversão e SEO</option></select></Field>
        <Field label="Área de atendimento"><input className={inputCls} value={f.form.niche_data?.growth_service_area||""} onChange={setNiche("growth_service_area")} placeholder="Bairros, cidades ou regiões" /></Field>
        <Field label="Horário de atendimento" span><input className={inputCls} value={f.form.niche_data?.growth_business_hours||""} onChange={setNiche("growth_business_hours")} placeholder="Ex.: segunda a sexta, 9h às 18h" /></Field>
        <Field label="GA4 · ID de medição"><input className={inputCls} value={f.form.niche_data?.growth_ga4_measurement_id||""} onChange={setNiche("growth_ga4_measurement_id")} placeholder="G-XXXXXXXXXX" /></Field>
        <Field label="Search Console · propriedade"><input className={inputCls} value={f.form.niche_data?.growth_gsc_property||""} onChange={setNiche("growth_gsc_property")} placeholder="https://dominio.com.br/" /></Field>
        <Field label="Google Business · ID da localização"><input className={inputCls} value={f.form.niche_data?.growth_gbp_location_id||""} onChange={setNiche("growth_gbp_location_id")} placeholder="ID, não chave de API" /></Field>
        <Field label="Palavras-chave prioritárias" span><textarea rows={2} className={inputCls} value={f.form.niche_data?.growth_keywords||""} onChange={setNiche("growth_keywords")} placeholder="Separe por vírgulas; até 10 palavras-chave recomendadas" /></Field>
        <Field label="Objetivo de negócio" span><textarea rows={2} className={inputCls} value={f.form.niche_data?.growth_goal||""} onChange={setNiche("growth_goal")} placeholder="Ex.: aumentar agendamentos orgânicos na cidade" /></Field>
        <div className="sm:col-span-2 rounded-lg border border-border p-3"><p className="text-xs font-semibold">Checklist de implantação · 10 etapas</p><p className="mt-1 text-[11px] text-muted-foreground">Marque somente etapas concluídas e verificadas. O progresso é salvo no cadastro do cliente.</p><div className="mt-3 grid gap-2 sm:grid-cols-2">{[["kickoff","Kick-off e coleta"],["access","Acessos e credenciais"],["audit","Auditoria inicial"],["tracking","Tracking e Analytics"],["business","Perfil da Empresa no Google"],["seo","SEO local"],["website","Site e conversão"],["dashboard","Dashboard e indicadores"],["qa","Testes e QA"],["handoff","Entrega e treinamento"]].map(([key,label])=><label key={key} className="flex items-center gap-2 text-xs"><input type="checkbox" checked={f.form.niche_data?.[`growth_setup_${key}`]===true} onChange={e=>f.setForm(state=>({...state,niche_data:{...(state.niche_data||{}),[`growth_setup_${key}`]:e.target.checked}}))}/><span>{label}</span></label>)}</div></div>
        {editingId&&<div className="sm:col-span-2 rounded-lg border border-border p-3 space-y-3"><div><p className="text-sm font-semibold">Projetos Vercel vinculados</p><p className="text-xs text-muted-foreground">Associe somente projetos exclusivos do cliente. Projetos internos, compartilhados ou atribuídos a outros clientes não aparecem. Nenhuma suspensão ou cobrança será criada.</p></div><div className="max-h-56 space-y-2 overflow-y-auto">{vercelProjects.filter(linkableVercel).map(p=><label key={p.id} className="flex items-center gap-3 rounded-md border border-border p-2 text-xs"><input type="checkbox" checked={p.client_id===editingId} disabled={!!linkingProject||p.suspension_allowed} onChange={e=>assignProject(p,e.target.checked)}/><span className="min-w-0 flex-1"><strong className="block truncate">{p.project_name}</strong><span className="text-muted-foreground">{p.vercel_project_id}</span></span></label>)}</div><p className="text-[11px] text-muted-foreground">Projetos já vinculados a outros clientes ficam ocultos. A classificação como exclusivo pode ser revisada antes de habilitar qualquer suspensão.</p></div>}
        <Field label="Observações" span><textarea rows="4" value={f.form.notes} onChange={f.set("notes")} className={inputCls} data-testid="client-notes" /></Field>
      </Modal>
    </div>
  );
}

function Client360Dialog({header,children,onDismiss}) {
  const ref=useRef(null),closeRef=useRef(null);
  useEffect(()=>{
    const node=ref.current,trigger=document.activeElement;
    if(!node.open)node.showModal();
    closeRef.current?.focus();
    return()=>{
      if(node.open)node.close();
      if(trigger instanceof HTMLElement&&trigger.isConnected)trigger.focus();
    };
  },[]);
  return createPortal(
    <dialog ref={ref} aria-labelledby="atr-client360-title" data-testid="client360-dialog"
      className="atr-client360 rounded-xl border border-border bg-card text-foreground shadow-2xl"
      onCancel={event=>{event.preventDefault();onDismiss();}}>
      <header className="atr-client360-header flex items-start justify-between gap-3 border-b border-border p-4 sm:p-5">
        {header}
        <button ref={closeRef} type="button" onClick={onDismiss} aria-label="Fechar visão 360°" className="shrink-0 rounded-md border border-border p-2 hover:bg-secondary"><X size={19} aria-hidden="true"/></button>
      </header>
      <div className="atr-client360-scroll" data-testid="client360-scroll">{children}</div>
    </dialog>,document.body
  );
}
