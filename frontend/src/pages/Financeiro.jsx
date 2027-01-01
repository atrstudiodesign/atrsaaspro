import EvidenceBreakdown from "@/features/premium-workspace/EvidenceBreakdown";
import { ActionDialog } from "@/features/google-actions/ActionDialog";
import { useLocation } from "react-router-dom";
import { MoneyBars } from "@/features/finance-overview/FinancePanels";
import { inPeriod, matchesLedger, partitionFinance, periodFor, possibleRepeats, spToday } from "@/features/finance-overview/model.mjs";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import SoftwarePortfolio from "@/components/SoftwarePortfolio";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Plus, Search } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import HostingManager from "@/components/HostingManager";
import AsaasReconciliationPanel, { canReviewAsaas } from "@/features/finance-overview/AsaasReconciliationPanel";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const STATUS = ["pendente", "pago", "atrasado"];
const STATUS_LABEL = { pendente: "Pendente", pago: "Pago", atrasado: "Atrasado" };

export default function Financeiro() {
  const { user } = useAuth();
  const { state } = useLocation();
  const [tab, setTab] = useState("receber");
  const [section, setSection] = useState("lancamentos");
  const [chartsOpen,setChartsOpen]=useState(false);
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [scheduleEditingId,setScheduleEditingId]=useState(null);
  const [scheduleMode, setScheduleMode] = useState("recorrente");
  const [scheduleForm, setScheduleForm] = useState({description:"",kind:"receber",amount:"",first_due_date:"",installment_count:"",category:"Geral",project_id:"",client:""});
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState(() => typeof state?.dashboardSearch === "string" ? state.dashboardSearch : "");
  useEffect(()=>{if(typeof state?.dashboardSearch==="string")setQuery(state.dashboardSearch);},[state?.searchToken,state?.dashboardSearch]);
  const [ledgerStatus,setLedgerStatus] = useState(() => state?.dashboardLedgerStatus === "late" ? "late" : "open");
  const [preset,setPreset] = useState("all"), [start,setStart] = useState(""), [end,setEnd] = useState("");
  const [review,setReview] = useState(false);
  const [loadState,setLoadState] = useState("loading");
  const saveLock=useRef(false),scheduleLock=useRef(false);

  const [editingId, setEditingId] = useState(null);
  const f = useForm({ description: "", kind: "receber", amount: "", due_date: "", status: "pendente", category: "Geral", project_id: "", client: "" });

  const load = async () => {
    setLoadState("loading");
    const [finance,projectList,scheduleList] = await Promise.allSettled([http.get("/finance"),http.get("/projects"),http.get("/finance-schedules")]);
    const loaded=finance.status==="fulfilled" && Array.isArray(finance.value.data);
    setItems(loaded?finance.value.data:[]);
    if(projectList.status==="fulfilled")setProjects(Array.isArray(projectList.value.data)?projectList.value.data:[]);
    if(scheduleList.status==="fulfilled")setSchedules(Array.isArray(scheduleList.value.data)?scheduleList.value.data:[]);
    setLoadState(loaded?"ready":"error");
    if(!loaded)toast.error("Não foi possível confirmar os lançamentos.");
    else if(projectList.status==="rejected"||scheduleList.status==="rejected")toast.warning("Lançamentos carregados. Projetos ou recorrências não puderam ser confirmados.");
  };

  useEffect(() => {
    load();
  }, []);

  const today = spToday();
  const projectName = (id) => projects.find((p) => p.id === id)?.name || "—";

  const period=periodFor(today,preset,start,end);
  const duplicates=useMemo(()=>possibleRepeats(items),[items]);
  const scoped=useMemo(()=>{
    const term=query.trim().toLowerCase();
    return items.filter(i=>i.kind===tab && (!review||duplicates.ids.has(i.id)) && (!term ||
      `${i.description} ${i.category||""} ${i.client||""} ${projects.find(p=>p.id===i.project_id)?.name||""}`.toLowerCase().includes(term)));
  },[items,projects,query,tab,review,duplicates]);
  const periodRows=scoped.filter(i=>inPeriod(i,period));
  const filtered=periodRows.filter(i=>matchesLedger(i,ledgerStatus,today));
  const stats=partitionFinance(periodRows,today);
  const comparison=period?.previous ? partitionFinance(scoped.filter(i=>inPeriod(i,period.previous)),today) : null;
  const delta=comparison?stats.total-comparison.total:0;
  const money=value=>loadState==="ready"&&period?brlFull(value):null;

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
    if(saveLock.current)return;saveLock.current=true;
    try {
      const payload={ ...f.form, kind: f.form.kind || tab, amount:Number(f.form.amount)||0, project_id:f.form.project_id||null };
      if(editingId) await http.put(`/finance/${editingId}`, payload); else await http.post("/finance", payload);
      setOpen(false); setEditingId(null); f.reset(); await load(); toast.success(editingId ? "Lançamento atualizado" : "Lançamento criado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível salvar o lançamento."));
    } finally {saveLock.current=false;}
  };


  const createSchedule = async (event) => {
    event.preventDefault();
    if(scheduleLock.current)return;scheduleLock.current=true;
    try {
      const payload={...scheduleForm,amount:Number(scheduleForm.amount),kind:scheduleForm.kind||tab,project_id:scheduleForm.project_id||null,installment_count:scheduleMode==="recorrente"?null:Number(scheduleForm.installment_count)};
      const wasEditing=Boolean(scheduleEditingId);
      if(wasEditing)await http.put(`/finance-schedules/${scheduleEditingId}`,payload);else await http.post("/finance-schedules",payload);
      setScheduleEditingId(null);setScheduleOpen(false);
      await load();
      toast.success(wasEditing?"Mensalidade atualizada":"Cobrança cadastrada");
    } catch(err){toast.error(apiError(err.response?.data?.error,"Falha ao cadastrar cobrança"));} finally {scheduleLock.current=false;}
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

      <div className="finance-workspaces flex gap-2 rounded-xl border border-border bg-card p-2" role="group" aria-label="Áreas do financeiro" data-testid="finance-sections">
        {[
          ["lancamentos","Lançamentos"],
          ["automaticas","Cobranças automáticas"],
          ["hospedagens","Hospedagens"],
          ["sistemas","Vendas de sistemas"],
          ...(canReviewAsaas(user)?[["asaas","Conciliação Asaas"]]:[]),
        ].map(([id,label])=>(
          <button key={id} type="button" onClick={()=>setSection(id)} aria-pressed={section===id}
            className={`rounded-md px-3 py-2 text-xs font-semibold ${section===id?"bg-primary text-primary-foreground":"text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>
            {label}
          </button>
        ))}
      </div>

      {section==="asaas"&&canReviewAsaas(user)&&<AsaasReconciliationPanel key={user.id+":"+user.tenant_id} user={user}/>}
      {section==="lancamentos" && <>
      <section id="module-details" tabIndex={-1} className="musi-finance-toolbar atr-module-details-anchor rounded-xl border border-border bg-card p-4 space-y-3" aria-labelledby="finance-filter-title">
        <h2 id="finance-filter-title" className="sr-only">Filtrar lançamentos</h2>
        <div className="musi-finance-kind flex flex-wrap items-center justify-between gap-2"><div className="flex gap-1 rounded-md border border-border bg-background p-0.5">
          {[["receber","Contas a receber"],["pagar","Contas a pagar"]].map(([id,label])=><button type="button" key={id} onClick={()=>setTab(id)} aria-pressed={tab===id} data-testid={`finance-tab-${id}`} className={`rounded px-3 py-2 text-xs font-semibold ${tab===id?"bg-primary/15 text-primary":"text-muted-foreground"}`}>{label}</button>)}
        </div><button type="button" onClick={()=>{setReview(x=>!x);setLedgerStatus(review?"open":"all");setPreset("all");setQuery("");}} aria-pressed={review} className="rounded-md border border-border px-3 py-2 text-xs font-semibold">Revisar possíveis repetições ({duplicates.groups})</button></div>
        {review&&<p className="text-xs text-muted-foreground">Mostra registros parecidos pelo valor, vencimento, descrição e vínculo. São candidatos à revisão, não duplicidades confirmadas. Nenhum lançamento foi apagado ou excluído do cálculo geral.</p>}
        <div className="atr-finance-filters">
          <label className="text-xs font-semibold">Período<select value={preset} onChange={e=>setPreset(e.target.value)} className={inputCls}><option value="all">Todos os vencimentos</option><option value="month">Mês atual</option><option value="rolling">Últimos 30 dias</option><option value="custom">Datas específicas</option></select></label>
          <label className="text-xs font-semibold">Status da lista<select value={ledgerStatus} onChange={e=>setLedgerStatus(e.target.value)} className={inputCls}><option value="open">Em aberto</option><option value="late">Vencidos</option><option value="paid">Pagos</option><option value="all">Todos os status</option></select></label>
          {preset==="custom"&&<><label className="text-xs font-semibold">De<input type="date" value={start} onChange={e=>setStart(e.target.value)} className={inputCls}/></label><label className="text-xs font-semibold">Até<input type="date" value={end} onChange={e=>setEnd(e.target.value)} className={inputCls}/></label></>}
          <label className="relative text-xs font-semibold">Buscar <Search aria-hidden="true" size={14} className="absolute right-2 bottom-3 text-muted-foreground"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Lançamento, cliente ou projeto" data-testid="finance-search" className={inputCls+" pr-7"}/></label>
        </div>
        {!period&&<p role="alert" className="text-xs text-destructive">Informe um intervalo de datas válido.</p>}
      </section>

      <ModuleOverview inlineAnalysis title="Painel financeiro" target="finance-ledger" description="Valores por vencimento, não por data de pagamento. Os cards incluem todos os status do período; o filtro de status vale para a lista." loading={loadState==="loading"} actionLabel="Ir para lançamentos"
        cards={[[tab==="receber"?"Total a receber":"Total a pagar",money(stats.total),loadState==="ready"&&comparison&&period?`${delta===0?"Sem variação":delta>0?"+"+brlFull(delta):"-"+brlFull(Math.abs(delta))} vs período anterior equivalente`:"Sem comparação confirmada"],[ "Liquidado",money(stats.paid)],["Em aberto",money(stats.open)],["Vencido",money(stats.late)]]}>
        <div className="musi-financial-composition"><EvidenceBreakdown title="Composição por vencimento" description="Liquidado, em aberto a vencer e vencido; categorias exclusivas do recorte selecionado." source="Financeiro · lançamentos por vencimento (não é conciliação Asaas)" values={[["Liquidado",stats.paid],["Em aberto sem atraso",stats.open-stats.late],["Vencido",stats.late]]} confirmed={loadState==="ready"&&Boolean(period)} allowDonut initialView="donut" format={brlFull}/><section className="musi-panel musi-finance-summary" aria-label="Resumo financeiro"><header><div><h2>Resumo do período</h2><p>Valores por vencimento, não por extrato bancário.</p></div><button type="button" aria-haspopup="dialog" onClick={()=>setChartsOpen(true)}>Ver gráficos do período</button></header><div className="musi-summary-list">{[["Liquidado",stats.paid,"ok"],["Em aberto a vencer",stats.open-stats.late,"neutral"],["Vencido",stats.late,"late"],["Período anterior",comparison?.total,"neutral"]].map(([label,n,tone])=><div key={label} className="musi-summary-row"><span data-tone={tone} aria-hidden="true"><span/></span><div><b>{label}</b><small>{n==null?"Selecione um período comparável":"Lançamentos do recorte"}</small></div><strong data-tone={tone}>{n==null?"—":money(n)??"—"}</strong></div>)}</div></section></div>

      </ModuleOverview>
      {chartsOpen&&<ActionDialog wide title="Gráficos do período" description="Valores agrupados por vencimento." onDismiss={()=>setChartsOpen(false)}>
        <div className="atr-finance-charts">
          <MoneyBars title="Composição do período" subtitle="Liquidado, em aberto a vencer e vencido." values={[[ "Liquidado",stats.paid],["Em aberto sem atraso",stats.open-stats.late],["Vencido",stats.late]]} loading={loadState==="loading"} error={loadState==="error"||!period}/>
          <MoneyBars title="Comparação por vencimento" subtitle={comparison?"Em relação ao período anterior equivalente.":"Escolha um período para comparar."} values={comparison?[["Período atual",stats.total],["Período anterior",comparison.total]]:[]} loading={loadState==="loading"} error={loadState==="error"||!period} comparison={comparison&&loadState==="ready"?{delta,label:delta===0?"Sem variação":`${delta>0?"Aumento":"Redução"} de ${brlFull(Math.abs(delta))}`}:null}/>
        </div>
      </ActionDialog>}

      <section id="finance-ledger" tabIndex={-1} aria-labelledby="finance-ledger-title" className="atr-module-details-anchor rounded-xl border border-border bg-card">
        <header className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
          <div><h2 id="finance-ledger-title" className="font-display text-base font-semibold">{tab==="receber"?"Lançamentos a receber":"Lançamentos a pagar"}</h2>
            <p className="text-xs text-muted-foreground">Resultado dos filtros acima, por vencimento.</p></div>
          {loadState==="ready"&&period&&<span role="status" className="rounded-lg border border-border px-2.5 py-1 text-xs text-muted-foreground">{filtered.length} {filtered.length===1?"lançamento":"lançamentos"}</span>}
        </header>
        <div className="finance-ledger-scroll">
        <table role="table" aria-labelledby="finance-ledger-title" className="finance-ledger-table w-full text-sm" data-testid="finance-table">
          <thead role="rowgroup">
            <tr role="row" className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
              <th scope="col" role="columnheader" className="px-5 py-3 font-semibold">Descrição</th>
              <th scope="col" role="columnheader" className="px-5 py-3 font-semibold">Projeto</th>
              <th scope="col" role="columnheader" className="px-5 py-3 font-semibold">Categoria</th>
              <th scope="col" role="columnheader" className="px-5 py-3 font-semibold">Vencimento</th>
              <th scope="col" role="columnheader" className="px-5 py-3 text-right font-semibold">Valor</th>
              <th scope="col" role="columnheader" className="px-5 py-3 font-semibold">Status</th>
              <th scope="col" role="columnheader" className="px-5 py-3"><span className="sr-only">Ações</span></th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {filtered.map((i) => {
              const late = i.status !== "pago" && i.due_date && i.due_date < today;
              const displayStatus = late && i.status !== "pago" ? "atrasado" : i.status;
              return (
                <tr role="row" key={i.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30">
                  <td role="cell" className="finance-entry-name px-5 py-3.5">
                    <p className="font-medium">{i.description}</p>
                    {i.client && <p className="mt-0.5 text-xs text-muted-foreground">{i.client}</p>}
                    {duplicates.ids.has(i.id)&&<span className="text-xs text-amber-500">Possível repetição · confira antes de alterar</span>}
                  </td>
                  <td role="cell" data-label="Projeto" className="px-5 py-3.5 text-muted-foreground">{i.project_id ? projectName(i.project_id) : "—"}</td>
                  <td role="cell" data-label="Categoria" className="px-5 py-3.5 text-muted-foreground">{i.category || "Geral"}</td>
                  <td role="cell" data-label="Vencimento" className={`px-5 py-3.5 font-mono text-xs ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{i.due_date ? new Date(`${i.due_date}T12:00:00`).toLocaleDateString("pt-BR") : "—"}</td>
                  <td role="cell" data-label="Valor" className="finance-entry-value px-5 py-3.5 text-right font-mono text-xs font-semibold">{brlFull(i.amount)}</td>
                  <td role="cell" data-label="Status" className="px-5 py-3.5">
                    <select aria-label={`Status: ${i.description}`} value={i.status} onChange={(e) => update(i.id, { status: e.target.value })} data-testid={`finance-status-${i.id}`}
                      className={`h-8 rounded-md border px-2 text-xs outline-none ${displayStatus === "pago" ? "border-emerald-500/30 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400" : displayStatus === "atrasado" ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-input bg-background"}`}>
                      {STATUS.map((s) => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
                    </select>
                  </td>
                  <td role="cell" className="finance-entry-actions px-5 py-3.5 text-right">
                    <RecordActions testIdPrefix={`finance-${i.id}`} title={i.description} text={`${i.kind==="receber"?"A receber":"A pagar"} · ${brlFull(i.amount)} · venc. ${i.due_date||"sem data"}`} onEdit={()=>openEdit(i)} onDelete={()=>remove(i.id)} document={{type:i.kind==="receber"?"CONTA A RECEBER":"CONTA A PAGAR",number:String(i.id).slice(0,8).toUpperCase(),title:i.description,subtitle:i.category||"Financeiro",company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Cliente",value:i.client||"Não informado"},{label:"Projeto",value:i.project_id?projectName(i.project_id):"Sem projeto"},{label:"Vencimento",value:i.due_date?new Date(`${i.due_date}T12:00:00`).toLocaleDateString("pt-BR"):"—"},{label:"Status",value:STATUS_LABEL[i.status]||i.status}],rows:[{description:i.description,quantity:1,unit:Number(i.amount||0),total:Number(i.amount||0)}],total:Number(i.amount||0),notes:`Categoria: ${i.category||"Geral"}`,responsible:user?.name||"Responsável"}}/>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr role="row" className="finance-ledger-empty"><td role="cell" colSpan={7} className="px-5 py-12 text-center text-sm text-muted-foreground">{loadState==="loading"?"Carregando lançamentos…":loadState==="error"?"Não foi possível carregar os lançamentos.":!period?"Selecione datas válidas.":"Nenhum lançamento neste filtro."}</td></tr>
            )}
          </tbody>
        </table>
        </div>
      </section>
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
