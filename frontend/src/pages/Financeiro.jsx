import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const STATUS = ["pendente", "pago", "atrasado"];

export default function Financeiro() {
  const [tab, setTab] = useState("receber");
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [open, setOpen] = useState(false);
  const f = useForm({ description: "", kind: "receber", amount: "", due_date: "", status: "pendente", category: "Geral", project_id: "", client: "" });

  const load = () => {
    http.get("/finance").then(({ data }) => setItems(data));
    http.get("/projects").then(({ data }) => setProjects(data));
  };
  useEffect(load, []);

  const today = new Date().toISOString().slice(0, 10);
  const list = items.filter((i) => i.kind === tab);
  const total = list.reduce((a, b) => a + (b.amount || 0), 0);
  const pago = list.filter((i) => i.status === "pago").reduce((a, b) => a + b.amount, 0);
  const aberto = total - pago;
  const atrasado = list.filter((i) => i.status !== "pago" && i.due_date < today).reduce((a, b) => a + b.amount, 0);

  const create = async (e) => {
    e.preventDefault();
    try {
      await http.post("/finance", { ...f.form, kind: tab, amount: Number(f.form.amount) || 0, project_id: f.form.project_id || null });
      setOpen(false);
      f.reset();
      load();
      toast.success("Lançamento criado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const update = async (id, patch) => {
    await http.put(`/finance/${id}`, patch);
    load();
  };

  const remove = async (id) => {
    await http.delete(`/finance/${id}`);
    load();
    toast.success("Removido");
  };

  const projName = (id) => projects.find((p) => p.id === id)?.name || "—";

  return (
    <div data-testid="financeiro-page" className="rise space-y-7">
      <PageHeader
        title="Financeiro"
        subtitle="Contas a receber e a pagar conectadas aos projetos."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-finance-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            <Plus size={15} /> Novo lançamento
          </button>
        }
      />

      <div className="flex gap-1 border-b border-border">
        {[["receber", "Contas a receber"], ["pagar", "Contas a pagar"]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} data-testid={`finance-tab-${id}`}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors ${
              tab === id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}>
            {label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[["Total", total, ""], ["Liquidado", pago, "text-emerald-600 dark:text-emerald-400"], ["Em aberto", aberto, ""], ["Vencido", atrasado, "text-destructive"]].map(([l, v, tone]) => (
          <div key={l} className="rounded-lg border border-border bg-card p-4" data-testid={`finance-kpi-${l.toLowerCase()}`}>
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className={`mt-2 font-display text-lg font-bold tracking-tight ${tone}`}>{brlFull(v)}</p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm" data-testid="finance-table">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-5 py-3 font-medium">Descrição</th>
              <th className="px-5 py-3 font-medium">Projeto</th>
              <th className="px-5 py-3 font-medium">Categoria</th>
              <th className="px-5 py-3 font-medium">Vencimento</th>
              <th className="px-5 py-3 text-right font-medium">Valor</th>
              <th className="px-5 py-3 font-medium">Status</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {list.map((i) => {
              const late = i.status !== "pago" && i.due_date < today;
              return (
                <tr key={i.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                  <td className="px-5 py-3 font-medium">{i.description}</td>
                  <td className="px-5 py-3 text-muted-foreground">{i.project_id ? projName(i.project_id) : "—"}</td>
                  <td className="px-5 py-3 text-muted-foreground">{i.category}</td>
                  <td className={`px-5 py-3 font-mono text-xs ${late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{i.due_date}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs">{brlFull(i.amount)}</td>
                  <td className="px-5 py-3">
                    <select value={i.status} onChange={(e) => update(i.id, { status: e.target.value })} data-testid={`finance-status-${i.id}`}
                      className="rounded border border-input bg-background px-2 py-1 text-xs">
                      {STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </td>
                  <td className="px-5 py-3 text-right">
                    <button onClick={() => remove(i.id)} data-testid={`finance-delete-${i.id}`}
                      className="text-muted-foreground transition-colors hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </td>
                </tr>
              );
            })}
            {list.length === 0 && (
              <tr><td colSpan={7} className="px-5 py-10 text-center text-xs text-muted-foreground">Nenhum lançamento</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title={tab === "receber" ? "Nova conta a receber" : "Nova conta a pagar"} onSubmit={create} testId="finance-modal">
        <Field label="Descrição" span><input required value={f.form.description} onChange={f.set("description")} className={inputCls} data-testid="finance-description-input" /></Field>
        <Field label="Valor (R$)"><input required type="number" step="0.01" value={f.form.amount} onChange={f.set("amount")} className={inputCls} data-testid="finance-amount-input" /></Field>
        <Field label="Vencimento"><input required type="date" value={f.form.due_date} onChange={f.set("due_date")} className={inputCls} data-testid="finance-due-input" /></Field>
        <Field label="Categoria"><input value={f.form.category} onChange={f.set("category")} className={inputCls} data-testid="finance-category-input" /></Field>
        <Field label="Status">
          <select value={f.form.status} onChange={f.set("status")} className={inputCls} data-testid="finance-status-select">
            {STATUS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
        </Field>
        <Field label="Projeto" span>
          <select value={f.form.project_id} onChange={f.set("project_id")} className={inputCls} data-testid="finance-project-select">
            <option value="">Sem projeto</option>
            {projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
        </Field>
      </Modal>
    </div>
  );
}
