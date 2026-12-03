import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import SoftwarePortfolio from "@/components/SoftwarePortfolio";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Search, WalletCards, CircleDollarSign, AlertTriangle, TrendingUp } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import HostingManager from "@/components/HostingManager";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const STATUS = ["pendente", "pago", "atrasado"];
const STATUS_LABEL = { pendente: "Pendente", pago: "Pago", atrasado: "Atrasado" };

function Kpi({ icon: Icon, label, value, detail, tone = "" }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className={`mt-2 font-display text-xl font-bold tracking-tight ${tone}`}>{value}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{detail}</p>
        </div>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/15 bg-primary/5 text-primary">
          <Icon size={16} />
        </div>
      </div>
    </div>
  );
}

export default function Financeiro() {
  const { user } = useAuth();
  const [tab, setTab] = useState("receber");
  const [section, setSection] = useState("lancamentos");
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleEditingId,setScheduleEditingId]=useState(null);
  const [scheduleMode, setScheduleMode] = useState("recorrente");
  const [scheduleForm, setScheduleForm] = useState({description:"",kind:"receber",amount:"",first_due_date:"",installment_count:"",category:"Geral",project_id:"",client:""});
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState(null);
  const f = useForm({ description: "", kind: "receber", amount: "", due_date: "", status: "pendente", category: "Geral", project_id: "", client: "" });

  const load = async () => {
    try {
      const [financeRes, projectsRes, schedulesRes] = await Promise.all([http.get("/finance"), http.get("/projects"), http.get("/finance-schedules")]);
      setSchedules(Array.isArray(schedulesRes.data) ? schedulesRes.data : []);
      setItems(Array.isArray(financeRes.data) ? financeRes.data : []);
      setProjects(Array.isArray(projectsRes.data) ? projectsRes.data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar o financeiro."));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const projectName = (id) => projects.find((p) => p.id === id)?.name || "—";

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return items.filter((i) => {
      if (i.kind !== tab) return false;
      if (!term) return true;
      const linkedProject = projects.find((project) => project.id === i.project_id)?.name || "";
      return `${i.description} ${i.category || ""} ${i.client || ""} ${linkedProject}`.toLowerCase().includes(term);
    });
  }, [items, projects, query, tab]);

  const stats = useMemo(() => {
    const list = items.filter((i) => i.kind === tab);
    const total = list.reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const paid = list.filter((i) => i.status === "pago").reduce((sum, item) => sum + Number(item.amount || 0), 0);
    const overdue = list.filter((i) => i.status !== "pago" && i.due_date && i.due_date < today).reduce((sum, item) => sum + Number(item.amount || 0), 0);
    return { total, paid, open: total - paid, overdue };
  }, [items, tab, today]);

  const netPosition = useMemo(() => {
    const receivable = items.filter((i) => i.kind === "receber" && i.status !== "pago").reduce((sum, i) => sum + Number(i.amount || 0), 0);
    const payable = items.filter((i) => i.kind === "pagar" && i.status !== "pago").reduce((sum, i) => sum + Number(i.amount || 0), 0);
    return receivable - payable;
  }, [items]);

  const openCreate = () => { setEditingId(null); f.reset(); f.setForm((state) => ({ ...state, kind: tab })); setOpen(true); };
  const editSchedule=(item)=>{setScheduleEditingId(item.id);setScheduleMode(item.installment_count?"parcelado":"recorrente");setScheduleForm({description:item.description,kind:item.kind,amount:String(item.amount),first_due_date:item.first_due_date,installment_count:item.installment_count||"",category:item.category,project_id:item.project_id||"",client:item.client||""});setScheduleOpen(true);};
  const openEdit = (item) => {
    setEditingId(item.id);
    setTab(item.kind || "receber");
    f.setForm({ description:item.description||"", kind:item.kind||"receber", amount:String(item.amount||""), due_date:item.due_date||"", status:item.status||"pendente", category:item.category||"Geral", project_id:item.project_id||"", client:item.client||"" });
    setOpen(true);
  };
  const save = async (e) => {
    e.preventDefault();
    try {
      const payload={ ...f.form, kind: f.form.kind || tab, amount:Number(f.form.amount)||0, project_id:f.form.project_id||null };
      if(editingId) await http.put(`/finance/${editingId}`, payload); else await http.post("/finance", payload);
      setOpen(false); setEditingId(null); f.reset(); await load(); toast.success(editingId ? "Lançamento atualizado" : "Lançamento criado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível salvar o lançamento."));
    }
  };


  const createSchedule = async (event) => {
    event.preventDefault();
    try {
      const payload={...scheduleForm,amount:Number(scheduleForm.amount),kind:scheduleForm.kind||tab,project_id:scheduleForm.project_id||null,installment_count:scheduleMode==="recorrente"?null:Number(scheduleForm.installment_count)};
      const wasEditing=Boolean(scheduleEditingId);
      if(wasEditing)await http.put(`/finance-schedules/${scheduleEditingId}`,payload);else await http.post("/finance-schedules",payload);
      setScheduleEditingId(null);setScheduleOpen(false);
      await load();
      toast.success(wasEditing?"Mensalidade atualizada":"Cobrança cadastrada");
    } catch(err){toast.error(apiError(err.response?.data?.error,"Falha ao cadastrar cobrança"));}
  };
  const changeScheduleStatus = async (item, status) => {
    try {await http.put(`/finance-schedules/${item.id}`,{status});await load();toast.success("Recorrência atualizada");}
    catch(err){toast.error(apiError(err.response?.data?.error,"Falha ao atualizar recorrência"));}
  };
  const generateSchedules = async () => {
    try {const {data}=await http.post("/finance-schedules/generate",{});await load();toast.success(`${data.created||0} lançamento(s) gerado(s)`);}
    catch(err){toast.error(apiError(err.response?.data?.error,"Falha ao gerar lançamentos"));}
  };
  const removeSchedule = async (item) => {
    if (!window.confirm(`Excluir a cobrança automática "${item.description}"? Lançamentos pagos ou vinculados ao Asaas serão preservados e bloqueiam a exclusão.`)) return;
    try {
      await http.delete(`/finance-schedules/${item.id}`);
      await load();
      toast.success("Cobrança automática removida");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível excluir a cobrança automática."));
    }
  };

  const update = async (id, patch) => {
    try {
      await http.put(`/finance/${id}`, patch);
      setItems((current) => current.map((item) => item.id === id ? { ...item, ...patch } : item));
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível atualizar o lançamento."));
    }
  };

  const remove = async (id) => {
    try {
      await http.delete(`/finance/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      toast.success("Lançamento removido");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover o lançamento."));
    }
  };

  return (
    <div data-testid="financeiro-page" className="rise space-y-6">
      <PageHeader
        title="Financeiro"
        subtitle="Recebimentos, pagamentos e posição de caixa conectados diretamente aos projetos."
        action={
          <div className="flex flex-wrap gap-2">
            <button onClick={()=>{setScheduleEditingId(null);setScheduleMode("recorrente");setScheduleForm({description:"",kind:tab,amount:"",first_due_date:"",installment_count:"",category:"Geral",project_id:"",client:""});setScheduleOpen(true);}} className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary">+ Cobrança recorrente / parcelada</button>
            <button onClick={openCreate} data-testid="new-finance-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
              <Plus size={15} /> Novo lançamento
            </button>
          </div>
        }
      />
  <ModuleOverview cards={[["A receber em aberto",countRows(items,x=>x.kind==="receber"&&x.status!=="pago")],["A pagar em aberto",countRows(items,x=>x.kind==="pagar"&&x.status!=="pago")],["Lançamentos pagos",countRows(items,x=>x.status==="pago")],["Programações",countRows(schedules)]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>


      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={CircleDollarSign} label={tab === "receber" ? "Total a receber" : "Total a pagar"} value={brlFull(stats.total)} detail={`${filtered.length} lançamentos visíveis`} />
        <Kpi icon={WalletCards} label="Liquidado" value={brlFull(stats.paid)} detail="Lançamentos marcados como pagos" tone="text-emerald-600 dark:text-emerald-400" />
        <Kpi icon={AlertTriangle} label="Vencido" value={brlFull(stats.overdue)} detail="Valores em atraso" tone={stats.overdue > 0 ? "text-destructive" : ""} />
        <Kpi icon={TrendingUp} label="Posição líquida" value={brlFull(netPosition)} detail="A receber em aberto menos a pagar" tone={netPosition < 0 ? "text-destructive" : ""} />
      </div>

      <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-2" data-testid="finance-sections">
        {[
          ["lancamentos","Lançamentos"],
          ["automaticas","Cobranças automáticas"],
          ["hospedagens","Hospedagens"],
          ["sistemas","Vendas de sistemas"],
        ].map(([id,label])=>(
          <button key={id} type="button" onClick={()=>setSection(id)}
            className={`rounded-md px-3 py-2 text-xs font-semibold ${section===id?"bg-primary text-primary-foreground":"text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
            {label}
          </button>
        ))}
      </div>

      {section==="lancamentos" && <>
      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 md:flex-row md:items-center md:justify-between">
        <div className="flex gap-1 rounded-md border border-border bg-background p-0.5">
          {[["receber", "Contas a receber"], ["pagar", "Contas a pagar"]].map(([id, label]) => (
            <button key={id} onClick={() => setTab(id)} data-testid={`finance-tab-${id}`}
              className={`rounded px-3 py-2 text-xs font-semibold ${tab === id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="relative w-full md:max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar lançamento, projeto ou categoria..."
            data-testid="finance-search" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10" />
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[920px] text-sm" data-testid="finance-table">
          <thead>
            <tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              <th className="px-5 py-3 font-semibold">Descrição</th>
              <th className="px-5 py-3 font-semibold">Projeto</th>
              <th className="px-5 py-3 font-semibold">Categoria</th>
              <th className="px-5 py-3 font-semibold">Vencimento</th>
              <th className="px-5 py-3 text-right font-semibold">Valor</th>
              <th className="px-5 py-3 font-semibold">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((i) => {
              const late = i.status !== "pago" && i.due_date && i.due_date < today;
              const displayStatus = late && i.status !== "pago" ? "atrasado" : i.status;
              return (
                <tr key={i.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30">
                  <td className="px-5 py-3.5">
                    <p className="font-medium">{i.description}</p>
                    {i.client && <p className="mt-0.5 text-xs text-muted-foreground">{i.client}</p>}
                  </td>
                  <td className="px-5 py-3.5 text-muted-foreground">{i.project_id ? projectName(i.project_id) : "—"}</td>
                  <td className="px-5 py-3.5 text-muted-foreground">{i.category || "Geral"}</td>
                  <td className={`px-5 py-3.5 font-mono text-xs ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{i.due_date ? new Date(`${i.due_date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold">{brlFull(i.amount)}</td>
                  <td className="px-5 py-3.5">
                    <select value={i.status} onChange={(e) => update(i.id, { status: e.target.value })} data-testid={`finance-status-${i.id}`}
                      className={`h-8 rounded-md border px-2 text-xs outline-none ${displayStatus === "pago" ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400" : displayStatus === "atrasado" ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-input bg-background"}`}>
                      {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-3.5 text-right">
                    <RecordActions testIdPrefix={`finance-${i.id}`} title={i.description} text={`${i.kind==="receber"?"A receber":"A pagar"} · ${brlFull(i.amount)} · venc. ${i.due_date||"sem data"}`} onEdit={()=>openEdit(i)} onDelete={()=>remove(i.id)} document={{type:i.kind==="receber"?"CONTA A RECEBER":"CONTA A PAGAR",number:String(i.id).slice(0,8).toUpperCase(),title:i.description,subtitle:i.category||"Financeiro",company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Cliente",value:i.client||"Não informado"},{label:"Projeto",value:i.project_id?projectName(i.project_id):"Sem projeto"},{label:"Vencimento",value:i.due_date?new Date(`${i.due_date}T12:00:00`).toLocaleDateString("pt-BR"):"—"},{label:"Status",value:STATUS_LABEL[i.status]||i.status}],rows:[{description:i.description,quantity:1,unit:Number(i.amount||0),total:Number(i.amount||0)}],total:Number(i.amount||0),notes:`Categoria: ${i.category||"Geral"}`,responsible:user?.name||"Responsável"}}/>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhum lançamento encontrado.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      </>}

      {section==="automaticas" && <section className="rounded-xl border border-border bg-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><h2 className="font-semibold">Cobranças automáticas</h2><p className="text-xs text-muted-foreground">Modelos mensais e parcelamentos. Cada pagamento permanece independente.</p></div>
          <button onClick={generateSchedules} className="rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary">Atualizar lançamentos</button>
        </div>
        {schedules.length===0?<p className="text-xs text-muted-foreground">Nenhuma cobrança recorrente cadastrada.</p>:<div className="grid gap-2 md:grid-cols-2">
          {schedules.map(s=><div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border p-3">
            <div><p className="text-sm font-semibold">{s.description}</p><p className="text-xs text-muted-foreground">{brlFull(s.amount)} · {s.installment_count?`${s.installment_count} parcelas`:"Mensal, sem prazo"} · 1º vencimento {new Date(s.first_due_date+"T12:00:00").toLocaleDateString("pt-BR")}</p></div>
            <div className="flex items-center gap-2">
              <button type="button" onClick={()=>editSchedule(s)} className="rounded-md border border-border px-3 py-2 text-xs font-semibold">Alterar</button>
              <button type="button" onClick={()=>removeSchedule(s)} className="rounded-md border border-destructive/30 px-3 py-2 text-xs font-semibold text-destructive">Excluir</button>
            </div>
            <select aria-label="Status da recorrência" value={s.status} onChange={e=>changeScheduleStatus(s,e.target.value)} className={inputCls+" w-auto text-xs"}>
              <option value="ativo">Ativo</option><option value="pausado">Pausado</option><option value="cancelado">Cancelado</option>
            </select>
          </div>)}
        </div>}
      </section>}
      {section==="hospedagens" && <HostingManager onFinanceChange={load} />}
      {section==="sistemas" && <SoftwarePortfolio onChange={load} />}

      <Modal open={scheduleOpen} onClose={()=>{setScheduleOpen(false);setScheduleEditingId(null)}} title={scheduleEditingId?"Editar cobrança automática":"Cadastrar cobrança automática"} onSubmit={createSchedule} testId="finance-schedule-modal">
        <Field label="Tipo" span><select disabled={!!scheduleEditingId} className={inputCls} value={scheduleMode} onChange={e=>setScheduleMode(e.target.value)}><option value="recorrente">Mensalidade recorrente</option><option value="parcelado">Parcelamento com prazo</option></select></Field>
        <Field label="Descrição" span><input required className={inputCls} value={scheduleForm.description} onChange={e=>setScheduleForm({...scheduleForm,description:e.target.value})}/></Field>
        <Field label="Natureza"><select className={inputCls} value={scheduleForm.kind} onChange={e=>setScheduleForm({...scheduleForm,kind:e.target.value})}><option value="receber">A receber</option><option value="pagar">A pagar</option></select></Field>
        <Field label="Valor de cada cobrança (R$)"><input required type="number" min="0.01" step="0.01" className={inputCls} value={scheduleForm.amount} onChange={e=>setScheduleForm({...scheduleForm,amount:e.target.value})}/></Field>
        <Field label="Primeiro vencimento"><input disabled={!!scheduleEditingId} required type="date" className={inputCls} value={scheduleForm.first_due_date} onChange={e=>setScheduleForm({...scheduleForm,first_due_date:e.target.value})}/></Field>
        {scheduleMode==="parcelado"&&<Field label="Quantidade de parcelas"><input disabled={!!scheduleEditingId} required type="number" min="1" max="240" step="1" className={inputCls} value={scheduleForm.installment_count} onChange={e=>setScheduleForm({...scheduleForm,installment_count:e.target.value})}/></Field>}
        <Field label="Cliente"><input className={inputCls} value={scheduleForm.client} onChange={e=>setScheduleForm({...scheduleForm,client:e.target.value})}/></Field>
        <Field label="Categoria"><input className={inputCls} value={scheduleForm.category} onChange={e=>setScheduleForm({...scheduleForm,category:e.target.value})}/></Field>
        <Field label="Projeto" span><select className={inputCls} value={scheduleForm.project_id} onChange={e=>setScheduleForm({...scheduleForm,project_id:e.target.value})}><option value="">Sem projeto</option>{projects.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        {scheduleEditingId&&<p className="col-span-full text-xs text-muted-foreground">Atualiza o modelo e parcelas futuras pendentes sem boleto Asaas. Parcelas pagas ou emitidas no Asaas não são alteradas.</p>}
        <p className="col-span-full text-xs text-muted-foreground">São gerados lançamentos até 45 dias à frente, sem marcar pagamento automaticamente. Pausar ou cancelar preserva o histórico.</p>
      </Modal>

      <Modal open={open} onClose={() => {setOpen(false);setEditingId(null)}} title={editingId ? "Alterar lançamento" : (tab === "receber" ? "Nova conta a receber" : "Nova conta a pagar")} onSubmit={save} testId="finance-modal">
        <Field label="Descrição" span><input required value={f.form.description} onChange={f.set("description")} className={inputCls} data-testid="finance-description-input" /></Field>
        <Field label="Valor (R$)"><input required type="number" min="0" step="0.01" value={f.form.amount} onChange={f.set("amount")} className={inputCls} data-testid="finance-amount-input" /></Field>
        <Field label="Vencimento"><input required type="date" value={f.form.due_date} onChange={f.set("due_date")} className={inputCls} data-testid="finance-due-input" /></Field>
        <Field label="Categoria"><input value={f.form.category} onChange={f.set("category")} className={inputCls} data-testid="finance-category-input" /></Field>
        <Field label="Status">
          <select value={f.form.status} onChange={f.set("status")} className={inputCls} data-testid="finance-status-select">
            {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
          </select>
        </Field>
        <Field label="Cliente" span><input className={inputCls} value={f.form.client||""} onChange={f.set("client")} /></Field>
        <Field label="Projeto" span>
          <select value={f.form.project_id} onChange={f.set("project_id")} className={inputCls} data-testid="finance-project-select">
            <option value="">Sem projeto</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        {editingId&&<div className="col-span-full"><button type="button" onClick={()=>{setOpen(false);setEditingId(null);setScheduleEditingId(null);setScheduleMode("recorrente");setScheduleForm({description:f.form.description,kind:f.form.kind,amount:String(f.form.amount),first_due_date:f.form.due_date||"",installment_count:"",category:f.form.category,project_id:f.form.project_id||"",client:f.form.client||""});setScheduleOpen(true);}} className="rounded-md border border-border px-3 py-2 text-sm">Criar nova mensalidade com estes dados</button><p className="text-xs text-muted-foreground mt-1">Cria um modelo independente; não converte nem duplica o lançamento atual automaticamente.</p></div>}
      </Modal>
    </div>
  );
}
