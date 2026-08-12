import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, PackageCheck } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const STATUS = [
  { id: "necessidade", label: "Necessidade" },
  { id: "cotacao", label: "Cotação" },
  { id: "pedido", label: "Pedido" },
  { id: "recebido", label: "Recebido" },
];

export default function Compras() {
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [open, setOpen] = useState(false);
  const f = useForm({ description: "", supplier: "", product_id: "", quantity: "1", unit_cost: "", status: "necessidade", project_id: "" });

  const load = () => {
    http.get("/purchases").then(({ data }) => setItems(data));
    http.get("/products").then(({ data }) => setProducts(data));
    http.get("/projects").then(({ data }) => setProjects(data));
  };
  useEffect(load, []);

  const create = async (e) => {
    e.preventDefault();
    try {
      await http.post("/purchases", {
        ...f.form,
        quantity: Number(f.form.quantity) || 0,
        unit_cost: Number(f.form.unit_cost) || 0,
        product_id: f.form.product_id || null,
        project_id: f.form.project_id || null,
      });
      setOpen(false);
      f.reset();
      load();
      toast.success("Compra registrada");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const advance = async (p, status) => {
    await http.put(`/purchases/${p.id}`, { status });
    load();
  };

  const receive = async (p) => {
    try {
      const { data } = await http.post(`/purchases/${p.id}/receive`);
      toast.success(`Recebido: estoque atualizado e conta a pagar de ${brlFull(data.total)} gerada`);
      load();
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const remove = async (id) => {
    await http.delete(`/purchases/${id}`);
    load();
    toast.success("Removido");
  };

  const name = (list, id) => list.find((x) => x.id === id)?.name || "—";
  const totalAberto = items.filter((x) => x.status !== "recebido").reduce((a, b) => a + b.quantity * b.unit_cost, 0);

  return (
    <div data-testid="compras-page" className="rise space-y-7">
      <PageHeader
        title="Compras"
        subtitle="Necessidade → cotação → pedido → recebimento → estoque e financeiro."
        action={
          <button onClick={() => setOpen(true)} data-testid="new-purchase-button"
            className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
            <Plus size={15} /> Nova compra
          </button>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {STATUS.map((s) => (
          <div key={s.id} className="rounded-lg border border-border bg-card p-4" data-testid={`purchase-kpi-${s.id}`}>
            <p className="text-xs text-muted-foreground">{s.label}</p>
            <p className="mt-2 font-display text-lg font-bold tracking-tight">
              {items.filter((x) => x.status === s.id).length}
            </p>
          </div>
        ))}
      </div>

      <div className="overflow-x-auto rounded-lg border border-border bg-card">
        <table className="w-full text-sm" data-testid="purchases-table">
          <thead>
            <tr className="border-b border-border text-left text-xs text-muted-foreground">
              <th className="px-5 py-3 font-medium">Descrição</th>
              <th className="px-5 py-3 font-medium">Fornecedor</th>
              <th className="px-5 py-3 font-medium">Produto</th>
              <th className="px-5 py-3 font-medium">Projeto</th>
              <th className="px-5 py-3 text-right font-medium">Qtd × custo</th>
              <th className="px-5 py-3 text-right font-medium">Total</th>
              <th className="px-5 py-3 font-medium">Etapa</th>
              <th className="px-5 py-3" />
            </tr>
          </thead>
          <tbody>
            {items.map((p) => (
              <tr key={p.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                <td className="px-5 py-3 font-medium">{p.description}</td>
                <td className="px-5 py-3 text-muted-foreground">{p.supplier}</td>
                <td className="px-5 py-3 text-muted-foreground">{p.product_id ? name(products, p.product_id) : "—"}</td>
                <td className="px-5 py-3 text-muted-foreground">{p.project_id ? name(projects, p.project_id) : "—"}</td>
                <td className="px-5 py-3 text-right font-mono text-xs text-muted-foreground">
                  {p.quantity} × {brlFull(p.unit_cost)}
                </td>
                <td className="px-5 py-3 text-right font-mono text-xs">{brlFull(p.quantity * p.unit_cost)}</td>
                <td className="px-5 py-3">
                  <select value={p.status} onChange={(e) => advance(p, e.target.value)} disabled={p.status === "recebido"}
                    data-testid={`purchase-status-${p.id}`} className="rounded border border-input bg-background px-2 py-1 text-xs disabled:opacity-60">
                    {STATUS.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
                  </select>
                </td>
                <td className="px-5 py-3">
                  <div className="flex justify-end gap-2">
                    {p.status !== "recebido" && (
                      <button onClick={() => receive(p)} data-testid={`purchase-receive-${p.id}`} title="Receber no estoque"
                        className="rounded border border-primary/40 p-1.5 text-primary transition-colors hover:bg-accent">
                        <PackageCheck size={14} />
                      </button>
                    )}
                    <button onClick={() => remove(p.id)} data-testid={`purchase-delete-${p.id}`}
                      className="text-muted-foreground transition-colors hover:text-destructive">
                      <Trash2 size={15} />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr><td colSpan={8} className="px-5 py-10 text-center text-xs text-muted-foreground">Nenhuma compra registrada</td></tr>
            )}
          </tbody>
        </table>
        {items.length > 0 && (
          <p className="border-t border-border px-5 py-3 text-xs text-muted-foreground">
            Em aberto: <span className="font-mono font-semibold text-foreground">{brlFull(totalAberto)}</span>
          </p>
        )}
      </div>

      <Modal open={open} onClose={() => setOpen(false)} title="Nova compra" onSubmit={create} testId="purchase-modal">
        <Field label="Descrição" span><input required value={f.form.description} onChange={f.set("description")} className={inputCls} data-testid="purchase-description-input" /></Field>
        <Field label="Fornecedor"><input required value={f.form.supplier} onChange={f.set("supplier")} className={inputCls} data-testid="purchase-supplier-input" /></Field>
        <Field label="Etapa">
          <select value={f.form.status} onChange={f.set("status")} className={inputCls} data-testid="purchase-status-select">
            {STATUS.filter((s) => s.id !== "recebido").map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
          </select>
        </Field>
        <Field label="Produto (entra no estoque)" span>
          <select value={f.form.product_id} onChange={f.set("product_id")} className={inputCls} data-testid="purchase-product-select">
            <option value="">Sem vínculo com produto</option>
            {products.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
        <Field label="Quantidade"><input type="number" step="0.01" value={f.form.quantity} onChange={f.set("quantity")} className={inputCls} data-testid="purchase-quantity-input" /></Field>
        <Field label="Custo unitário (R$)"><input type="number" step="0.01" value={f.form.unit_cost} onChange={f.set("unit_cost")} className={inputCls} data-testid="purchase-cost-input" /></Field>
        <Field label="Projeto (opcional)" span>
          <select value={f.form.project_id} onChange={f.set("project_id")} className={inputCls} data-testid="purchase-project-select">
            <option value="">Sem projeto</option>
            {projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
          </select>
        </Field>
      </Modal>
    </div>
  );
}
