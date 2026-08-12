import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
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
  media: "text-primary border-primary/40",
  alta: "text-amber-600 dark:text-amber-400 border-amber-500/40",
  urgente: "text-destructive border-destructive/40",
};

export default function Tarefas() {
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [open, setOpen] = useState(false);
  const f = useForm({ title: "", project_id: "", assignee: "", priority: "media", status: "todo", due_date: "", hours: "" });

  const load = () => {
    http.get("/tasks").then(({ data }) => setItems(data));
    http.get("/projects").then(({ data }) => setProjects(data));
  };
  useEffect(load, []);

  const projName = (id) => projects.find((p) => p.id === id)?.name || "";
  const today = new Date().toISOString().slice(0, 10);

  const create = async (e) => {
    e.preventDefault();
    try {
      await http.post("/tasks", { ...f.form, project_id: f.form.project_id || null, hours: Number(f.form.hours) || 0 });
      setOpen(false);
      f.reset();
      load();
      toast.success("Tarefa criada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const move = async (t, status) => {
    await http.put(`/tasks/${t.id}`, { status });
    load();
  };

  const remove = async (id) => {
    await http.delete(`/tasks/${id}`);
    load();
    toast.success("Tarefa removida");
  };

  return (
    <div data-testid="tarefas-page" className="rise space-y-7">
      <PageHeader
        title="Tarefas"
        subtitle="Produtividade da equipe conectada aos projetos."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-task-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            <Plus size={15} /> Nova tarefa
          </button>
        }
      />

      <div className="flex gap-4 overflow-x-auto pb-4" data-testid="tasks-kanban">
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
                  const late = t.status !== "done" && t.due_date && t.due_date < today;
                  return (
                    <div key={t.id} data-testid={`task-card-${t.id}`}
                      className="rounded-md border border-border bg-card p-3 transition-transform hover:-translate-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-medium leading-snug">{t.title}</p>
                        <span className={`shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium ${PRIOS[t.priority]}`}>
                          {t.priority}
                        </span>
                      </div>
                      {t.project_id && <p className="mt-1 text-xs text-muted-foreground">{projName(t.project_id)}</p>}
                      <div className="mt-2 flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span>{t.assignee}</span>
                        {t.due_date && (
                          <span className={`ml-auto font-mono ${late ? "font-semibold text-destructive" : ""}`}>{t.due_date}</span>
                        )}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <select value={t.status} onChange={(e) => move(t, e.target.value)} data-testid={`task-status-${t.id}`}
                          className="flex-1 rounded border border-input bg-background px-2 py-1 text-[11px]">
                          {COLS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </select>
                        <button onClick={() => remove(t.id)} data-testid={`task-delete-${t.id}`}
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
        <Field label="Prazo"><input type="date" value={f.form.due_date} onChange={f.set("due_date")} className={inputCls} data-testid="task-due-input" /></Field>
        <Field label="Horas estimadas"><input type="number" value={f.form.hours} onChange={f.set("hours")} className={inputCls} data-testid="task-hours-input" /></Field>
      </Modal>
    </div>
  );
}
