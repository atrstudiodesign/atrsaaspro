import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Plus, Trash2, ArrowDownToLine, ArrowUpFromLine, Hammer, AlertTriangle } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";

const KINDS = [
  { id: "entrada", label: "Entrada", icon: ArrowDownToLine },
  { id: "saida", label: "Saída", icon: ArrowUpFromLine },
  { id: "aplicacao", label: "Aplicar no projeto", icon: Hammer },
];

export default function Estoque() {
  const [tab, setTab] = useState("produtos");
  const [products, setProducts] = useState([]);
  const [moves, setMoves] = useState([]);
  const [projects, setProjects] = useState([]);
  const [openProd, setOpenProd] = useState(false);
  const [openMove, setOpenMove] = useState(false);
  const p = useForm({ name: "", sku: "", category: "Geral", unit: "un", cost: "", price: "", stock: "", min_stock: "", supplier: "" });
  const m = useForm({ product_id: "", kind: "aplicacao", quantity: "", project_id: "", note: "" });

  const load = () => {
    http.get("/products").then(({ data }) => setProducts(data));
    http.get("/stock/moves").then(({ data }) => setMoves(data));
    http.get("/projects").then(({ data }) => setProjects(data));
  };
  useEffect(load, []);

  const createProduct = async (e) => {
    e.preventDefault();
    try {
      await http.post("/products", {
        ...p.form,
        cost: Number(p.form.cost) || 0,
        price: Number(p.form.price) || 0,
        stock: Number(p.form.stock) || 0,
        min_stock: Number(p.form.min_stock) || 0,
      });
      setOpenProd(false);
      p.reset();
      load();
      toast.success("Produto cadastrado");
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const createMove = async (e) => {
    e.preventDefault();
    try {
      const { data } = await http.post("/stock/moves", {
        ...m.form,
        quantity: Number(m.form.quantity) || 0,
        project_id: m.form.kind === "aplicacao" ? m.form.project_id : null,
      });
      setOpenMove(false);
      m.reset();
      load();
      toast.success(
        m.form.kind === "aplicacao"
          ? `Material aplicado — ${brlFull(data.cost_total)} lançados como custo do projeto`
          : "Movimento registrado"
      );
    } catch (err) {
      toast.error(apiError(err.response?.data?.detail));
    }
  };

  const remove = async (id) => {
    await http.delete(`/products/${id}`);
    load();
    toast.success("Produto removido");
  };

  const projName = (id) => projects.find((x) => x.id === id)?.name || "—";
  const valorEstoque = products.reduce((a, b) => a + (b.stock || 0) * (b.cost || 0), 0);
  const abaixoMinimo = products.filter((x) => (x.stock || 0) <= (x.min_stock || 0));
  const aplicado = moves.filter((x) => x.kind === "aplicacao").reduce((a, b) => a + (b.cost_total || 0), 0);

  return (
    <div data-testid="estoque-page" className="rise space-y-7">
      <PageHeader
        title="Estoque"
        subtitle="Material aplicado no projeto vira custo real e reduz a margem na hora."
        action={
          <div className="flex gap-2">
            <button onClick={() => setOpenMove(true)} data-testid="new-move-button"
              className="inline-flex items-center gap-2 rounded-md border border-border px-4 py-2 text-sm font-medium transition-colors hover:bg-secondary">
              <Hammer size={15} /> Movimento
            </button>
            <button onClick={() => setOpenProd(true)} data-testid="new-product-button"
              className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90">
              <Plus size={15} /> Produto
            </button>
          </div>
        }
      />

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[["Produtos", products.length, ""], ["Valor em estoque", brlFull(valorEstoque), ""],
          ["Aplicado em projetos", brlFull(aplicado), "text-primary"], ["Abaixo do mínimo", abaixoMinimo.length, abaixoMinimo.length ? "text-destructive" : ""]].map(([l, v, tone]) => (
          <div key={l} className="rounded-lg border border-border bg-card p-4" data-testid={`stock-kpi-${l.toLowerCase().replace(/[^a-z]/g, "-")}`}>
            <p className="text-xs text-muted-foreground">{l}</p>
            <p className={`mt-2 font-display text-lg font-bold tracking-tight ${tone}`}>{v}</p>
          </div>
        ))}
      </div>

      <div className="flex gap-1 border-b border-border">
        {[["produtos", "Produtos"], ["movimentos", `Movimentos (${moves.length})`]].map(([id, label]) => (
          <button key={id} onClick={() => setTab(id)} data-testid={`stock-tab-${id}`}
            className={`-mb-px border-b-2 px-4 py-2.5 text-sm transition-colors ${
              tab === id ? "border-primary font-medium text-foreground" : "border-transparent text-muted-foreground hover:text-foreground"
            }`}>
            {label}
          </button>
        ))}
      </div>

      {tab === "produtos" ? (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="products-table">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Produto</th>
                <th className="px-5 py-3 font-medium">SKU</th>
                <th className="px-5 py-3 font-medium">Categoria</th>
                <th className="px-5 py-3 text-right font-medium">Custo</th>
                <th className="px-5 py-3 text-right font-medium">Estoque</th>
                <th className="px-5 py-3 text-right font-medium">Mínimo</th>
                <th className="px-5 py-3" />
              </tr>
            </thead>
            <tbody>
              {products.map((x) => {
                const low = (x.stock || 0) <= (x.min_stock || 0);
                return (
                  <tr key={x.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                    <td className="px-5 py-3 font-medium">{x.name}</td>
                    <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{x.sku}</td>
                    <td className="px-5 py-3 text-muted-foreground">{x.category}</td>
                    <td className="px-5 py-3 text-right font-mono text-xs">{brlFull(x.cost)}</td>
                    <td className={`px-5 py-3 text-right font-mono text-xs ${low ? "font-semibold text-destructive" : ""}`}>
                      {x.stock} {x.unit}
                      {low && <AlertTriangle size={12} className="ml-1 inline" />}
                    </td>
                    <td className="px-5 py-3 text-right font-mono text-xs text-muted-foreground">{x.min_stock}</td>
                    <td className="px-5 py-3 text-right">
                      <button onClick={() => remove(x.id)} data-testid={`product-delete-${x.id}`}
                        className="text-muted-foreground transition-colors hover:text-destructive">
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {products.length === 0 && (
                <tr><td colSpan={7} className="px-5 py-10 text-center text-xs text-muted-foreground">Nenhum produto cadastrado</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border bg-card">
          <table className="w-full text-sm" data-testid="moves-table">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Produto</th>
                <th className="px-5 py-3 font-medium">Tipo</th>
                <th className="px-5 py-3 text-right font-medium">Qtd.</th>
                <th className="px-5 py-3 font-medium">Projeto</th>
                <th className="px-5 py-3 text-right font-medium">Custo lançado</th>
                <th className="px-5 py-3 font-medium">Data</th>
              </tr>
            </thead>
            <tbody>
              {moves.map((x) => (
                <tr key={x.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/50">
                  <td className="px-5 py-3 font-medium">{x.product_name}</td>
                  <td className="px-5 py-3">
                    <span className={`rounded border px-1.5 py-0.5 text-[11px] ${
                      x.kind === "aplicacao" ? "border-primary/40 text-primary" : "border-border text-muted-foreground"
                    }`}>{x.kind}</span>
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs">{x.quantity}</td>
                  <td className="px-5 py-3 text-muted-foreground">{x.project_id ? projName(x.project_id) : "—"}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs">
                    {x.kind === "aplicacao" ? brlFull(x.cost_total) : "—"}
                  </td>
                  <td className="px-5 py-3 font-mono text-xs text-muted-foreground">{x.created_at?.slice(0, 10)}</td>
                </tr>
              ))}
              {moves.length === 0 && (
                <tr><td colSpan={6} className="px-5 py-10 text-center text-xs text-muted-foreground">Nenhum movimento</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <Modal open={openProd} onClose={() => setOpenProd(false)} title="Novo produto" onSubmit={createProduct} testId="product-modal">
        <Field label="Nome" span><input required value={p.form.name} onChange={p.set("name")} className={inputCls} data-testid="product-name-input" /></Field>
        <Field label="SKU"><input value={p.form.sku} onChange={p.set("sku")} className={inputCls} data-testid="product-sku-input" /></Field>
        <Field label="Categoria"><input value={p.form.category} onChange={p.set("category")} className={inputCls} data-testid="product-category-input" /></Field>
        <Field label="Unidade"><input value={p.form.unit} onChange={p.set("unit")} className={inputCls} data-testid="product-unit-input" /></Field>
        <Field label="Custo unitário (R$)"><input type="number" step="0.01" value={p.form.cost} onChange={p.set("cost")} className={inputCls} data-testid="product-cost-input" /></Field>
        <Field label="Preço de venda (R$)"><input type="number" step="0.01" value={p.form.price} onChange={p.set("price")} className={inputCls} data-testid="product-price-input" /></Field>
        <Field label="Estoque inicial"><input type="number" value={p.form.stock} onChange={p.set("stock")} className={inputCls} data-testid="product-stock-input" /></Field>
        <Field label="Estoque mínimo"><input type="number" value={p.form.min_stock} onChange={p.set("min_stock")} className={inputCls} data-testid="product-min-input" /></Field>
        <Field label="Fornecedor" span><input value={p.form.supplier} onChange={p.set("supplier")} className={inputCls} data-testid="product-supplier-input" /></Field>
      </Modal>

      <Modal open={openMove} onClose={() => setOpenMove(false)} title="Movimento de estoque" onSubmit={createMove} testId="move-modal">
        <Field label="Produto" span>
          <select required value={m.form.product_id} onChange={m.set("product_id")} className={inputCls} data-testid="move-product-select">
            <option value="">Selecione…</option>
            {products.map((x) => <option key={x.id} value={x.id}>{x.name} ({x.stock} {x.unit})</option>)}
          </select>
        </Field>
        <Field label="Tipo">
          <select value={m.form.kind} onChange={m.set("kind")} className={inputCls} data-testid="move-kind-select">
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </Field>
        <Field label="Quantidade"><input required type="number" step="0.01" value={m.form.quantity} onChange={m.set("quantity")} className={inputCls} data-testid="move-quantity-input" /></Field>
        {m.form.kind === "aplicacao" && (
          <Field label="Projeto" span>
            <select required value={m.form.project_id} onChange={m.set("project_id")} className={inputCls} data-testid="move-project-select">
              <option value="">Selecione…</option>
              {projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}
            </select>
          </Field>
        )}
        <Field label="Observação" span><input value={m.form.note} onChange={m.set("note")} className={inputCls} data-testid="move-note-input" /></Field>
      </Modal>
    </div>
  );
}
