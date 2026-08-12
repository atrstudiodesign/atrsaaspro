import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, Search, CheckCircle2, AlertTriangle, Clock3, Users2, CalendarDays } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const COLS = [
  { id: "todo", label: "A fazer" },
  { id: "doing", label: "Em execução" },
  { id: "review", label: "Revisão" },
  { id: "done", label: "Concluído" },
];

const PRIOS = {
  baixa: "text-muted-foreground border-border",
  media: "text-primary border-primary/30 bg-primary/5",
  alta: "text-amber-600 dark:text-amber-400 border-amber-500/30 bg-amber-500/5",
  urgente: "text-destructive border-destructive/30 bg-destructive/5",
};

const fmtDate = (value) => value ? new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR") : "Sem prazo";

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

export default function Tarefas() {
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const f = useForm({ title: "", project_id: "", assignee: "", priority: "media", status: "todo", start_date: "", due_date: "", hours: "" });

  const load = async () => {
    try {
      const [tasksRes, projectsRes] = await Promise.all([http.get("/tasks"), http.get("/projects")]);
      setItems(Array.isArray(tasksRes.data) ? tasksRes.data : []);
      setProjects(Array.isArray(projectsRes.data) ? projectsRes.data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar as tarefas."));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const projectName = (id) => projects.find((p) => p.id === id)?.name || "Sem projeto";
  const today = new Date().toISOString().slice(0, 10);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((t) => {
      const linkedProject = projects.find((p) => p.id === t.project_id)?.name || "Sem projeto";
      return `${t.title} ${t.assignee || ""} ${linkedProject}`.toLowerCase().includes(term);
    });
  }, [items, projects, query]);

  const overdue = items.filter((t) => t.status !== "done" && t.due_date && t.due_date < today);
  const inProgress = items.filter((t) => t.status === "doing" || t.status === "review");
  const done = items.filter((t) => t.status === "done");
  const totalHours = items.filter((t) => t.status !== "done").reduce((sum, t) => sum + Number(t.hours || 0), 0);
  const assignees = new Set(items.map((t) => t.assignee).filter(Boolean)).size;

  const create = async (e) => {
    e.preventDefault();
    try {
      await http.post("/tasks", { ...f.form, project_id: f.form.project_id || null, hours: Number(f.form.hours) || 0 });
      setOpen(false);
      f.reset();
      await load();
      toast.success("Tarefa criada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível criar a tarefa."));
    }
  };

  const move = async (task, status) => {
    try {
      await http.put(`/tasks/${task.id}`, { status });
      setItems((current) => current.map((item) => item.id === task.id ? { ...item, status } : item));
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível atualizar a tarefa."));
    }
  };

  const remove = async (id) => {
    try {
      await http.delete(`/tasks/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      toast.success("Tarefa removida");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover a tarefa."));
    }
  };

  return (
    <div data-testid="tarefas-page" className="rise space-y-6">
      <PageHeader
        title="Tarefas"
        subtitle="Prioridades, responsáveis e prazos conectados ao andamento real dos projetos."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-task-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
            <Plus size={15} /> Nova tarefa
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Clock3} label="Em andamento" value={inProgress.length} detail={`${totalHours.toFixed(1)}h estimadas em aberto`} />
        <Kpi icon={AlertTriangle} label="Atrasadas" value={overdue.length} detail="Demandas fora do prazo" tone={overdue.length ? "text-destructive" : ""} />
        <Kpi icon={CheckCircle2} label="Concluídas" value={done.length} detail={`${items.length ? Math.round((done.length / items.length) * 100) : 0}% do total`} />
        <Kpi icon={Users2} label="Responsáveis" value={assignees} detail="Pessoas com tarefas atribuídas" />
      </div>

      <div className="rounded-xl border border-border bg-card p-3">
        <div className="relative max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar tarefa, projeto ou responsável..."
            data-testid="tasks-search" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10" />
        </div>
      </div>

      <div className="flex gap-4 overflow-x-auto pb-3" data-testid="tasks-kanban">
        {COLS.map((c) => {
          const list = filtered.filter((t) => t.status === c.id);
          return (
            <section key={c.id} className="min-w-[292px] flex-1 rounded-xl border border-border bg-secondary/25" data-testid={`task-stage-${c.id}`}>
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <p className="text-xs font-semibold uppercase tracking-[0.08em]">{c.label}</p>
                <span className="rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{list.length}</span>
              </div>
              <div className="space-y-2.5 p-3">
                {list.map((t) => {
                  const late = t.status !== "done" && t.due_date && t.due_date < today;
                  return (
                    <article key={t.id} data-testid={`task-card-${t.id}`} className="rounded-lg border border-border bg-card p-4 hover:-translate-y-0.5 hover:shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="text-sm font-semibold leading-snug">{t.title}</p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">{projectName(t.project_id)}</p>
                        </div>
                        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold capitalize ${PRIOS[t.priority] || PRIOS.media}`}>{t.priority}</span>
                      </div>

                      <div className="mt-3 flex items-center justify-between gap-3 text-[11px] text-muted-foreground">
                        <span className="truncate">{t.assignee || "Sem responsável"}</span>
                        <span className={`flex shrink-0 items-center gap-1 font-mono ${late ? "font-semibold text-destructive" : ""}`}>
                          <CalendarDays size={11} /> {fmtDate(t.due_date)}
                        </span>
                      </div>

                      {Number(t.hours || 0) > 0 && (
                        <div className="mt-2 text-[10px] text-muted-foreground">Estimativa: <span className="font-mono font-medium text-foreground">{Number(t.hours).toFixed(1)}h</span></div>
                      )}

                      <div className="mt-3 flex gap-2 border-t border-border/70 pt-3">
                        <select value={t.status} onChange={(e) => move(t, e.target.value)} data-testid={`task-status-${t.id}`}
                          className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-[11px] outline-none focus:border-primary">
                          {COLS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </select>
                        <button onClick={() => remove(t.id)} data-testid={`task-delete-${t.id}`} aria-label={`Excluir ${t.title}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:border-destructive/30 hover:text-destructive">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  );
                })}
                {list.length === 0 && (
                  <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
                    <p className="text-xs font-medium text-muted-foreground">Nenhuma tarefa nesta etapa</p>
                  </div>
                )}
              </div>
            </section>
          );
        })}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Nova tarefa" onSubmit={create} testId="task-modal">
        <Field label="Título" span><input required value={f.form.title} onChange={f.set("title")} className={inputCls} data-testid="task-title-input" /></Field>
        <Field label="Projeto">
          <select value={f.form.project_id} onChange={f.set("project_id")} className={inputCls} data-testid="task-project-select">
            <option value="">Sem projeto</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
        <Field label="Responsável"><input value={f.form.assignee} onChange={f.set("assignee")} className={inputCls} data-testid="task-assignee-input" /></Field>
        <Field label="Prioridade">
          <select value={f.form.priority} onChange={f.set("priority")} className={inputCls} data-testid="task-priority-select">
            {Object.keys(PRIOS).map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
        <Field label="Status">
          <select value={f.form.status} onChange={f.set("status")} className={inputCls} data-testid="task-status-select">
            {COLS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Início"><input type="date" value={f.form.start_date} onChange={f.set("start_date")} className={inputCls} data-testid="task-start-input" /></Field>
        <Field label="Prazo"><input type="date" min={f.form.start_date || undefined} value={f.form.due_date} onChange={f.set("due_date")} className={inputCls} data-testid="task-due-input" /></Field>
        <Field label="Horas estimadas"><input type="number" min="0" step="0.5" value={f.form.hours} onChange={f.set("hours")} className={inputCls} data-testid="task-hours-input" /></Field>
      </Modal>
    </div>
  );
}
