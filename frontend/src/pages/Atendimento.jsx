import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Clock, Search, Headphones, AlertTriangle, CheckCircle2, UserRound } from "lucide-react";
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
  media: "border-primary/30 bg-primary/5 text-primary",
  alta: "border-amber-500/30 bg-amber-500/5 text-amber-600 dark:text-amber-400",
  critica: "border-destructive/30 bg-destructive/5 text-destructive",
};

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

export default function Atendimento() {
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const f = useForm({ subject: "", client: "", description: "", priority: "media", sla_hours: "24", technician: "", status: "aberto" });

  const load = async () => {
    try {
      const { data } = await http.get("/tickets");
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar o atendimento."));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const slaLeft = (ticket) => {
    const deadline = new Date(ticket.created_at).getTime() + Number(ticket.sla_hours || 24) * 3600000;
    return Math.round((deadline - Date.now()) / 3600000);
  };

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((ticket) => `${ticket.subject} ${ticket.client} ${ticket.technician || ""} ${ticket.description || ""}`.toLowerCase().includes(term));
  }, [items, query]);

  const openCount = items.filter((ticket) => ticket.status !== "resolvido").length;
  const breached = items.filter((ticket) => ticket.status !== "resolvido" && slaLeft(ticket) < 0).length;
  const critical = items.filter((ticket) => ticket.status !== "resolvido" && ticket.priority === "critica").length;
  const resolved = items.filter((ticket) => ticket.status === "resolvido").length;
  const technicians = new Set(items.map((ticket) => ticket.technician).filter(Boolean)).size;

  const create = async (e) => {
    e.preventDefault();
    try {
      await http.post("/tickets", { ...f.form, sla_hours: Number(f.form.sla_hours) || 24 });
      setOpen(false);
      f.reset();
      await load();
      toast.success("Ticket aberto");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível abrir o ticket."));
    }
  };

  const move = async (ticket, status) => {
    try {
      await http.put(`/tickets/${ticket.id}`, { status });
      setItems((current) => current.map((item) => item.id === ticket.id ? { ...item, status } : item));
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível atualizar o ticket."));
    }
  };

  const remove = async (id) => {
    try {
      await http.delete(`/tickets/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      toast.success("Ticket removido");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover o ticket."));
    }
  };

  return (
    <div data-testid="atendimento-page" className="rise space-y-6">
      <PageHeader
        title="Atendimento"
        subtitle="Fila de chamados, técnicos e SLA preparados para virar OS e histórico de serviço."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-ticket-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
            <Plus size={15} /> Novo ticket
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Headphones} label="Em aberto" value={openCount} detail={`${technicians} técnicos envolvidos`} />
        <Kpi icon={AlertTriangle} label="SLA estourado" value={breached} detail="Chamados exigindo atenção" tone={breached ? "text-destructive" : ""} />
        <Kpi icon={AlertTriangle} label="Críticos" value={critical} detail="Prioridade máxima em aberto" tone={critical ? "text-destructive" : ""} />
        <Kpi icon={CheckCircle2} label="Resolvidos" value={resolved} detail={`${items.length ? Math.round((resolved / items.length) * 100) : 0}% do histórico`} />
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <div className="relative max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar cliente, chamado ou técnico..."
            data-testid="tickets-search" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10" />
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-3" data-testid="tickets-kanban">
        {COLS.map((column) => {
          const list = filtered.filter((ticket) => ticket.status === column.id);
          return (
            <section key={column.id} className="min-w-[292px] flex-1 rounded-xl border border-border bg-secondary/25" data-testid={`ticket-stage-${column.id}`}>
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.08em]">{column.label}</p>
                <span className="rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{list.length}</span>
              </div>
              <div className="space-y-2.5 p-3">
                {list.map((ticket) => {
                  const left = slaLeft(ticket);
                  const isBreached = left < 0 && ticket.status !== "resolvido";
                  return (
                    <article key={ticket.id} data-testid={`ticket-card-${ticket.id}`} className="rounded-lg border border-border bg-card p-4 hover:-translate-y-0.5 hover:shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug">{ticket.subject}</p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">{ticket.client}</p>
                        </div>
                        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${PRIOS[ticket.priority] || PRIOS.media}`}>{ticket.priority}</span>
                      </div>

                      {ticket.description && <p className="mt-3 line-clamp-2 text-[11px] leading-relaxed text-muted-foreground">{ticket.description}</p>}

                      <div className="mt-3 space-y-1.5 border-t border-border/70 pt-3 text-[11px] text-muted-foreground">
                        <div className="flex items-center gap-1.5">
                          <Clock size={11} className={isBreached ? "text-destructive" : ""} />
                          <span className={isBreached ? "font-semibold text-destructive" : ""}>
                            {ticket.status === "resolvido" ? "SLA encerrado" : isBreached ? `SLA estourado há ${Math.abs(left)}h` : `${left}h restantes de SLA`}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <UserRound size={11} />
                          <span>{ticket.technician || "Sem técnico definido"}</span>
                        </div>
                      </div>

                      <div className="mt-3 flex gap-2">
                        <select value={ticket.status} onChange={(e) => move(ticket, e.target.value)} data-testid={`ticket-status-${ticket.id}`}
                          className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-[11px] outline-none focus:border-primary">
                          {COLS.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
                        </select>
                        <button onClick={() => remove(ticket.id)} data-testid={`ticket-delete-${ticket.id}`} aria-label={`Excluir ${ticket.subject}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:border-destructive/30 hover:text-destructive">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
                {list.length === 0 && (
                  <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
                    <p className="text-xs font-medium text-muted-foreground">Nenhum chamado nesta etapa</p>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Novo ticket" onSubmit={create} testId="ticket-modal">
        <Field label="Assunto" span><input required value={f.form.subject} onChange={f.set("subject")} className={inputCls} data-testid="ticket-subject-input" /></Field>
        <Field label="Cliente"><input required value={f.form.client} onChange={f.set("client")} className={inputCls} data-testid="ticket-client-input" /></Field>
        <Field label="Técnico"><input value={f.form.technician} onChange={f.set("technician")} className={inputCls} data-testid="ticket-technician-input" /></Field>
        <Field label="Prioridade">
          <select value={f.form.priority} onChange={f.set("priority")} className={inputCls} data-testid="ticket-priority-select">
            {Object.keys(PRIOS).map((priority) => <option key={priority} value={priority}>{priority}</option>)}
          </select>
        </Field>
        <Field label="SLA (horas)"><input type="number" min="1" value={f.form.sla_hours} onChange={f.set("sla_hours")} className={inputCls} data-testid="ticket-sla-input" /></Field>
        <Field label="Descrição" span><textarea rows="4" value={f.form.description} onChange={f.set("description")} className={inputCls} data-testid="ticket-description-input" /></Field>
      </Modal>
    </div>
  );
}
