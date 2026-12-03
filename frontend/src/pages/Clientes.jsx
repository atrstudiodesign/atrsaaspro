import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import "@/components/archive-directory.css";
import ClientBilling from "@/components/ClientBilling";
import { useEffect, useMemo, useState } from "react";
import { useLocation } from "react-router-dom";
import { Plus, Search, UsersRound, MapPin, SlidersHorizontal, X, Target, FileSignature, FolderKanban, Wallet } from "lucide-react";
import { toast } from "sonner";
import { http, apiError } from "@/lib/api";
import { Field, Modal, inputCls, useForm } from "@/components/ui-kit";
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
  const { state } = useLocation();
  const [items, setItems] = useState([]);
  const [vercelProjects, setVercelProjects] = useState([]);
  const [vercelLoadError,setVercelLoadError] = useState("");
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

  const reload = async () => {
    try {
      const { data } = await http.get("/clients");
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível carregar os clientes."));
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([http.get("/clients"), http.get("/niches")]).then(([clientsRes, nichesRes]) => {
      if (!active) return;
      setItems(Array.isArray(clientsRes.data) ? clientsRes.data : []);
      setNiches(Array.isArray(nichesRes.data) ? nichesRes.data : []);
    }).catch((err) => {
      if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar o cadastro de clientes."));
    });
    return () => { active = false; };
  }, []);

  const nicheConfig = useMemo(() => niches.find((item) => item.code === niche), [niches, niche]);
  const configuredFields = nicheConfig?.field_schema?.client_fields;
  const clientFields = Array.isArray(configuredFields) ? configuredFields.filter(field => field && typeof field.key === "string" && field.key) : fallbackFields;
  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((item) => !term || `${item.name} ${item.legal_name || ""} ${item.tax_id || ""} ${item.email || ""} ${item.phone || ""} ${item.whatsapp || ""}`.toLowerCase().includes(term));
  }, [items, query]);

  const setNiche = (key) => (event) => f.setForm((state) => ({ ...state, niche_data: { ...(state.niche_data || {}), [key]: event.target.value } }));
  const setAddress = (key) => (event) => f.setForm((state) => ({ ...state, address: { ...(state.address || {}), [key]: event.target.value } }));

  const loadVercelProjects=async()=>{try{const {data}=await http.get("/vercel-inventory");setVercelProjects(Array.isArray(data)?data:[]);setVercelLoadError("");}catch(err){setVercelLoadError(apiError(err.response?.data?.error,"Não foi possível carregar projetos da Vercel."))}};
  useEffect(()=>{loadVercelProjects()},[]);
  const openCreate = () => { setEditingId(null); f.reset(); setOpen(true); };
  const openEdit = (client) => {
    setEditingId(client.id);
    f.setForm({kind: client.kind || "company", name: client.name || "", legal_name: client.legal_name || "", tax_id: client.tax_id || "", email: client.email || "", phone: client.phone || "", whatsapp: client.whatsapp || "", tags: normalizeClientTags(client.tags), notes: client.notes || "", address: {street:"",number:"",district:"",city:"",state:"",zip:"",country:"Brasil",...normalizeClientAddress(client.address)}, niche_data: client.niche_data || {}});
    loadVercelProjects();
    setOpen(true);
  };


  const assignProject = async (project,assign) => {
    if(!editingId)return;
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
      toast.error(apiError(err.response?.data?.error, "Não foi possível salvar o cliente."));
    } finally { setSaving(false); }
  };

  const open360 = async (client) => {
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
      const name = String(client.name || "").trim().toLowerCase();
      const belongsToClient = (x, nameField) =>
        x.client_id ? String(x.client_id) === String(client.id) :
        String(x[nameField] || "").trim().toLowerCase() === name;
      setDetailData({
        opportunities: opportunities.filter(x => belongsToClient(x, "client")),
        proposals: proposals.filter(x => belongsToClient(x, "client_name")),
        projects: projects.filter(x => belongsToClient(x, "client")),
        finance: finance.filter(x => belongsToClient(x, "client")),
      });
    } catch (err) {
      setDetailLoadError(apiError(err.response?.data?.error, err.message || "Não foi possível carregar os registros vinculados."));
    } finally {
      setDetailLoading(false);
    }
  };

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

  return (
    <div className="rise customers-management-page space-y-6" data-testid="clientes-page">
  <ModuleOverview cards={[["Clientes cadastrados",countRows(items)],["Resultados da busca",items.length?filtered.length:null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

      <div className="customer-metrics-grid">
        {[
          { label: "Clientes", value: items.length, Icon: UsersRound },
          { label: "Com WhatsApp", value: items.filter(item => item.whatsapp).length, Icon: Target },
          { label: "Projetos vinculados", value: vercelProjects.filter(project => project.client_id).length, Icon: FolderKanban },
          { label: "Perfil operacional", value: nicheConfig?.name || niche, Icon: SlidersHorizontal },
        ].map(({ label, value, Icon }) => (
          <article className="customer-summary-card" key={label}><span className="customer-metric-icon"><Icon size={20} /></span><p>{label}</p><strong>{value}</strong></article>
        ))}
      </div>
      <section className="archive-directory-list">
        <header className="archive-directory-toolbar"><div><h2>Clientes cadastrados</h2><span>{filtered.length} na seleção</span></div><button type="button" onClick={openCreate} data-testid="new-client-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={15} /> Novo cliente</button></header>
      <div className="rounded-xl border border-border bg-card p-3">
        <div className="relative max-w-md"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar nome, documento, e-mail, telefone ou WhatsApp" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm" data-testid="clients-search" /></div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[940px] text-sm" data-testid="clients-table">
          <thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[.06em] text-muted-foreground"><th className="px-5 py-3">Cliente</th><th className="px-5 py-3">Documento</th><th className="px-5 py-3">Contato</th><th className="px-5 py-3">Localidade</th><th className="px-5 py-3">Tags</th><th className="px-5 py-3" /></tr></thead>
          <tbody>
            {filtered.map((item) => <tr key={item.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30"><td className="px-5 py-3.5"><button type="button" onClick={() => open360(item)} className="text-left font-semibold hover:text-primary">{item.name}</button><p className="text-xs text-muted-foreground">{item.legal_name || (item.kind === "person" ? "Pessoa física" : "Empresa")}</p></td><td className="px-5 py-3.5 font-mono text-xs text-muted-foreground">{item.tax_id || "—"}</td><td className="px-5 py-3.5"><p>{item.email || "—"}</p><p className="text-xs text-muted-foreground">{item.whatsapp || item.phone || "—"}</p></td><td className="px-5 py-3.5 text-xs text-muted-foreground">{[item.address?.city, item.address?.state].filter(Boolean).join(" / ") || "—"}</td><td className="px-5 py-3.5 text-xs text-muted-foreground">{normalizeClientTags(item.tags) || "—"}</td><td className="px-5 py-3.5 text-right"><RecordActions testIdPrefix={`client-${item.id}`} title={item.name} text={`${item.email||item.whatsapp||item.phone||"Sem contato"} · ${[item.address?.city,item.address?.state].filter(Boolean).join("/")||"Sem localidade"}`} onEdit={()=>openEdit(item)} onDelete={()=>remove(item.id)} document={{type:"FICHA DE CLIENTE",number:String(item.id).slice(0,8).toUpperCase(),title:item.name,subtitle:item.legal_name||"Cadastro de cliente",company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Documento",value:item.tax_id||"Não informado"},{label:"E-mail",value:item.email||"Não informado"},{label:"Telefone",value:item.whatsapp||item.phone||"Não informado"},{label:"Localidade",value:[item.address?.city,item.address?.state].filter(Boolean).join(" / ")||"Não informada"}],sections:[{title:"Tags",content:normalizeClientTags(item.tags)||"Sem tags"},{title:"Observações",content:item.notes||"Sem observações."}],responsible:user?.name||"Responsável"}}/></td></tr>)}
            {filtered.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-muted-foreground"><UsersRound size={20} className="mx-auto mb-2" />Nenhum cliente encontrado.</td></tr>}
          </tbody>
        </table>
      </div>

      </section>
      <section className="rounded-xl border border-primary/30 bg-card p-4" data-testid="vercel-projects-summary"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold">Projetos Vercel dos clientes</h2><p className="text-sm text-muted-foreground">{vercelProjects.length} projetos no inventário · {vercelProjects.filter(p=>p.client_id).length} vinculados. Para vincular: escolha um cliente e clique em Editar.</p></div><button type="button" onClick={loadVercelProjects} className="rounded-md border border-border px-3 py-2 text-sm font-semibold">Atualizar projetos</button></div>{vercelLoadError&&<p role="alert" className="mt-3 text-sm text-destructive">Erro ao consultar a Vercel: {vercelLoadError}</p>}</section>
      {detail && <div className="fixed inset-0 z-[90] bg-black/70 p-2 backdrop-blur-sm sm:p-4" onMouseDown={(e) => { if (e.target === e.currentTarget) setDetail(null); }}>
        <div className="mx-auto flex max-h-[calc(100dvh-1rem)] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-border bg-card shadow-2xl sm:mt-6">
          <div className="flex items-start justify-between border-b border-border p-4 sm:p-5">
            <div><button type="button" onClick={exportGrowthReport} disabled={detailLoading || !!detailLoadError} className="mb-2 rounded-md border border-border px-3 py-1 text-xs font-semibold disabled:opacity-50">Exportar relatório CSV</button><p className="text-[10px] font-semibold uppercase tracking-[.12em] text-primary">Cliente 360°</p><h2 className="mt-1 font-display text-xl font-bold">{detail.name}</h2><p className="mt-1 text-xs text-muted-foreground">{detail.email || detail.whatsapp || detail.phone || "Sem contato cadastrado"}</p></div>
            <button onClick={() => setDetail(null)} aria-label="Fechar"><X size={19}/></button>
          </div>
          <div className="flex flex-wrap items-end gap-2 border-b border-border px-4 py-3"><label className="text-xs">De<input aria-label="Data inicial do relatório" type="date" className="mt-1 block rounded-md border border-input bg-background p-2" value={reportFrom} onChange={e=>setReportFrom(e.target.value)}/></label><label className="text-xs">Até<input aria-label="Data final do relatório" type="date" className="mt-1 block rounded-md border border-input bg-background p-2" value={reportTo} onChange={e=>setReportTo(e.target.value)}/></label><button type="button" onClick={exportCompanyReport} disabled={detailLoading||!!detailLoadError||!!(reportFrom&&reportTo&&reportFrom>reportTo)} className="rounded-md border border-primary px-3 py-2 text-xs font-semibold disabled:opacity-50">Relatório por empresa CSV</button><button type="button" onClick={()=>open360(detail)} disabled={detailLoading} className="rounded-md border border-border px-3 py-2 text-xs">Atualizar dados</button></div><div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
            {detailLoading ? <p className="py-16 text-center text-sm text-muted-foreground">Carregando visão 360°…</p> : detailLoadError ? <div role="alert" className="rounded-lg border border-destructive p-4"><p className="text-sm font-semibold">Relatório indisponível: dados incompletos</p><p className="mt-2 text-xs">{detailLoadError}</p><button type="button" className="mt-3 rounded-md border border-border px-3 py-2 text-xs" onClick={() => open360(detail)}>Tentar novamente</button></div> : <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-lg border border-border bg-background p-4"><Target size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Oportunidades</p><p className="mt-1 font-display text-2xl font-bold">{detailData.opportunities.length}</p></div>
                <div className="rounded-lg border border-border bg-background p-4"><FileSignature size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Propostas</p><p className="mt-1 font-display text-2xl font-bold">{detailData.proposals.length}</p></div>
                <div className="rounded-lg border border-border bg-background p-4"><FolderKanban size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Projetos</p><p className="mt-1 font-display text-2xl font-bold">{detailData.projects.length}</p></div>
                <div className="rounded-lg border border-border bg-background p-4"><Wallet size={15} className="text-primary"/><p className="mt-3 text-xs text-muted-foreground">Financeiro</p><p className="mt-1 font-display text-2xl font-bold">{detailData.finance.length}</p></div>
              </div>
              {(() => {const g=detail.niche_data||{};const steps=[["kickoff","Kick-off e coleta"],["access","Acessos e credenciais"],["audit","Auditoria inicial"],["tracking","Tracking e Analytics"],["business","Perfil da Empresa no Google"],["seo","SEO local"],["website","Site e conversão"],["dashboard","Dashboard e indicadores"],["qa","Testes e QA"],["handoff","Entrega e treinamento"]];const completed=steps.filter(([k])=>g[`growth_setup_${k}`]===true).length;return <section className="mt-5 rounded-lg border border-border bg-background p-4" data-testid="client-growth-overview"><div className="flex flex-wrap items-center justify-between gap-3"><div><p className="text-sm font-semibold">Crescimento digital</p><p className="text-xs text-muted-foreground">Planejamento e implantação do cliente · sem indicadores simulados</p></div><span className="text-xs font-semibold">{completed} de {steps.length} etapas verificadas</span></div><div className="mt-3 h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{width:`${completed/steps.length*100}%`}} /></div><div className="mt-4 grid gap-3 text-xs sm:grid-cols-2"><p><span className="text-muted-foreground">Segmento:</span> {g.growth_segment||"Não informado"}</p><p><span className="text-muted-foreground">Serviço prioritário:</span> {g.growth_primary_service||"Não informado"}</p><p><span className="text-muted-foreground">Modelo:</span> {g.growth_delivery_model==="new_site"?"Novo site + crescimento":g.growth_delivery_model==="optimize_site"?"Otimização do site + crescimento":"Não definido"}</p><p><span className="text-muted-foreground">Área:</span> {g.growth_service_area||"Não informada"}</p><p><span className="text-muted-foreground">Horário:</span> {g.growth_business_hours||"Não informado"}</p><p><span className="text-muted-foreground">GA4:</span> {g.growth_ga4_measurement_id||"Não configurado"}</p><p><span className="text-muted-foreground">Search Console:</span> {g.growth_gsc_property||"Não configurado"}</p><p><span className="text-muted-foreground">Google Business (local):</span> {g.growth_gbp_location_id||"Não configurado"}</p><p><span className="text-muted-foreground">Meta mensal de contatos:</span> {g.growth_monthly_leads_target||"Não definida"}</p><p><span className="text-muted-foreground">Canal prioritário:</span> {g.growth_priority_channel||"Não definido"}</p><p className="sm:col-span-2"><span className="text-muted-foreground">Objetivo:</span> {g.growth_goal||"Não definido"}</p><p className="sm:col-span-2"><span className="text-muted-foreground">Palavras-chave:</span> {g.growth_keywords||"Não informadas"}</p>{g.growth_website&&<p className="break-all">Site: <a className="text-primary underline" href={g.growth_website} target="_blank" rel="noopener noreferrer">{g.growth_website}</a></p>}{g.growth_business_profile&&<p className="break-all">Google: <a className="text-primary underline" href={g.growth_business_profile} target="_blank" rel="noopener noreferrer">{g.growth_business_profile}</a></p>}</div><div className="mt-4 grid gap-2 sm:grid-cols-2">{steps.map(([key,label])=><div key={key} className="flex items-center gap-2 text-xs"><span className={g[`growth_setup_${key}`]===true?"text-primary":"text-muted-foreground"}>{g[`growth_setup_${key}`]===true?"✓":"○"}</span>{label}</div>)}</div><div className="mt-4 border-t border-border pt-3"><p className="text-xs font-semibold">Próximas ações recomendadas</p><div className="mt-2 space-y-2">{[...(!g.growth_website?[["Cadastrar o site do cliente","Permite preparar a auditoria técnica e o rastreamento."]]:[]),...(!g.growth_business_profile?[["Vincular o Perfil da Empresa no Google","Necessário para planejar a presença local."]]:[]),...(!g.growth_keywords?[["Definir palavras-chave prioritárias","Documente os termos e localidades relevantes."]]:[]),...(!g.growth_monthly_leads_target?[["Definir uma meta de contatos","Meta não representa conversões realizadas."]]:[]),...steps.filter(([key])=>g[`growth_setup_${key}`]!==true).slice(0,3).map(([,label])=>[`Concluir: ${label}`,"Validar a execução antes de marcar como concluída."])].slice(0,6).map(([title,description])=><div key={title} className="rounded-md border border-border p-2"><p className="text-xs font-medium">{title}</p><p className="text-[11px] text-muted-foreground">{description}</p></div>)}{completed===steps.length&&g.growth_website&&g.growth_business_profile&&g.growth_keywords&&g.growth_monthly_leads_target&&<p className="text-xs text-muted-foreground">Cadastro e checklist completos. Indicadores de resultado dependem das fontes reais conectadas.</p>}</div></div><p className="mt-3 text-[11px] text-muted-foreground">Para atualizar os dados e as etapas, edite o cadastro do cliente. Resultados GA4, GSC e Google Business só serão exibidos após integração real.</p></section>})()}
              <ClientBilling client={detail} />
              <div className="mt-5 grid gap-4 lg:grid-cols-2">
                <section className="rounded-lg border border-border bg-background"><div className="border-b border-border p-3 text-xs font-semibold">Comercial</div><div className="divide-y divide-border">{detailData.opportunities.slice(0,8).map(x => <div key={x.id} className="p-3"><div className="flex justify-between gap-3"><p className="text-sm font-semibold">{x.title}</p><span className="font-mono text-xs text-primary">R$ {Number(x.value||0).toLocaleString("pt-BR")}</span></div><p className="mt-1 text-[10px] uppercase text-muted-foreground">{x.stage}</p></div>)}{!detailData.opportunities.length && <p className="p-6 text-center text-xs text-muted-foreground">Sem oportunidades.</p>}</div></section>
                <section className="rounded-lg border border-border bg-background"><div className="border-b border-border p-3 text-xs font-semibold">Financeiro</div><div className="divide-y divide-border">{detailData.finance.slice(0,8).map(x => <div key={x.id} className="p-3"><div className="flex justify-between gap-3"><p className="text-sm font-semibold">{x.description}</p><span className="font-mono text-xs">R$ {Number(x.amount||0).toLocaleString("pt-BR")}</span></div><p className="mt-1 text-[10px] uppercase text-muted-foreground">{x.kind} · {x.status}</p></div>)}{!detailData.finance.length && <p className="p-6 text-center text-xs text-muted-foreground">Sem lançamentos vinculados.</p>}</div></section>
              </div>
            </>}
          </div>
        </div>
      </div>}

      <Modal open={open} onClose={() => { if (!saving) setOpen(false); }} title={editingId ? "Editar cliente" : "Novo cliente"} onSubmit={save} testId="client-modal">
        <Field label="Tipo"><select value={f.form.kind} onChange={f.set("kind")} className={inputCls} data-testid="client-kind"><option value="company">Empresa</option><option value="person">Pessoa física</option></select></Field>
        <Field label="Nome / nome fantasia"><input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="client-name" /></Field>
        <Field label="Razão social"><input value={f.form.legal_name} onChange={f.set("legal_name")} className={inputCls} data-testid="client-legal-name" /></Field>
        <Field label="CPF / CNPJ / NIF"><input value={f.form.tax_id} onChange={f.set("tax_id")} className={inputCls} data-testid="client-tax-id" /></Field>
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
        {editingId&&<div className="sm:col-span-2 rounded-lg border border-border p-3 space-y-3"><div><p className="text-sm font-semibold">Projetos Vercel vinculados</p><p className="text-xs text-muted-foreground">Selecione os projetos deste cliente. Nenhum site será suspenso e nenhuma cobrança será criada.</p></div><div className="max-h-56 space-y-2 overflow-y-auto">{vercelProjects.filter(p=>!p.client_id||p.client_id===editingId).map(p=><label key={p.id} className="flex items-center gap-3 rounded-md border border-border p-2 text-xs"><input type="checkbox" checked={p.client_id===editingId} disabled={!!linkingProject} onChange={e=>assignProject(p,e.target.checked)}/><span className="min-w-0 flex-1"><strong className="block truncate">{p.project_name}</strong><span className="text-muted-foreground">{p.vercel_project_id}</span></span></label>)}</div><p className="text-[11px] text-muted-foreground">Projetos já vinculados a outros clientes ficam ocultos. A classificação como exclusivo pode ser revisada antes de habilitar qualquer suspensão.</p></div>}
        <Field label="Observações" span><textarea rows="4" value={f.form.notes} onChange={f.set("notes")} className={inputCls} data-testid="client-notes" /></Field>
      </Modal>
    </div>
  );
}
