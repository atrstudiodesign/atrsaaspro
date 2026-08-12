import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Plus, Trash2, LayoutGrid, List, GanttChartSquare, Search,
  FolderKanban, CircleDollarSign, TrendingUp, Activity, CalendarDays,
} from "lucide-react";
import { http, brl, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";
import GanttView from "@/components/GanttView";

const COLS = [
  { id: "planejamento", label: "Planejamento" },
  { id: "execucao", label: "Execução" },
  { id: "vistoria", label: "Vistoria" },
  { id: "concluido", label: "Concluído" },
];

const statusLabel = (value) => COLS.find((item) => item.id === value)?.label || value;
const costs = (p) => Number(p.material_cost || 0) + Number(p.labor_cost || 0) + Number(p.expenses || 0);
const profit = (p) => Number(p.budget || 0) - costs(p);
const margin = (p) => Number(p.budget || 0) > 0 ? (profit(p) / Number(p.budget)) * 100 : 0;
const fmtDate = (value) => value ? new Date(`${value}T12:00:00`).toLocaleDateString("pt-BR") : "Sem data";

function Kpi({ icon: Icon, label, value, detail, testId }) {
  return (
    <div className="rounded-xl border border-border bg-card p-4" data-testid={testId}>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-medium text-muted-foreground">{label}</p>
          <p className="mt-2 font-display text-xl font-bold tracking-tight">{value}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{detail}</p>
        </div>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/15 bg-primary/5 text-primary">
          <Icon size={16} />
        </div>
      </div>
    </div>
  );
}

export default function Projetos() {
  const [view, setView] = useState("kanban");
  const [items, setItems] = useState([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const f = useForm({ name: "", client: "", status: "planejamento", budget: "", material_cost: "", labor_cost: "", expenses: "", start_date: "", end_date: "" });

  const load = async () => {
    try {
      const { data } = await http.get("/projects");
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar os projetos."));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return items;
    return items.filter((p) => `${p.name} ${p.client} ${statusLabel(p.status)}`.toLowerCase().includes(term));
  }, [items, query]);

  const stats = useMemo(() => {
    const active = items.filter((p) => p.status !== "concluido");
    const revenue = items.reduce((sum, p) => sum + Number(p.budget || 0), 0);
    const totalProfit = items.reduce((sum, p) => sum + profit(p), 0);
    const avgMargin = revenue > 0 ? (totalProfit / revenue) * 100 : 0;
    return { active: active.length, revenue, totalProfit, avgMargin };
  }, [items]);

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
      await load();
      toast.success("Projeto criado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível criar o projeto."));
    }
  };

  const move = async (p, status) => {
    try {
      await http.put(`/projects/${p.id}`, { status });
      setItems((current) => current.map((item) => item.id === p.id ? { ...item, status } : item));
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível atualizar o projeto."));
    }
  };

  const remove = async (id) => {
    try {
      await http.delete(`/projects/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      toast.success("Projeto removido");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover o projeto."));
    }
  };

  return (
    <div data-testid="projetos-page" className="rise space-y-6">
      <PageHeader
        title="Projetos"
        subtitle="Da venda à entrega: acompanhe execução, prazo, custos e margem em um único lugar."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-project-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90">
            <Plus size={15} /> Novo projeto
          </button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={FolderKanban} label="Projetos ativos" value={stats.active} detail={`${items.length} no total`} testId="projects-kpi-active" />
        <Kpi icon={CircleDollarSign} label="Carteira contratada" value={brl(stats.revenue)} detail="Valor total dos projetos" testId="projects-kpi-revenue" />
        <Kpi icon={TrendingUp} label="Lucro projetado" value={brl(stats.totalProfit)} detail="Venda menos custos registrados" testId="projects-kpi-profit" />
        <Kpi icon={Activity} label="Margem média" value={`${stats.avgMargin.toFixed(1)}%`} detail="Rentabilidade consolidada" testId="projects-kpi-margin" />
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar projeto ou cliente..."
            data-testid="projects-search"
            className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10"
          />
        </div>
        <div className="flex rounded-md border border-border bg-background p-0.5" aria-label="Visualização dos projetos">
          {[
            ["kanban", LayoutGrid, "Kanban"],
            ["lista", List, "Lista"],
            ["gantt", GanttChartSquare, "Gantt"],
          ].map(([id, Icon, label]) => (
            <button
              key={id}
              onClick={() => setView(id)}
              data-testid={`view-${id}`}
              aria-label={label}
              title={label}
              className={`flex h-8 items-center gap-1.5 rounded px-2.5 text-xs font-medium ${view === id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              <Icon size={14} />
              <span className="hidden sm:inline">{label}</span>
            </button>
          ))}
        </div>
      </div>

      {view === "gantt" ? (
        <GanttView />
      ) : view === "kanban" ? (
        <div className="flex gap-4 overflow-x-auto pb-3" data-testid="projects-kanban">
          {COLS.map((c) => {
            const list = filtered.filter((p) => p.status === c.id);
            const stageValue = list.reduce((sum, p) => sum + Number(p.budget || 0), 0);
            return (
              <section key={c.id} className="min-w-[292px] flex-1 rounded-xl border border-border bg-secondary/25" data-testid={`project-stage-${c.id}`}>
                <div className="border-b border-border px-4 py-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase tracking-[0.08em]">{c.label}</p>
                    <span className="rounded-full border border-border bg-card px-2 py-0.5 font-mono text-[10px] text-muted-foreground">{list.length}</span>
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-muted-foreground">{brl(stageValue)} em carteira</p>
                </div>
                <div className="space-y-2.5 p-3">
                  {list.map((p) => (
                    <article key={p.id} data-testid={`project-card-${p.id}`}
                      className="rounded-lg border border-border bg-card p-4 hover:-translate-y-0.5 hover:shadow-sm">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold">{p.name}</p>
                          <p className="mt-1 truncate text-xs text-muted-foreground">{p.client}</p>
                        </div>
                        <span className={`shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-semibold ${margin(p) >= 20 ? "border-emerald-500/30 text-emerald-600 dark:text-emerald-400" : margin(p) >= 0 ? "border-amber-500/30 text-amber-600 dark:text-amber-400" : "border-destructive/30 text-destructive"}`}>
                          {margin(p).toFixed(0)}%
                        </span>
                      </div>

                      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
                        <span className="text-muted-foreground">Venda</span>
                        <span className="text-right font-mono font-medium">{brl(p.budget)}</span>
                        <span className="text-muted-foreground">Custos</span>
                        <span className="text-right font-mono text-muted-foreground">{brl(costs(p))}</span>
                        <span className="text-muted-foreground">Lucro</span>
                        <span className={`text-right font-mono font-semibold ${profit(p) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>{brl(profit(p))}</span>
                      </div>

                      <div className="mt-3 flex items-center gap-1.5 border-t border-border/70 pt-3 text-[10px] text-muted-foreground">
                        <CalendarDays size={12} />
                        <span>{fmtDate(p.start_date)} → {fmtDate(p.end_date)}</span>
                      </div>

                      <div className="mt-3 flex gap-2">
                        <select value={p.status} onChange={(e) => move(p, e.target.value)} data-testid={`project-status-${p.id}`}
                          className="h-8 flex-1 rounded-md border border-input bg-background px-2 text-[11px] outline-none focus:border-primary">
                          {COLS.map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                        </select>
                        <button onClick={() => remove(p.id)} data-testid={`project-delete-${p.id}`} aria-label={`Excluir ${p.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md border border-border text-muted-foreground hover:border-destructive/30 hover:text-destructive">
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </article>
                  ))}
                  {list.length === 0 && (
                    <div className="rounded-lg border border-dashed border-border px-4 py-8 text-center">
                      <p className="text-xs font-medium text-muted-foreground">Nenhum projeto nesta etapa</p>
                    </div>
                  )}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card">
          <table className="w-full min-w-[900px] text-sm" data-testid="projects-table">
            <thead>
              <tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground">
                <th className="px-5 py-3 font-semibold">Projeto</th>
                <th className="px-5 py-3 font-semibold">Etapa</th>
                <th className="px-5 py-3 font-semibold">Prazo</th>
                <th className="px-5 py-3 text-right font-semibold">Venda</th>
                <th className="px-5 py-3 text-right font-semibold">Custos</th>
                <th className="px-5 py-3 text-right font-semibold">Lucro</th>
                <th className="px-5 py-3 text-right font-semibold">Margem</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {filtered.map((p) => (
                <tr key={p.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30">
                  <td className="px-5 py-3.5">
                    <p className="font-medium">{p.name}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">{p.client}</p>
                  </td>
                  <td className="px-5 py-3.5">
                    <span className="rounded-md border border-border bg-secondary/40 px-2 py-1 text-[11px] font-medium">{statusLabel(p.status)}</span>
                  </td>
                  <td className="px-5 py-3.5 font-mono text-[11px] text-muted-foreground">{fmtDate(p.end_date)}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs">{brl(p.budget)}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs text-muted-foreground">{brl(costs(p))}</td>
                  <td className={`px-5 py-3.5 text-right font-mono text-xs font-semibold ${profit(p) >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>{brl(profit(p))}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-xs font-semibold">{margin(p).toFixed(1)}%</td>
                  <td className="px-5 py-3.5 text-right">
                    <button onClick={() => remove(p.id)} data-testid={`project-list-delete-${p.id}`} aria-label={`Excluir ${p.name}`} className="text-muted-foreground hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 && (
                <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhum projeto encontrado.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={open} onClose={() => setOpen(false)} title="Novo projeto" onSubmit={create} testId="project-modal">
        <Field label="Nome do projeto" span><input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="project-name-input" /></Field>
        <Field label="Cliente"><input required value={f.form.client} onChange={f.set("client")} className={inputCls} data-testid="project-client-input" /></Field>
        <Field label="Etapa inicial">
          <select value={f.form.status} onChange={f.set("status")} className={inputCls} data-testid="project-status-select">
            {COLS.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
          </select>
        </Field>
        <Field label="Valor de venda (R$)"><input type="number" min="0" step="0.01" value={f.form.budget} onChange={f.set("budget")} className={inputCls} data-testid="project-budget-input" /></Field>
        <Field label="Materiais (R$)"><input type="number" min="0" step="0.01" value={f.form.material_cost} onChange={f.set("material_cost")} className={inputCls} data-testid="project-material-input" /></Field>
        <Field label="Mão de obra (R$)"><input type="number" min="0" step="0.01" value={f.form.labor_cost} onChange={f.set("labor_cost")} className={inputCls} data-testid="project-labor-input" /></Field>
        <Field label="Outras despesas (R$)"><input type="number" min="0" step="0.01" value={f.form.expenses} onChange={f.set("expenses")} className={inputCls} data-testid="project-expenses-input" /></Field>
        <Field label="Início"><input type="date" value={f.form.start_date} onChange={f.set("start_date")} className={inputCls} data-testid="project-start-input" /></Field>
        <Field label="Entrega prevista"><input type="date" min={f.form.start_date || undefined} value={f.form.end_date} onChange={f.set("end_date")} className={inputCls} data-testid="project-end-input" /></Field>
      </Modal>
    </div>
  );
}
