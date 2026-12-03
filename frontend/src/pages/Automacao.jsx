import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Activity, AlertTriangle, ArrowRight, CheckCircle2, Clock3, Play, Plus, Trash2, Workflow, Zap } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const TRIGGERS = [
  ["lead.created", "CRM", "Lead criado"], ["lead.updated", "CRM", "Lead atualizado"],
  ["opportunity.created", "CRM", "Oportunidade criada"], ["opportunity.stage_changed", "CRM", "Etapa da oportunidade alterada"], ["opportunity.converted", "CRM", "Oportunidade convertida em venda"],
  ["project.created", "Projetos", "Projeto criado"], ["project.status_changed", "Projetos", "Status do projeto alterado"], ["project.updated", "Projetos", "Projeto atualizado"],
  ["task.created", "Tarefas", "Tarefa criada"], ["task.status_changed", "Tarefas", "Status da tarefa alterado"], ["task.updated", "Tarefas", "Tarefa atualizada"],
  ["finance.created", "Financeiro", "Lançamento financeiro criado"], ["finance.status_changed", "Financeiro", "Status financeiro alterado"],
  ["product.created", "Estoque", "Produto criado"], ["stock.move_created", "Estoque", "Movimento de estoque registrado"], ["stock.applied", "Estoque", "Material aplicado em projeto"],
  ["purchase.created", "Compras", "Compra criada"], ["purchase.status_changed", "Compras", "Status da compra alterado"], ["purchase.received", "Compras", "Compra recebida"],
  ["rental.created", "Locação", "Locação criada"], ["rental.status_changed", "Locação", "Status da locação alterado"], ["rental.returned", "Locação", "Equipamento devolvido"],
  ["ticket.created", "Help Desk", "Chamado criado"], ["ticket.status_changed", "Help Desk", "Status do chamado alterado"], ["ticket.updated", "Help Desk", "Chamado atualizado"],
  ["whatsapp.conversation_started", "WhatsApp", "Nova conversa recebida"], ["whatsapp.message_received", "WhatsApp", "Mensagem recebida"], ["whatsapp.message_sent", "WhatsApp", "Mensagem enviada"],
];

const ACTIONS = [
  ["notify", "Notificar", "Cria uma notificação interna"],
  ["create_task", "Criar tarefa", "Abre uma tarefa no fluxo operacional"],
  ["create_project", "Criar projeto", "Cria um projeto automaticamente"],
  ["create_finance", "Criar financeiro", "Gera conta a receber ou pagar"],
  ["create_service_order", "Criar OS", "Gera uma ordem de serviço"],
  ["send_whatsapp", "Enviar WhatsApp", "Envia mensagem pelo número conectado do tenant"],
];
const OPERATORS = [["eq", "igual a"], ["neq", "diferente de"], ["contains", "contém"], ["gt", "maior que"], ["gte", "maior ou igual"], ["lt", "menor que"], ["lte", "menor ou igual"], ["exists", "está preenchido"]];
const MODES = [["automatic", "Automático"], ["manual", "Manual"], ["both", "Automático + manual"]];
const blankCondition = () => ({ field: "", operator: "eq", value: "" });
const blankAction = () => ({ type: "notify", params: { title: "Automação executada", body: "" } });
const blankForm = () => ({ name: "", module: "CRM", trigger_event: "lead.created", mode: "automatic", enabled: true, condition_mode: "all", conditions: [blankCondition()], actions: [blankAction()] });
const triggerInfo = (id) => TRIGGERS.find(([key]) => key === id) || [id, "Outro", id];
const actionInfo = (id) => ACTIONS.find(([key]) => key === id) || [id, id, ""];
const fmtDate = (value) => value ? new Date(value).toLocaleString("pt-BR") : "—";

function Kpi({ icon: Icon, label, value, detail, tone = "" }) {
  return <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs text-muted-foreground">{label}</p><p className={`mt-2 font-display text-xl font-bold ${tone}`}>{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{detail}</p></div><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/20 bg-primary/5 text-primary"><Icon size={16} /></div></div></div>;
}

function ActionParams({ action, onChange }) {
  const p = action.params || {};
  const set = (key) => (event) => onChange({ ...action, params: { ...p, [key]: event.target.value } });
  if (action.type === "notify") return <><Field label="Título"><input value={p.title || ""} onChange={set("title")} className={inputCls} /></Field><Field label="Mensagem"><input value={p.body || ""} onChange={set("body")} placeholder="Use {{campo}} para dados do evento" className={inputCls} /></Field></>;
  if (action.type === "create_task") return <><Field label="Título"><input value={p.title || ""} onChange={set("title")} placeholder="Ex.: Retornar {{client_name}}" className={inputCls} /></Field><Field label="Responsável"><input value={p.assignee || ""} onChange={set("assignee")} className={inputCls} /></Field><Field label="Prioridade"><select value={p.priority || "media"} onChange={set("priority")} className={inputCls}><option value="baixa">Baixa</option><option value="media">Média</option><option value="alta">Alta</option><option value="urgente">Urgente</option></select></Field><Field label="Prazo em dias"><input type="number" min="0" value={p.due_days || ""} onChange={set("due_days")} className={inputCls} /></Field><Field label="Descrição" span><textarea rows="2" value={p.description || ""} onChange={set("description")} className={inputCls} /></Field></>;
  if (action.type === "create_project") return <><Field label="Nome do projeto"><input value={p.name || ""} onChange={set("name")} placeholder="{{title}}" className={inputCls} /></Field><Field label="Etapa"><select value={p.status || "planejamento"} onChange={set("status")} className={inputCls}><option value="planejamento">Planejamento</option><option value="execucao">Execução</option><option value="vistoria">Vistoria</option><option value="concluido">Concluído</option></select></Field></>;
  if (action.type === "create_finance") return <><Field label="Descrição"><input value={p.description || ""} onChange={set("description")} placeholder="Cobrança {{client_name}}" className={inputCls} /></Field><Field label="Tipo"><select value={p.kind || "receber"} onChange={set("kind")} className={inputCls}><option value="receber">A receber</option><option value="pagar">A pagar</option></select></Field><Field label="Campo do valor"><input value={p.amount_field || ""} onChange={set("amount_field")} placeholder="amount ou total" className={inputCls} /></Field><Field label="Prazo em dias"><input type="number" min="0" value={p.due_days || "7"} onChange={set("due_days")} className={inputCls} /></Field><Field label="Categoria" span><input value={p.category || "Automação"} onChange={set("category")} className={inputCls} /></Field></>;
  if (action.type === "create_service_order") return <><Field label="Título"><input value={p.title || ""} onChange={set("title")} placeholder="OS - {{client_name}}" className={inputCls} /></Field><Field label="Técnico"><input value={p.technician || ""} onChange={set("technician")} className={inputCls} /></Field><Field label="Observações" span><textarea rows="2" value={p.notes || ""} onChange={set("notes")} className={inputCls} /></Field></>;
  if (action.type === "send_whatsapp") return <><Field label="Destinatário"><input value={p.to || "{{client_whatsapp}}"} onChange={set("to")} placeholder="{{client_whatsapp}}" className={inputCls} /></Field><Field label="Mensagem" span><textarea rows="3" value={p.body || ""} onChange={set("body")} placeholder="Olá {{client_name}}, sua solicitação foi recebida." className={inputCls} /></Field></>;
  return null;
}

export default function Automacao() {
  const { user } = useAuth();
  const [rules, setRules] = useState([]);
  const [runs, setRuns] = useState([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blankForm());
  const [saving, setSaving] = useState(false);
  const [running, setRunning] = useState("");
  const [editingId, setEditingId] = useState(null);

  const load = async () => {
    try {
      const [ruleRes, runRes] = await Promise.all([http.get("/workflow_rules"), http.get("/workflow_runs")]);
      setRules(Array.isArray(ruleRes.data) ? ruleRes.data : []);
      setRuns(Array.isArray(runRes.data) ? runRes.data : []);
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível carregar as automações.")); }
  };
  useEffect(() => { load(); }, []);

  const active = rules.filter((item) => item.enabled).length;
  const failed = runs.filter((item) => item.status === "failed").length;
  const success = runs.filter((item) => item.status === "success").length;
  const automatic = rules.filter((item) => ["automatic", "both"].includes(item.mode)).length;

  const setTrigger = (event) => {
    const value = event.target.value; const info = triggerInfo(value);
    setForm((state) => ({ ...state, trigger_event: value, module: info[1] }));
  };
  const patchCondition = (index, key, value) => setForm((state) => ({ ...state, conditions: state.conditions.map((item, i) => i === index ? { ...item, [key]: value } : item) }));
  const patchAction = (index, value) => setForm((state) => ({ ...state, actions: state.actions.map((item, i) => i === index ? value : item) }));
  const changeActionType = (index, type) => patchAction(index, { type, params: type === "send_whatsapp" ? { to: "{{client_whatsapp}}", body: "" } : type === "create_finance" ? { kind: "receber", due_days: "7", category: "Automação" } : {} });

  const openCreate = () => { setEditingId(null); setForm(blankForm()); setOpen(true); };
  const openEdit = (rule) => { const mode=Array.isArray(rule.conditions?.all)?"all":Array.isArray(rule.conditions?.any)?"any":"all"; const conditions=rule.conditions?.[mode]||[]; setEditingId(rule.id); setForm({name:rule.name||"",module:rule.module||triggerInfo(rule.trigger_event)[1],trigger_event:rule.trigger_event||"lead.created",mode:rule.mode||"automatic",enabled:rule.enabled!==false,condition_mode:mode,conditions:conditions.length?conditions.map(x=>({...blankCondition(),...x})):[blankCondition()],actions:Array.isArray(rule.actions)&&rule.actions.length?rule.actions.map(x=>({type:x.type,params:x.params||{}})):[blankAction()]}); setOpen(true); };

  const saveRule = async (event) => {
    event.preventDefault();
    if (!form.name.trim()) return toast.error("Informe o nome da automação.");
    if (!form.actions.length) return toast.error("Adicione pelo menos uma ação.");
    const usableConditions = form.conditions.filter((item) => item.field.trim()).map((item) => ({ field: item.field.trim(), operator: item.operator, ...(item.operator === "exists" ? {} : { value: item.value }) }));
    setSaving(true);
    try {
      const payload={name: form.name.trim(), module: form.module, trigger_event: form.trigger_event, mode: form.mode, enabled: form.enabled, conditions: usableConditions.length ? { [form.condition_mode]: usableConditions } : {}, actions: form.actions.map((item) => ({ type: item.type, params: item.params || {} }))};
      if(editingId) await http.put(`/workflow_rules/${editingId}`,payload); else await http.post("/workflow_rules",payload);
      setOpen(false); setEditingId(null); setForm(blankForm()); await load(); toast.success(editingId?"Automação atualizada":"Automação criada e conectada ao fluxo");
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível criar a automação.")); }
    finally { setSaving(false); }
  };

  const toggle = async (rule) => {
    try { await http.put(`/workflow_rules/${rule.id}`, { enabled: !rule.enabled }); setRules((list) => list.map((item) => item.id === rule.id ? { ...item, enabled: !item.enabled } : item)); }
    catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível alterar a regra.")); }
  };
  const remove = async (id) => {
    try { await http.delete(`/workflow_rules/${id}`); setRules((list) => list.filter((item) => item.id !== id)); toast.success("Automação removida"); }
    catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível remover a automação.")); }
  };
  const runManual = async (rule) => {
    setRunning(rule.id);
    try {
      const { data } = await http.post("/workflow/dispatch", { rule_id: rule.id, event: "manual", input: { source: "manual", requested_at: new Date().toISOString() } });
      const result = data?.results?.[0];
      if (result?.status === "failed") toast.error(result.error || "A automação foi executada com falha."); else toast.success("Automação executada");
      await load();
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível executar a automação.")); }
    finally { setRunning(""); }
  };

  return <div className="rise space-y-6" data-testid="automacao-page">
    <PageHeader title="Automação" subtitle="Eventos reais dos módulos acionam tarefas, projetos, financeiro, OS, notificações e WhatsApp." action={<button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="new-workflow-button"><Plus size={15} /> Nova automação</button>} />
  <ModuleOverview cards={[["Regras",countRows(rules)],["Regras ativas",rules.length?active:null],["Execuções com sucesso",runs.length?success:null],["Execuções com falha",runs.length?failed:null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>


    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Kpi icon={Zap} label="Regras ativas" value={active} detail={`${automatic} com disparo automático`} tone="text-primary" /><Kpi icon={CheckCircle2} label="Execuções OK" value={success} detail="Histórico concluído com sucesso" /><Kpi icon={AlertTriangle} label="Falhas" value={failed} detail="Execuções que precisam de revisão" tone={failed ? "text-destructive" : ""} /><Kpi icon={Activity} label="Execuções" value={runs.length} detail="Rastreamento total do workflow" /></div>

    <div className="grid gap-4 xl:grid-cols-[1.35fr_.65fr]">
      <section className="rounded-xl border border-border bg-card">
        <div className="border-b border-border p-4"><h2 className="font-display font-semibold">Regras</h2><p className="text-xs text-muted-foreground">Cada regra pertence somente à empresa ativa e respeita as permissões do tenant.</p></div>
        <div className="divide-y divide-border">
          {rules.map((rule) => { const [, module, label] = triggerInfo(rule.trigger_event); return <article key={rule.id} className="p-4" data-testid={`workflow-rule-${rule.id}`}><div className="flex flex-col gap-4 md:flex-row md:items-center"><div className="min-w-0 flex-1"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${rule.enabled ? "bg-primary" : "bg-muted-foreground"}`} /><p className="truncate font-semibold">{rule.name}</p><span className="rounded border border-border bg-secondary/40 px-2 py-0.5 text-[9px] uppercase tracking-wide text-muted-foreground">{rule.mode}</span></div><div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground"><span>{module}</span><ArrowRight size={12} /><span className="text-foreground">{label}</span><ArrowRight size={12} /><span>{Array.isArray(rule.actions) ? rule.actions.length : 0} ação(ões)</span></div></div><div className="flex gap-2">{["manual", "both"].includes(rule.mode) && <button type="button" onClick={() => runManual(rule)} disabled={running === rule.id} className="inline-flex h-9 items-center gap-1.5 rounded-md border border-primary/30 px-3 text-xs font-semibold text-primary hover:bg-primary/5 disabled:opacity-50" data-testid={`workflow-run-${rule.id}`}><Play size={13} />{running === rule.id ? "Executando" : "Executar"}</button>}<RecordActions testIdPrefix={`workflow-${rule.id}`} title={rule.name} text={`${module} · ${label} · ${rule.mode} · ${rule.enabled?"ativa":"suspensa"}`} onEdit={()=>openEdit(rule)} onSuspend={rule.enabled?()=>toggle(rule):null} onResume={!rule.enabled?()=>toggle(rule):null} suspended={!rule.enabled} onDelete={()=>remove(rule.id)} document={{type:"AUTOMAÇÃO",number:String(rule.id).slice(0,8).toUpperCase(),title:rule.name,subtitle:`${module} · ${label}`,company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Módulo",value:module},{label:"Disparo",value:label},{label:"Modo",value:rule.mode},{label:"Situação",value:rule.enabled?"Ativa":"Suspensa"}],sections:[{title:"Condições",content:JSON.stringify(rule.conditions||{},null,2)},{title:"Ações",content:JSON.stringify(rule.actions||[],null,2)}],responsible:user?.name||"Responsável"}}/></div></div></article>; })}
          {!rules.length && <div className="p-10 text-center"><Workflow size={22} className="mx-auto text-primary" /><p className="mt-3 font-semibold">Nenhuma regra configurada</p><p className="mt-1 text-sm text-muted-foreground">Crie uma automação para conectar os módulos sem intervenção manual.</p></div>}
        </div>
      </section>

      <section className="rounded-xl border border-border bg-card"><div className="border-b border-border p-4"><h2 className="font-display font-semibold">Últimas execuções</h2><p className="text-xs text-muted-foreground">Sucesso, falha e contexto ficam auditáveis.</p></div><div className="max-h-[650px] divide-y divide-border overflow-y-auto">{runs.slice(0, 20).map((run) => <div key={run.id} className="p-4" data-testid={`workflow-run-history-${run.id}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="truncate text-sm font-semibold">{rules.find((r) => r.id === run.rule_id)?.name || "Regra"}</p><p className="mt-1 text-[11px] text-muted-foreground">{run.entity_type || run.input?.event || "manual"} · {fmtDate(run.created_at)}</p></div><span className={`rounded-md border px-2 py-1 text-[9px] font-semibold uppercase ${run.status === "success" ? "border-primary/25 bg-primary/5 text-primary" : run.status === "failed" ? "border-destructive/30 bg-destructive/5 text-destructive" : "border-border text-muted-foreground"}`}>{run.status}</span></div>{run.error && <p className="mt-2 rounded-md bg-destructive/5 p-2 text-[11px] text-destructive">{run.error}</p>}</div>)}{!runs.length && <div className="p-8 text-center text-sm text-muted-foreground"><Clock3 size={18} className="mx-auto mb-2" />As execuções aparecerão aqui.</div>}</div></section>
    </div>

    <Modal open={open} onClose={() => {setOpen(false);setEditingId(null)}} title={editingId?"Alterar automação":"Nova automação"} onSubmit={saveRule} testId="workflow-modal">
      <Field label="Nome" span><input required value={form.name} onChange={(e) => setForm((s) => ({ ...s, name: e.target.value }))} className={inputCls} data-testid="workflow-name" /></Field>
      <Field label="Modo"><select value={form.mode} onChange={(e) => setForm((s) => ({ ...s, mode: e.target.value }))} className={inputCls} data-testid="workflow-mode">{MODES.map(([id, label]) => <option key={id} value={id}>{label}</option>)}</select></Field>
      <Field label="Quando"><select value={form.trigger_event} onChange={setTrigger} className={inputCls} data-testid="workflow-trigger">{TRIGGERS.map(([id, module, label]) => <option key={id} value={id}>{module} · {label}</option>)}</select></Field>

      <div className="sm:col-span-2 mt-2 border-t border-border pt-4"><div className="flex items-center justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Condições</p><p className="mt-0.5 text-[11px] text-muted-foreground">Campos usam o payload do evento, por exemplo: status, amount, client_name, body.</p></div><select value={form.condition_mode} onChange={(e) => setForm((s) => ({ ...s, condition_mode: e.target.value }))} className="h-8 rounded-md border border-input bg-background px-2 text-xs"><option value="all">Todas</option><option value="any">Qualquer uma</option></select></div>
        <div className="mt-3 space-y-2">{form.conditions.map((condition, index) => <div key={index} className="grid gap-2 rounded-lg border border-border bg-background p-3 md:grid-cols-[1fr_150px_1fr_34px]"><input value={condition.field} onChange={(e) => patchCondition(index, "field", e.target.value)} placeholder="Campo: status" className={inputCls} data-testid={`workflow-condition-field-${index}`} /><select value={condition.operator} onChange={(e) => patchCondition(index, "operator", e.target.value)} className={inputCls}>{OPERATORS.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select><input disabled={condition.operator === "exists"} value={condition.value} onChange={(e) => patchCondition(index, "value", e.target.value)} placeholder="Valor" className={inputCls} /><button type="button" onClick={() => setForm((s) => ({ ...s, conditions: s.conditions.filter((_, i) => i !== index) }))} className="flex h-10 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button></div>)}</div><button type="button" onClick={() => setForm((s) => ({ ...s, conditions: [...s.conditions, blankCondition()] }))} className="mt-2 text-xs font-semibold text-primary">+ condição</button>
      </div>

      <div className="sm:col-span-2 mt-2 border-t border-border pt-4"><p className="text-xs font-semibold uppercase tracking-[.08em] text-muted-foreground">Ações</p><div className="mt-3 space-y-3">{form.actions.map((action, index) => <div key={index} className="rounded-lg border border-border bg-background p-3"><div className="flex items-center gap-2"><select value={action.type} onChange={(e) => changeActionType(index, e.target.value)} className={`${inputCls} flex-1`} data-testid={`workflow-action-type-${index}`}>{ACTIONS.map(([id,label]) => <option key={id} value={id}>{label}</option>)}</select><button type="button" onClick={() => setForm((s) => ({ ...s, actions: s.actions.filter((_, i) => i !== index) }))} className="flex h-10 w-10 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button></div><p className="mt-1 text-[10px] text-muted-foreground">{actionInfo(action.type)[2]}</p><div className="mt-3 grid gap-3 sm:grid-cols-2"><ActionParams action={action} onChange={(value) => patchAction(index, value)} /></div></div>)}</div><button type="button" onClick={() => setForm((s) => ({ ...s, actions: [...s.actions, blankAction()] }))} className="mt-2 text-xs font-semibold text-primary">+ ação</button></div>
      <div className="sm:col-span-2 rounded-lg border border-primary/20 bg-primary/5 p-3 text-[11px] text-muted-foreground"><strong className="text-foreground">Templates:</strong> use valores do evento como <code>{"{{client_name}}"}</code>, <code>{"{{amount}}"}</code>, <code>{"{{project_id}}"}</code> e <code>{"{{body}}"}</code>.</div>
      <button type="submit" disabled={saving} className="sm:col-span-2 inline-flex h-10 items-center justify-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground disabled:opacity-50" data-testid="workflow-save"><Zap size={14} />{saving ? "Salvando..." : "Salvar automação"}</button>
    </Modal>
  </div>;
}
