import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Clock } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const COLS = [
  { id: "aberto", label: "Aberto" },
  { id: "andamento", label: "Em atendimento" },
  { id: "aguardando", label: "Aguardando cliente" },
  { id: "resolvido", label: "Resolvido" },
];

const PRIOS = {
  baixa: "border-border text-muted-foreground",
  media: "border-primary/40 text-primary",
  alta: "border-amber-500/40 text-amber-600 dark:text-amber-400",
  critica: "border-destructive/40 text-destructive",
};

export default function Atendimento() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const f = useForm({ subject: "", client: "", description: "", priority: "media", sla_hours: "24", technician: "", status: "aberto" });

  const load = () => {
    http.get("/tickets").then(({ data }) => setItems(data));
  };
  useEffect(load, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await http.post("/tickets", { ...f.form, sla_hours: Number(f.form.sla_hours) || 24 });
      setOpen(false);
      f.reset();
      load();
      toast.success("Ticket aberto");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const move = async (t, status) => {
    await http.put(`/tickets/${t.id}`, { status });
    load();
  };

  const remove = async (id) => {
    await http.delete(`/tickets/${id}`);
    load();
    toast.success("Ticket removido");
  };

  const slaLeft = (t) => {
    const deadline = new Date(t.created_at).getTime() + (t.sla_hours || 24) * 3600000;
    const hours = Math.round((deadline - Date.now()) / 3600000);
    return hours;
  };

  return (
    <div data-testid="atendimento-page" className="rise space-y-7">
      <PageHeader
        title="Atendimento"
        subtitle="Cliente → ticket → técnico → solução → encerramento, com SLA."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-ticket-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            <Plus size={15} /> Novo ticket
          </button>
        }
      />

      <div className="flex gap-4 overflow-x-auto pb-4" data-testid="tickets-kanban">
        {COLS.map((c) => {
          const list = items.filter((t) => t.status === c.id);
          return (
            <div key={c.id} className="min-w-[270px] flex-1 rounded-lg border border-border bg-card/60">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-wide">{c.label}</p>
                <span className="font-mono text-[11px] text-muted-foreground">{list.length}</span>
              </div>
              <div className="space-y-2 p-3">
                {list.map((t) => {
                  const left = slaLeft(t);
                  const breached = left < 0 && t.status !== "resolvido";
                  return (
                    <div key={t.id} data-testid={`ticket-card-${t.id}`}
                      className="rounded-md border border-border bg-card p-3 transition-transform hover:-translate-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-snug">{t.subject}</p>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${PRIOS[t.priority]}`}>
                          {t.priority}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground">{t.client}</p>
                      <div className="mt-2 flex items-center gap-1.5 text-[11px]">
                        <Clock size={11} className={breached ? "text-destructive" : "text-muted-foreground"} />
                        <span className={breached ? "font-semibold text-destructive" : "text-muted-foreground"}>
                          {t.status === "resolvido" ? "SLA encerrado" : breached ? `SLA estourado (${Math.abs(left)}h)` : `${left}h de SLA`}
                        </span>
                        {t.technician && <span className="ml-auto text-muted-foreground">{t.technician}</span>}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <select value={t.status} onChange={(e) => move(t, e.target.value)} data-testid={`ticket-status-${t.id}`}
                          className="flex-1 rounded border border-input bg-background px-2 py-1 text-[11px]">
                          {COLS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </select>
                        <button onClick={() => remove(t.id)} data-testid={`ticket-delete-${t.id}`}
                          className="rounded border border-border p-1.5 text-muted-foreground transition-colors hover:text-destructive">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  );
                })}
                {list.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Vazio</p>}
              </div>
            </div>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Novo ticket" onSubmit={create} testId="ticket-modal">
        <Field label="Assunto" span><input required value={f.form.subject} onChange={f.set("subject")} className={inputCls} data-testid="ticket-subject-input" /></Field>
        <Field label="Cliente"><input required value={f.form.client} onChange={f.set("client")} className={inputCls} data-testid="ticket-client-input" /></Field>
        <Field label="Técnico"><input value={f.form.technician} onChange={f.set("technician")} className={inputCls} data-testid="ticket-technician-input" /></Field>
        <Field label="Prioridade">
          <select value={f.form.priority} onChange={f.set("priority")} className={inputCls} data-testid="ticket-priority-select">
            {Object.keys(PRIOS).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
        <Field label="SLA (horas)"><input type="number" value={f.form.sla_hours} onChange={f.set("sla_hours")} className={inputCls} data-testid="ticket-sla-input" /></Field>
        <Field label="Descrição" span><input value={f.form.description} onChange={f.set("description")} className={inputCls} data-testid="ticket-description-input" /></Field>
      </Modal>
    </div>
  );
}
