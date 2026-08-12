import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Zap, ArrowDown, Power } from "lucide-react";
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

export default function Automacao() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const f = useForm({ name: "", trigger: "proposta_aprovada", condition: "", actions: ["criar_projeto", "criar_checklist", "criar_tarefas", "gerar_cobranca"] });

  const load = () => {
    http.get("/automations").then(({ data }) => setItems(data));
  };
  useEffect(load, []);

  const toggleAction = (id) =>
    f.setForm((s) => ({
      ...s,
      actions: s.actions.includes(id) ? s.actions.filter((a) => a !== id) : [...s.actions, id],
    }));

  const create = async (e) => {
    e.preventDefault();
    if (f.form.actions.length === 0) return toast.error("Escolha pelo menos uma ação");
    try {
      await http.post("/automations", { ...f.form, enabled: true });
      setOpen(false);
      f.reset();
      load();
      toast.success("Automação criada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const toggle = async (a) => {
    await http.put(`/automations/${a.id}`, { enabled: !a.enabled });
    load();
  };

  const remove = async (id) => {
    await http.delete(`/automations/${id}`);
    load();
    toast.success("Automação removida");
  };

  return (
    <div data-testid="automacao-page" className="rise space-y-7">
      <PageHeader
        title="Automação"
        subtitle="Monte visualmente: QUANDO isso acontecer, FAÇA aquilo — sem programar."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-automation-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            <Plus size={15} /> Nova automação
          </button>
        }
      />

      {items.length === 0 && (
        <div className="rounded-lg border border-dashed border-border p-10 text-center" data-testid="automations-empty">
          <Zap size={20} className="mx-auto text-primary" />
          <p className="mt-3 font-display text-base font-semibold tracking-tight">Nenhuma automação ainda</p>
          <p className="mx-auto mt-1.5 max-w-md text-sm text-muted-foreground">
            Sem regras próprias, propostas aprovadas seguem o fluxo padrão: criar projeto, checklist, tarefas e cobrança.
          </p>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-2">
        {items.map((a) => (
          <div key={a.id} data-testid={`automation-card-${a.id}`}
            className={`rounded-lg border bg-card p-5 transition-transform hover:-translate-y-0.5 ${a.enabled ? "border-border" : "border-border/50 opacity-60"}`}>
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-display text-base font-semibold tracking-tight">{a.name}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {a.enabled ? "Ativa" : "Pausada"} · {a.actions.length} ações
                </p>
              </div>
              <div className="flex gap-2">
                <button onClick={() => toggle(a)} data-testid={`automation-toggle-${a.id}`} title="Ativar/pausar"
                  className={`rounded border p-1.5 transition-colors ${a.enabled ? "border-primary/40 text-primary" : "border-border text-muted-foreground"}`}>
                  <Power size={14} />
                </button>
                <button onClick={() => remove(a.id)} data-testid={`automation-delete-${a.id}`}
                  className="rounded border border-border p-1.5 text-muted-foreground transition-colors hover:text-destructive">
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className="mt-5 space-y-1">
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Quando</p>
              <div className="rounded-md border border-primary/30 bg-accent px-3 py-2 text-sm font-medium text-accent-foreground">
                {labelOf(TRIGGERS, a.trigger)}
              </div>
              {a.condition && (
                <>
                  <ArrowDown size={14} className="mx-auto text-muted-foreground" />
                  <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Condição</p>
                  <div className="rounded-md border border-border bg-secondary px-3 py-2 text-sm">{a.condition}</div>
                </>
              )}
              <ArrowDown size={14} className="mx-auto text-muted-foreground" />
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground">Faça</p>
              {a.actions.map((act, i) => (
                <div key={act}>
                  {i > 0 && <p className="py-0.5 text-center text-[10px] text-muted-foreground">E</p>}
                  <div className="rounded-md border border-border bg-background px-3 py-2 text-sm">
                    {labelOf(ACTIONS, act)}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Nova automação" onSubmit={create} testId="automation-modal">
        <Field label="Nome da automação" span>
          <input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="automation-name-input" />
        </Field>
        <Field label="QUANDO (gatilho)" span>
          <select value={f.form.trigger} onChange={f.set("trigger")} className={inputCls} data-testid="automation-trigger-select">
            {TRIGGERS.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </Field>
        <Field label="Condição (opcional)" span>
          <input value={f.form.condition} onChange={f.set("condition")} placeholder="Ex.: valor acima de R$ 10.000"
            className={inputCls} data-testid="automation-condition-input" />
        </Field>
        <div className="sm:col-span-2">
          <p className="text-xs font-medium text-muted-foreground">FAÇA (ações)</p>
          <div className="mt-2 space-y-1.5">
            {ACTIONS.map((a) => (
              <button key={a.id} type="button" onClick={() => toggleAction(a.id)} data-testid={`automation-action-${a.id}`}
                className={`flex w-full items-center gap-2 rounded-md border px-3 py-2 text-left text-sm transition-colors ${
                  f.form.actions.includes(a.id) ? "border-primary bg-accent text-accent-foreground" : "border-border hover:bg-secondary"
                }`}>
                <span className={`h-3.5 w-3.5 rounded-sm border ${f.form.actions.includes(a.id) ? "border-primary bg-primary" : "border-input"}`} />
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </Modal>
    </div>
  );
}
