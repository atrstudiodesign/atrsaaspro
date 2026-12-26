import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import Balcao from "@/components/Balcao";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import {
  Plus, ArrowDownToLine, ArrowUpFromLine, Hammer, AlertTriangle,
  Search, Boxes, PackageCheck, CircleDollarSign, ClipboardList,
} from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";
import { NicheFieldGroup, useNicheFields } from "@/components/NicheFields";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const KINDS = [
  { id: "entrada", label: "Entrada", icon: ArrowDownToLine },
  { id: "saida", label: "Saída", icon: ArrowUpFromLine },
  { id: "aplicacao", label: "Aplicar no projeto", icon: Hammer },
];

const kindLabel = (value) => KINDS.find((item) => item.id === value)?.label || value;
const fmtDate = (value) => value ? new Date(value).toLocaleDateString("pt-BR") : "—";

function Kpi({ icon: Icon, label, value, detail, tone = "" }) {
  return (
    <div className="atr-module-kpi rounded-xl border border-border bg-card p-4">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-xs font-medium text-muted-foreground">{label}</p><p className={`mt-2 font-display text-xl font-bold tracking-tight ${tone}`}>{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{detail}</p></div>
        <div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/15 bg-primary/5 text-primary"><Icon size={16} /></div>
      </div>
    </div>
  );
}

export default function Estoque() {
  const { user } = useAuth();
  const [tab, setTab] = useState("produtos");
  const [products, setProducts] = useState([]);
  const [moves, setMoves] = useState([]);
  const [projects, setProjects] = useState([]);
  const [query, setQuery] = useState("");
  const [openProd, setOpenProd] = useState(false);
  const [openMove, setOpenMove] = useState(false);
  const [editingProductId, setEditingProductId] = useState(null);
  const { fields: productFields, nicheName } = useNicheFields("product_fields");
  const p = useForm({ name: "", sku: "", category: "Geral", unit: "un", cost: "", price: "", stock: "", min_stock: "", supplier: "", niche_data: {} });
  const m = useForm({ product_id: "", kind: "aplicacao", quantity: "", project_id: "", note: "" });

  const load = async () => {
    try {
      const [productsRes, movesRes, projectsRes] = await Promise.all([http.get("/products"), http.get("/stock/moves"), http.get("/projects")]);
      setProducts(Array.isArray(productsRes.data) ? productsRes.data : []);
      setMoves(Array.isArray(movesRes.data) ? movesRes.data : []);
      setProjects(Array.isArray(projectsRes.data) ? projectsRes.data : []);
    } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar o estoque.")); }
  };

  useEffect(() => { load(); }, []);
  const setNicheValue = (key, value) => p.setForm((state) => ({ ...state, niche_data: { ...(state.niche_data || {}), [key]: value } }));

  const openProductCreate = () => { setEditingProductId(null); p.reset(); setOpenProd(true); };
  const openProductEdit = (item) => { setEditingProductId(item.id); p.setForm({name:item.name||"",sku:item.sku||"",category:item.category||"Geral",unit:item.unit||"un",cost:String(item.cost||""),price:String(item.price||""),stock:String(item.stock||""),min_stock:String(item.min_stock||""),supplier:item.supplier||"",niche_data:item.niche_data||{}}); setOpenProd(true); };
  const saveProduct = async (e) => {
    e.preventDefault();
    try {
      const payload={...p.form,cost:Number(p.form.cost)||0,price:Number(p.form.price)||0,stock:Number(p.form.stock)||0,min_stock:Number(p.form.min_stock)||0};
      if(editingProductId) await http.put(`/products/${editingProductId}`,payload); else await http.post("/products",payload);
      setOpenProd(false); setEditingProductId(null); p.reset(); await load(); toast.success(editingProductId?"Produto atualizado":"Produto cadastrado");
    } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível salvar o produto.")); }
  };

  const createMove = async (e) => {
    e.preventDefault();
    const moveKind = m.form.kind;
    try {
      const { data } = await http.post("/stock/moves", { ...m.form, quantity: Number(m.form.quantity) || 0, project_id: moveKind === "aplicacao" ? m.form.project_id : null });
      setOpenMove(false); m.reset(); await load();
      toast.success(moveKind === "aplicacao" ? `Material aplicado — ${brlFull(data?.cost_total || 0)} lançados como custo do projeto` : "Movimento registrado");
    } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível registrar o movimento.")); }
  };

  const remove = async (id) => {
    try { await http.delete(`/products/${id}`); setProducts((current) => current.filter((item) => item.id !== id)); toast.success("Produto removido"); }
    catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover o produto.")); }
  };

  const projectName = (id) => projects.find((item) => item.id === id)?.name || "—";
  const inventoryValue = products.reduce((sum, item) => sum + Number(item.stock || 0) * Number(item.cost || 0), 0);
  const lowStock = products.filter((item) => Number(item.stock || 0) <= Number(item.min_stock || 0));
  const applied = moves.filter((item) => item.kind === "aplicacao").reduce((sum, item) => sum + Number(item.cost_total || 0), 0);
  const totalUnits = products.reduce((sum, item) => sum + Number(item.stock || 0), 0);

  const filteredProducts = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return products;
    return products.filter((item) => `${item.name} ${item.sku || ""} ${item.category || ""} ${item.supplier || ""} ${Object.values(item.niche_data || {}).join(" ")}`.toLowerCase().includes(term));
  }, [products, query]);
  const filteredMoves = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return moves;
    return moves.filter((item) => `${item.product_name || ""} ${kindLabel(item.kind)} ${item.note || ""}`.toLowerCase().includes(term));
  }, [moves, query]);

  return (
    <div data-testid="estoque-page" className="rise space-y-6"><Balcao/>
      <PageHeader title="Estoque" subtitle="Controle materiais, reposição e aplicação em projetos com impacto direto na margem." action={<div className="flex flex-wrap gap-2"><button onClick={() => setOpenMove(true)} data-testid="new-move-button" className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-secondary"><Hammer size={15} /> Movimento</button><button onClick={openProductCreate} data-testid="new-product-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={15} /> Produto</button></div>} />
  <ModuleOverview cards={[["Produtos",countRows(products)],["Precisam de reposição",products.length?lowStock.length:null],["Movimentações",countRows(moves)]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>


      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Kpi icon={Boxes} label="Itens cadastrados" value={products.length} detail={`${totalUnits.toLocaleString("pt-BR")} unidades em saldo`} /><Kpi icon={CircleDollarSign} label="Valor em estoque" value={brlFull(inventoryValue)} detail="Saldo calculado pelo custo" /><Kpi icon={Hammer} label="Aplicado em projetos" value={brlFull(applied)} detail="Custo real apropriado em projetos" /><Kpi icon={AlertTriangle} label="Reposição necessária" value={lowStock.length} detail="Itens no mínimo ou abaixo" tone={lowStock.length ? "text-destructive" : ""} /></div>

      {lowStock.length > 0 && <div className="flex items-start gap-3 rounded-xl border border-amber-500/25 bg-amber-500/5 px-4 py-3" data-testid="stock-low-alert"><AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-600 dark:text-amber-400" /><div><p className="text-sm font-semibold">Reposição recomendada</p><p className="mt-0.5 text-xs text-muted-foreground">{lowStock.slice(0, 4).map((item) => item.name).join(", ")}{lowStock.length > 4 ? ` e mais ${lowStock.length - 4}` : ""} estão no estoque mínimo ou abaixo.</p></div></div>}

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative w-full sm:max-w-sm"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar produto, SKU, fornecedor ou dados do nicho..." data-testid="stock-search" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10" /></div>
        <div className="flex rounded-md border border-border bg-background p-0.5">{[["produtos", PackageCheck, "Produtos"], ["movimentos", ClipboardList, `Movimentos (${moves.length})`]].map(([id, Icon, label]) => <button key={id} onClick={() => setTab(id)} data-testid={`stock-tab-${id}`} className={`flex h-8 items-center gap-1.5 rounded px-3 text-xs font-medium ${tab === id ? "bg-secondary text-foreground" : "text-muted-foreground hover:text-foreground"}`}><Icon size={14} /> {label}</button>)}</div>
      </div>

      {tab === "produtos" ? (
        <div className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[900px] text-sm" data-testid="products-table"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><th className="px-5 py-3 font-semibold">Produto</th><th className="px-5 py-3 font-semibold">Categoria</th><th className="px-5 py-3 font-semibold">Fornecedor</th><th className="px-5 py-3 text-right font-semibold">Custo</th><th className="px-5 py-3 text-right font-semibold">Saldo</th><th className="px-5 py-3 text-right font-semibold">Valor</th><th className="px-5 py-3 font-semibold">Situação</th><th className="px-5 py-3" /></tr></thead><tbody>
          {filteredProducts.map((item) => { const low = Number(item.stock || 0) <= Number(item.min_stock || 0); return <tr key={item.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30"><td className="px-5 py-3.5"><p className="font-medium">{item.name}</p><p className="mt-0.5 font-mono text-[10px] text-muted-foreground">{item.sku || "Sem SKU"}</p>{productFields.slice(0,1).map((field) => item.niche_data?.[field.key] ? <p key={field.key} className="mt-1 text-[10px] text-muted-foreground">{field.label}: {item.niche_data[field.key]}</p> : null)}</td><td className="px-5 py-3.5 text-muted-foreground">{item.category}</td><td className="px-5 py-3.5 text-muted-foreground">{item.supplier || "—"}</td><td className="px-5 py-3.5 text-right font-mono text-xs">{brlFull(item.cost)}</td><td className={`px-5 py-3.5 text-right font-mono text-xs ${low ? "font-semibold text-destructive" : ""}`}>{item.stock} {item.unit}</td><td className="px-5 py-3.5 text-right font-mono text-xs">{brlFull(Number(item.stock || 0) * Number(item.cost || 0))}</td><td className="px-5 py-3.5"><span className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[10px] font-semibold ${low ? "border-destructive/25 bg-destructive/5 text-destructive" : "border-emerald-500/25 bg-emerald-500/5 text-emerald-600 dark:text-emerald-400"}`}>{low && <AlertTriangle size={10} />}{low ? "Repor" : "Normal"}</span></td><td className="px-5 py-3.5 text-right"><RecordActions testIdPrefix={`product-${item.id}`} title={item.name} text={`${item.sku||"Sem SKU"} · saldo ${item.stock} ${item.unit} · custo ${brlFull(item.cost)}`} onEdit={()=>openProductEdit(item)} onDelete={()=>remove(item.id)} document={{type:"FICHA DE ESTOQUE",number:item.sku||String(item.id).slice(0,8).toUpperCase(),title:item.name,subtitle:item.category||"Estoque",company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"SKU",value:item.sku||"Não informado"},{label:"Fornecedor",value:item.supplier||"Não informado"},{label:"Saldo",value:`${item.stock} ${item.unit}`},{label:"Estoque mínimo",value:`${item.min_stock||0} ${item.unit}`}],rows:[{description:"Valor em estoque",quantity:Number(item.stock||0),unit:Number(item.cost||0),total:Number(item.stock||0)*Number(item.cost||0)}],total:Number(item.stock||0)*Number(item.cost||0),notes:`Preço de venda: ${brlFull(item.price||0)}`,responsible:user?.name||"Responsável"}}/></td></tr>; })}
          {filteredProducts.length === 0 && <tr><td colSpan={8} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhum produto encontrado.</td></tr>}
        </tbody></table></div>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[820px] text-sm" data-testid="moves-table"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><th className="px-5 py-3 font-semibold">Produto</th><th className="px-5 py-3 font-semibold">Movimento</th><th className="px-5 py-3 text-right font-semibold">Quantidade</th><th className="px-5 py-3 font-semibold">Projeto</th><th className="px-5 py-3 text-right font-semibold">Custo apropriado</th><th className="px-5 py-3 font-semibold">Data</th></tr></thead><tbody>
          {filteredMoves.map((item) => <tr key={item.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30"><td className="px-5 py-3.5 font-medium">{item.product_name}</td><td className="px-5 py-3.5"><span className={`rounded-md border px-2 py-1 text-[10px] font-semibold ${item.kind === "aplicacao" ? "border-primary/25 bg-primary/5 text-primary" : "border-border bg-secondary/30 text-muted-foreground"}`}>{kindLabel(item.kind)}</span></td><td className="px-5 py-3.5 text-right font-mono text-xs">{item.quantity}</td><td className="px-5 py-3.5 text-muted-foreground">{item.project_id ? projectName(item.project_id) : "—"}</td><td className="px-5 py-3.5 text-right font-mono text-xs">{item.kind === "aplicacao" ? brlFull(item.cost_total) : "—"}</td><td className="px-5 py-3.5 font-mono text-[11px] text-muted-foreground">{fmtDate(item.created_at)}</td></tr>)}
          {filteredMoves.length === 0 && <tr><td colSpan={6} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhum movimento encontrado.</td></tr>}
        </tbody></table></div>
      )}

      <Modal open={openProd} onClose={() => {setOpenProd(false);setEditingProductId(null)}} title={editingProductId?"Alterar produto":"Novo produto"} onSubmit={saveProduct} testId="product-modal">
        <Field label="Nome" span><input required value={p.form.name} onChange={p.set("name")} className={inputCls} data-testid="product-name-input" /></Field>
        <Field label="SKU"><input value={p.form.sku} onChange={p.set("sku")} className={inputCls} data-testid="product-sku-input" /></Field>
        <Field label="Categoria"><input value={p.form.category} onChange={p.set("category")} className={inputCls} data-testid="product-category-input" /></Field>
        <Field label="Unidade"><input value={p.form.unit} onChange={p.set("unit")} className={inputCls} data-testid="product-unit-input" /></Field>
        <Field label="Custo unitário (R$)"><input type="number" min="0" step="0.01" value={p.form.cost} onChange={p.set("cost")} className={inputCls} data-testid="product-cost-input" /></Field>
        <Field label="Preço de venda (R$)"><input type="number" min="0" step="0.01" value={p.form.price} onChange={p.set("price")} className={inputCls} data-testid="product-price-input" /></Field>
        <Field label="Estoque inicial"><input type="number" min="0" step="0.01" value={p.form.stock} onChange={p.set("stock")} className={inputCls} data-testid="product-stock-input" /></Field>
        <Field label="Estoque mínimo"><input type="number" min="0" step="0.01" value={p.form.min_stock} onChange={p.set("min_stock")} className={inputCls} data-testid="product-min-input" /></Field>
        <Field label="Fornecedor" span><input value={p.form.supplier} onChange={p.set("supplier")} className={inputCls} data-testid="product-supplier-input" /></Field>
        <NicheFieldGroup fields={productFields} nicheName={nicheName} values={p.form.niche_data} onChange={setNicheValue} prefix="product-niche" />
      </Modal>

      <Modal open={openMove} onClose={() => setOpenMove(false)} title="Movimento de estoque" onSubmit={createMove} testId="move-modal">
        <Field label="Produto" span><select required value={m.form.product_id} onChange={m.set("product_id")} className={inputCls} data-testid="move-product-select"><option value="">Selecione…</option>{products.map((item) => <option key={item.id} value={item.id}>{item.name} ({item.stock} {item.unit})</option>)}</select></Field>
        <Field label="Tipo"><select value={m.form.kind} onChange={m.set("kind")} className={inputCls} data-testid="move-kind-select">{KINDS.map((kind) => <option key={kind.id} value={kind.id}>{kind.label}</option>)}</select></Field>
        <Field label="Quantidade"><input required type="number" min="0.01" step="0.01" value={m.form.quantity} onChange={m.set("quantity")} className={inputCls} data-testid="move-quantity-input" /></Field>
        {m.form.kind === "aplicacao" && <Field label="Projeto" span><select required value={m.form.project_id} onChange={m.set("project_id")} className={inputCls} data-testid="move-project-select"><option value="">Selecione…</option>{projects.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></Field>}
        <Field label="Observação" span><input value={m.form.note} onChange={m.set("note")} className={inputCls} data-testid="move-note-input" /></Field>
      </Modal>
    </div>
  );
}
