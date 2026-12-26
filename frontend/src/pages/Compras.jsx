import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Plus, PackageCheck, Search, ShoppingCart, FileSearch, Send, PackageOpen } from "lucide-react";
import { http, brlFull, apiError } from "@/lib/api";
import { Modal, Field, inputCls, PageHeader, useForm } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

const STATUS = [
  { id: "necessidade", label: "Necessidade" },
  { id: "cotacao", label: "Cotação" },
  { id: "pedido", label: "Pedido" },
  { id: "recebido", label: "Recebido" },
];

function Kpi({ icon: Icon, label, value, detail, tone = "" }) {
  return <div className="atr-module-kpi rounded-xl border border-border bg-card p-4"><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-medium text-muted-foreground">{label}</p><p className={`mt-2 font-display text-xl font-bold tracking-tight ${tone}`}>{value}</p><p className="mt-1 text-[11px] text-muted-foreground">{detail}</p></div><div className="flex h-9 w-9 items-center justify-center rounded-lg border border-primary/15 bg-primary/5 text-primary"><Icon size={16} /></div></div></div>;
}

export default function Compras() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [products, setProducts] = useState([]);
  const [projects, setProjects] = useState([]);
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [editingId, setEditingId] = useState(null);
  const f = useForm({ description: "", supplier: "", product_id: "", quantity: "1", unit_cost: "", status: "necessidade", project_id: "" });

  const load = async () => {
    try {
      const [purchasesRes, productsRes, projectsRes] = await Promise.all([http.get("/purchases"), http.get("/products"), http.get("/projects")]);
      setItems(Array.isArray(purchasesRes.data) ? purchasesRes.data : []);
      setProducts(Array.isArray(productsRes.data) ? productsRes.data : []);
      setProjects(Array.isArray(projectsRes.data) ? projectsRes.data : []);
    } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível carregar as compras.")); }
  };

  useEffect(() => { load(); }, []);
  const name = (list, id) => list.find((x) => x.id === id)?.name || "—";
  const filtered = useMemo(() => { const term = query.trim().toLowerCase(); if (!term) return items; return items.filter((x) => `${x.description} ${x.supplier} ${name(products, x.product_id)} ${name(projects, x.project_id)}`.toLowerCase().includes(term)); }, [items, products, projects, query]);
  const openValue = items.filter((x) => x.status !== "recebido").reduce((sum, x) => sum + Number(x.quantity || 0) * Number(x.unit_cost || 0), 0);
  const quoteCount = items.filter((x) => x.status === "cotacao").length;
  const orderCount = items.filter((x) => x.status === "pedido").length;
  const receivedCount = items.filter((x) => x.status === "recebido").length;

  const openCreate = () => { setEditingId(null); f.reset(); setOpen(true); };
  const openEdit = (item) => {
    if(item.status==="recebido") return toast.error("Compra recebida não pode ser alterada.");
    setEditingId(item.id);
    f.setForm({description:item.description||"",supplier:item.supplier||"",product_id:item.product_id||"",quantity:String(item.quantity||1),unit_cost:String(item.unit_cost||""),status:item.status||"necessidade",project_id:item.project_id||""});
    setOpen(true);
  };
  const save = async (e) => { e.preventDefault(); try { const payload={ ...f.form, quantity:Number(f.form.quantity)||0, unit_cost:Number(f.form.unit_cost)||0, product_id:f.form.product_id||null, project_id:f.form.project_id||null }; if(editingId) await http.put(`/purchases/${editingId}`, payload); else await http.post("/purchases", payload); setOpen(false); setEditingId(null); f.reset(); await load(); toast.success(editingId?"Compra atualizada":"Compra registrada"); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível salvar a compra.")); } };
  const advance = async (purchase, status) => { try { await http.put(`/purchases/${purchase.id}`, { status }); setItems((current) => current.map((x) => x.id === purchase.id ? { ...x, status } : x)); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível atualizar a compra.")); } };
  const receive = async (purchase) => { try { const { data } = await http.post(`/purchases/${purchase.id}/receive`); toast.success(`Recebido: estoque atualizado e conta a pagar de ${brlFull(data.total)} gerada`); await load(); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível receber a compra.")); } };
  const remove = async (id) => { try { await http.delete(`/purchases/${id}`); setItems((current) => current.filter((x) => x.id !== id)); toast.success("Compra removida"); } catch (err) { toast.error(apiError(err.response?.data?.detail || err.response?.data?.error, "Não foi possível remover a compra.")); } };

  return <div data-testid="compras-page" className="rise space-y-6">
    <PageHeader title="Compras" subtitle="Da necessidade ao recebimento, com impacto automático em estoque e financeiro." action={<button onClick={openCreate} data-testid="new-purchase-button" className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90"><Plus size={15} /> Nova compra</button>} />
  <ModuleOverview cards={[["Compras cadastradas",countRows(items)],["Resultados da busca",items.length?filtered.length:null],["Produtos disponíveis no cadastro",countRows(products)]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>


    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
      <Kpi icon={ShoppingCart} label="Em aberto" value={brlFull(openValue)} detail={`${items.filter((x) => x.status !== "recebido").length} processos ativos`} />
      <Kpi icon={FileSearch} label="Em cotação" value={quoteCount} detail="Aguardando comparação" />
      <Kpi icon={Send} label="Pedidos emitidos" value={orderCount} detail="Aguardando recebimento" />
      <Kpi icon={PackageOpen} label="Recebidos" value={receivedCount} detail="Integrados ao estoque" tone="text-emerald-600 dark:text-emerald-400" />
    </div>

    <div className="rounded-xl border border-border bg-card p-3"><div className="relative max-w-sm"><Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Buscar compra, fornecedor ou projeto..." data-testid="purchases-search" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/10" /></div></div>

    <div className="overflow-x-auto rounded-xl border border-border bg-card"><table className="w-full min-w-[980px] text-sm" data-testid="purchases-table"><thead><tr className="border-b border-border bg-secondary/30 text-left text-[11px] uppercase tracking-[0.06em] text-muted-foreground"><th className="px-5 py-3 font-semibold">Compra</th><th className="px-5 py-3 font-semibold">Fornecedor</th><th className="px-5 py-3 font-semibold">Produto / projeto</th><th className="px-5 py-3 text-right font-semibold">Qtd × custo</th><th className="px-5 py-3 text-right font-semibold">Total</th><th className="px-5 py-3 font-semibold">Etapa</th><th className="px-5 py-3" /></tr></thead><tbody>
      {filtered.map((purchase) => <tr key={purchase.id} className="border-b border-border/60 last:border-0 hover:bg-secondary/30"><td className="px-5 py-3.5 font-medium">{purchase.description}</td><td className="px-5 py-3.5 text-muted-foreground">{purchase.supplier}</td><td className="px-5 py-3.5"><p className="text-xs">{purchase.product_id ? name(products, purchase.product_id) : "Sem produto"}</p><p className="mt-0.5 text-[11px] text-muted-foreground">{purchase.project_id ? name(projects, purchase.project_id) : "Sem projeto"}</p></td><td className="px-5 py-3.5 text-right font-mono text-xs text-muted-foreground">{purchase.quantity} × {brlFull(purchase.unit_cost)}</td><td className="px-5 py-3.5 text-right font-mono text-xs font-semibold">{brlFull(Number(purchase.quantity || 0) * Number(purchase.unit_cost || 0))}</td><td className="px-5 py-3.5"><select value={purchase.status} onChange={(e) => advance(purchase, e.target.value)} disabled={purchase.status === "recebido"} data-testid={`purchase-status-${purchase.id}`} className="h-8 rounded-md border border-input bg-background px-2 text-xs disabled:opacity-60">{purchase.status === "recebido" ? <option value="recebido">Recebido</option> : STATUS.filter((s) => s.id !== "recebido").map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></td><td className="px-5 py-3.5"><div className="flex justify-end gap-2">{purchase.status !== "recebido" && <button onClick={() => receive(purchase)} data-testid={`purchase-receive-${purchase.id}`} title="Receber no estoque e gerar financeiro" className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/30 text-primary hover:bg-primary/5"><PackageCheck size={14} /></button>}<RecordActions testIdPrefix={`purchase-${purchase.id}`} title={purchase.description} text={`${purchase.supplier} · ${brlFull(Number(purchase.quantity||0)*Number(purchase.unit_cost||0))} · ${purchase.status}`} onEdit={purchase.status!=="recebido"?()=>openEdit(purchase):null} onDelete={purchase.status!=="recebido"?()=>remove(purchase.id):null} document={{type:"COMPRA",number:String(purchase.id).slice(0,8).toUpperCase(),title:purchase.description,subtitle:purchase.supplier,company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Fornecedor",value:purchase.supplier},{label:"Produto",value:purchase.product_id?name(products,purchase.product_id):"Sem produto"},{label:"Projeto",value:purchase.project_id?name(projects,purchase.project_id):"Sem projeto"},{label:"Status",value:purchase.status}],rows:[{description:purchase.description,quantity:Number(purchase.quantity||0),unit:Number(purchase.unit_cost||0),total:Number(purchase.quantity||0)*Number(purchase.unit_cost||0)}],total:Number(purchase.quantity||0)*Number(purchase.unit_cost||0),responsible:user?.name||"Responsável"}}/></div></td></tr>)}
      {filtered.length === 0 && <tr><td colSpan={7} className="px-5 py-12 text-center text-sm text-muted-foreground">Nenhuma compra encontrada.</td></tr>}
    </tbody></table></div>

    <Modal open={open} onClose={() => {setOpen(false);setEditingId(null)}} title={editingId?"Alterar compra":"Nova compra"} onSubmit={save} testId="purchase-modal"><Field label="Descrição" span><input required value={f.form.description} onChange={f.set("description")} className={inputCls} data-testid="purchase-description-input" /></Field><Field label="Fornecedor"><input required value={f.form.supplier} onChange={f.set("supplier")} className={inputCls} data-testid="purchase-supplier-input" /></Field><Field label="Etapa"><select value={f.form.status} onChange={f.set("status")} className={inputCls} data-testid="purchase-status-select">{STATUS.filter((s) => s.id !== "recebido").map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}</select></Field><Field label="Produto" span><select value={f.form.product_id} onChange={f.set("product_id")} className={inputCls} data-testid="purchase-product-select"><option value="">Sem vínculo com produto</option>{products.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field><Field label="Quantidade"><input type="number" min="0.01" step="0.01" value={f.form.quantity} onChange={f.set("quantity")} className={inputCls} data-testid="purchase-quantity-input" /></Field><Field label="Custo unitário (R$)"><input type="number" min="0" step="0.01" value={f.form.unit_cost} onChange={f.set("unit_cost")} className={inputCls} data-testid="purchase-cost-input" /></Field><Field label="Projeto" span><select value={f.form.project_id} onChange={f.set("project_id")} className={inputCls} data-testid="purchase-project-select"><option value="">Sem projeto</option>{projects.map((x) => <option key={x.id} value={x.id}>{x.name}</option>)}</select></Field></Modal>
  </div>;
}
