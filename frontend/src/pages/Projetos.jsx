import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, LayoutGrid, List, GanttChartSquare } from "lucide-react";
import { http, brl, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";
import GanttView from "@/components/GanttView";

const COLS = [
  { id: "planejamento", label: "Planejamento" },
  { id: "execucao", label: "Execução" },
  { id: "vistoria", label: "Vistoria" },
  { id: "concluido", label: "Concluído" },
];

const lucro = (p) => (p.budget || 0) - (p.material_cost || 0) - (p.labor_cost || 0) - (p.expenses || 0);

export default function Projetos() {
  const [view, setView] = useState("kanban");
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const f = useForm({ name: "", client: "", status: "planejamento", budget: "", material_cost: "", labor_cost: "", expenses: "", start_date: "", end_date: "" });

  const load = () => {
    http.get("/projects").then(({ data }) => setItems(data));
  };
  useEffect(load, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await http.post("/projects", {
        ...f.form,
        budget: Number(f.form.budget) || 0,
        material_cost: Number(f.form.material_cost) || 0,
        labor_cost: Number(f.form.labor_cost) || 0,
        expenses: Number(f.form.expenses) || 0,
      });
      setOpen(false);
      f.reset();
      load();
      toast.success("Projeto criado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const move = async (p, status) => {
    await http.put(`/projects/${p.id}`, { status });
    load();
  };

  const remove = async (id) => {
    await http.delete(`/projects/${id}`);
    load();
    toast.success("Projeto removido");
  };

  return (
    <div data-testid="projetos-page" className="rise space-y-7">
      <PageHeader
        title="Projetos"
        subtitle="Cada venda aprovada vira um projeto com checklist, tarefas e faturamento."
        action={
          <div className="flex gap-2">
            <div className="flex rounded-md border border-border p-0.5">
              <button onClick={() => setView("kanban")} data-testid="view-kanban"
                className={`rounded px-2.5 py-1.5 transition-colors ${view === "kanban" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}>
                <LayoutGrid size={15} />
              </button>
              <button onClick={() => setView("lista")} data-testid="view-lista"
                className={`rounded px-2.5 py-1.5 transition-colors ${view === "lista" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}>
                <List size={15} />
              </button>
              <button onClick={() => setView("gantt")} data-testid="view-gantt"
                className={`rounded px-2.5 py-1.5 transition-colors ${view === "gantt" ? "bg-secondary text-foreground" : "text-muted-foreground"}`}>
                <GanttChartSquare size={15} />
              </button>
            </div>
            <button onClick={() => setOpen(true)} data-testid="new-project-button"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
              <Plus size={15} /> Novo projeto
            </button>
          </div>
        }
      />

      {view === "gantt" ? (
        <GanttView />
      ) : view === "kanban" ? (
        <div className="flex gap-4 overflow-x-auto pb-4" data-testid="projects-kanban">
          {COLS.map((c) => {
            const list = items.filter((p) => p.status === c.id);
            return (
              <div key={c.id} className="min-w-[280px] flex-1 rounded-lg border border-border bg-card/60">
                <div className="flex items-center justify-between border-b border-border px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wide">{c.label}</p>
                  <span className="font-mono text-[11px] text-muted-foreground">{list.length}</span>
                </div>
                <div className="space-y-2 p-3">
                  {list.map((p) => (
                    <div key={p.id} data-testid={`project-card-${p.id}`}
                      className="rounded-md border border-border bg-card p-3 transition-transform hover:-translate-y-0.5">
                      <p className="text-sm font-medium leading-snug">{p.name}</p>
                      <p className="mt-1 text-xs text-muted-foreground">{p.client}</p>
                      <div className="mt-3 grid grid-cols-2 gap-1 font-mono text-[11px]">
                        <span className="text-muted-foreground">Venda</span>
                        <span className="text-right">{brl(p.budget)}</span>
                        <span className="text-muted-foreground">Lucro</span>
                        <span className={`text-right font-semibold ${lucro(p) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                          {brl(lucro(p))}
                        </span>
                      </div>
                      <div className="mt-3 flex gap-2">
                        <select value={p.status} onChange={(e) => move(p, e.target.value)} data-testid={`project-status-${p.id}`}
                          className="flex-1 rounded border border-input bg-background px-2 py-1 text-[11px]">
                          {COLS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </select>
                        <button onClick={() => remove(p.id)} data-testid={`project-delete-${p.id}`}
                          className="rounded border border-border p-1.5 text-muted-foreground transition-colors hover:text-destructive">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </div>
                  ))}
                  {list.length === 0 && <p className="py-6 text-center text-xs text-muted-foreground">Vazio</p>}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="projects-table">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Projeto</th>
                <th className="px-5 py-3 font-medium">Cliente</th>
                <th className="px-5 py-3 font-medium">Status</th>
                <th className="px-5 py-3 text-right font-medium">Venda</th>
                <th className="px-5 py-3 text-right font-medium">Custos</th>
                <th className="px-5 py-3 text-right font-medium">Lucro</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {items.map((p) => (
                <tr key={p.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                  <td className="px-5 py-3 font-medium">{p.name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{p.client}</td>
                  <td className="px-5 py-3 text-muted-foreground">{p.status}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs">{brl(p.budget)}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-muted-foreground">
                    {brl((p.material_cost || 0) + (p.labor_cost || 0) + (p.expenses || 0))}
                  </td>
                  <td className={`px-5 py-3 text-right font-mono text-xs font-semibold ${lucro(p) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                    {brl(lucro(p))}
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={() => remove(p.id)} className="text-muted-foreground hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Novo projeto" onSubmit={create} testId="project-modal">
        <Field label="Nome" span><input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="project-name-input" /></Field>
        <Field label="Cliente"><input required value={f.form.client} onChange={f.set("client")} className={inputCls} data-testid="project-client-input" /></Field>
        <Field label="Status">
          <select value={f.form.status} onChange={f.set("status")} className={inputCls} data-testid="project-status-select">
            {COLS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Valor de venda (R$)"><input type="number" value={f.form.budget} onChange={f.set("budget")} className={inputCls} data-testid="project-budget-input" /></Field>
        <Field label="Materiais (R$)"><input type="number" value={f.form.material_cost} onChange={f.set("material_cost")} className={inputCls} data-testid="project-material-input" /></Field>
        <Field label="Mão de obra (R$)"><input type="number" value={f.form.labor_cost} onChange={f.set("labor_cost")} className={inputCls} data-testid="project-labor-input" /></Field>
        <Field label="Despesas (R$)"><input type="number" value={f.form.expenses} onChange={f.set("expenses")} className={inputCls} data-testid="project-expenses-input" /></Field>
        <Field label="Início"><input type="date" value={f.form.start_date} onChange={f.set("start_date")} className={inputCls} data-testid="project-start-input" /></Field>
        <Field label="Fim"><input type="date" value={f.form.end_date} onChange={f.set("end_date")} className={inputCls} data-testid="project-end-input" /></Field>
      </Modal>
    </div>
  );
}
