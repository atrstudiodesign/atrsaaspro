import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Zap, ArrowDown, Power, Activity, PauseCircle, Workflow, PlayCircle } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const TRIGGERS = [
  { id: "proposta_aprovada", label: "Proposta for aprovada" },
  { id: "tarefa_concluida", label: "Tarefa for concluída" },
  { id: "fatura_vencida", label: "Fatura vencer sem pagamento" },
];

const ACTIONS = [
  { id: "criar_projeto", label: "Criar projeto" },
  { id: "criar_checklist", label: "Criar checklist" },
  { id: "criar_tarefas", label: "Criar tarefas" },
  { id: "notificar_responsavel", label: "Notificar responsável" },
  { id: "gerar_cobranca", label: "Gerar cobrança" },
];

const labelOf = (list, id) => list.find((x) => x.id === id)?.label || id;

function Kpi({ icon: Icon, label, value, detail, tone = "" }) {
  return <div className="rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted-foreground">{label}</p><p className={`mt-2 font-display text-xl font-bold tracking-tight ${tone}`}>{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{detail}</p></div><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/15 bg-primary/5 text-primary"><Icon size={16} /></div></div></div>;
}

export default function Automacao() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const f = useForm({ name: "", trigger: "proposta_aprovada", condition: "", actions: ["criar_projeto", "criar_checklist", "criar_tarefas", "gerar_cobranca"] });

  const load = async () => {
    try { const { data } = await http.get("/automations"); setItems(Array.isArray(data) ? data : []); }
    catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar as automações.")); }
  };
  useEffect(() => { load(); }, []);

  const enabled = items.filter((x) => x.enabled).length;
  const paused = items.length - enabled;
  const actionCount = items.reduce((sum, x) => sum + (Array.isArray(x.actions) ? x.actions.length : 0), 0);
  const proposalFlows = items.filter((x) => x.trigger === "proposta_aprovada").length;

  const toggleAction = (id) => f.setForm((state) => ({ ...state, actions: state.actions.includes(id) ? state.actions.filter((a) => a !== id) : [...state.actions, id] }));
  const create = async (ev) => { ev.preventDefault(); if (f.form.actions.length === 0) return toast.error("Escolha pelo menos uma ação"); try { await http.post("/automations", { ...f.form, enabled: true }); setOpen(false); f.reset(); await load(); toast.success("Automação criada"); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível criar a automação.")); } };
  const toggle = async (automation) => { try { await http.put(`/automations/${automation.id}`, { enabled: !automation.enabled }); setItems((current) => current.map((x) => x.id === automation.id ? { ...x, enabled: !automation.enabled } : x)); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível alterar a automação.")); } };
  const remove = async (id) => { try { await http.delete(`/automations/${id}`); setItems((current) => current.filter((x) => x.id !== id)); toast.success("Automação removida"); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover a automação.")); } };

  return <div data-testid="automacao-page" className="rise space-y-6">
    <PageHeader title="Automação" subtitle="Regras simples que conectam comercial, projetos, tarefas e financeiro sem programação." action={<button onClick={() => setOpen(true)} data-testid="new-automation-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={15} /> Nova automação</button>} />

    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Kpi icon={PlayCircle} label="Ativas" value={enabled} detail="Regras em execução" tone="text-emerald-600 dark:text-emerald-400" /><Kpi icon={PauseCircle} label="Pausadas" value={paused} detail="Regras temporariamente desligadas" /><Kpi icon={Activity} label="Ações configuradas" value={actionCount} detail="Passos automatizados" /><Kpi icon={Workflow} label="Fluxos de venda" value={proposalFlows} detail="Disparados por proposta aprovada" /></div>

    {items.length === 0 && <div className="rounded-xl border border-dashed border-border p-10 text-center" data-testid="automations-empty"><Zap size={20} className="mx-auto text-primary" /><p className="mt-3 font-display text-base font-semibold tracking-tight">Nenhuma automação personalizada</p><p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">Crie regras para transformar eventos do dia a dia em ações automáticas entre os módulos.</p><button onClick={() => setOpen(true)} className="mt-5 rounded-md border border-border px-4 py-2 text-sm font-semibold hover:bg-secondary" data-testid="automations-empty-create">Criar primeira automação</button></div>}

    <div className="grid gap-4 lg:grid-cols-2">{items.map((automation) => <article key={automation.id} data-testid={`automation-card-${automation.id}`} className={`rounded-xl border bg-card p-5 ${automation.enabled ? "border-border" : "border-border/60 opacity-70"}`}><div className="flex items-start justify-between gap-3"><div className="min-w-0"><div className="flex items-center gap-2"><span className={`h-2 w-2 rounded-full ${automation.enabled ? "bg-emerald-500" : "bg-muted-foreground"}`} /><p className="truncate font-display text-base font-semibold tracking-tight">{automation.name}</p></div><p className="mt-1 text-xs text-muted-foreground">{automation.enabled ? "Ativa" : "Pausada"} · {automation.actions.length} ações</p></div><div className="flex gap-2"><button onClick={() => toggle(automation)} data-testid={`automation-toggle-${automation.id}`} title="Ativar/pausar" className={`flex h-8 w-8 items-center justify-center rounded-md border ${automation.enabled ? "border-primary/30 text-primary" : "border-border text-muted-foreground"}`}><Power size={14} /></button><button onClick={() => remove(automation.id)} data-testid={`automation-delete-${automation.id}`} className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:text-destructive"><Trash2 size={14} /></button></div></div><div className="mt-5 space-y-2"><div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Quando</p><div className="mt-1 rounded-md border border-primary/20 bg-primary/5 px-3 py-2 text-sm font-medium text-primary">{labelOf(TRIGGERS, automation.trigger)}</div></div>{automation.condition && <><ArrowDown size={14} className="mx-auto text-muted-foreground" /><div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Se</p><div className="mt-1 rounded-md border border-border bg-secondary/40 px-3 py-2 text-sm">{automation.condition}</div></div></>}<ArrowDown size={14} className="mx-auto text-muted-foreground" /><div><p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">Então</p><div className="mt-1 space-y-1.5">{automation.actions.map((act, index) => <div key={`${act}-${index}`} className="rounded-md border border-border bg-background px-3 py-2 text-sm">{index + 1}. {labelOf(ACTIONS, act)}</div>)}</div></div></div></article>)}</div>

    <Modal open={open} onClose={() => setOpen(false)} title="Nova automação" onSubmit={create} testId="automation-modal"><Field label="Nome da automação" span><input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="automation-name-input" /></Field><Field label="QUANDO" span><select value={f.form.trigger} onChange={f.set("trigger")} className={inputCls} data-testid="automation-trigger-select">{TRIGGERS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}</select></Field><Field label="Condição (opcional)" span><input value={f.form.condition} onChange={f.set("condition")} placeholder="Ex.: valor acima de R$ 10.000" className={inputCls} data-testid="automation-condition-input" /></Field><div className="sm:col-span-2"><p className="text-xs font-medium text-muted-foreground">FAÇA</p><div className="mt-2 space-y-1.5">{ACTIONS.map((action) => <button key={action.id} type="button" onClick={() => toggleAction(action.id)} data-testid={`automation-action-${action.id}`} className={`flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm ${f.form.actions.includes(action.id) ? "border-primary bg-primary/5 text-primary" : "border-border hover:bg-secondary"}`}><span className={`h-3.5 w-3.5 rounded-sm border ${f.form.actions.includes(action.id) ? "border-primary bg-primary" : "border-input"}`} />{action.label}</button>)}</div></div></Modal>
  </div>;
}
