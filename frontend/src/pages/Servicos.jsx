import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useState } from "react";
import { BriefcaseBusiness, Plus, Search, BadgeCheck, Filter } from "lucide-react";
import { toast } from "sonner";
import { http, brlFull, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls, useForm } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

export default function Servicos() {
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("todos");
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const f = useForm({ code: "", name: "", category: "Serviços", description: "", unit: "serviço", base_price: "", recurring: false, active: true, source: "manual" });

  const reload = async () => {
    try {
      const { data } = await http.get("/services");
      setItems(Array.isArray(data) ? data : []);
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível carregar os serviços."));
    }
  };

  useEffect(() => {
    let active = true;
    http.get("/services").then(({ data }) => {
      if (active) setItems(Array.isArray(data) ? data : []);
    }).catch((err) => {
      if (active) toast.error(apiError(err.response?.data?.error, "Não foi possível carregar os serviços."));
    });
    return () => { active = false; };
  }, []);

  const activeItems = useMemo(() => items.filter((item) => item.active !== false), [items]);
  const categories = useMemo(() => [...new Set(items.map((item) => item.category).filter(Boolean))].sort(), [items]);
  const filtered = useMemo(() => {
    const term = query.toLowerCase().trim();
    return items.filter((item) => (category === "todos" || item.category === category) && (!term || `${item.name} ${item.category} ${item.description || ""}`.toLowerCase().includes(term)));
  }, [items, category, query]);

  const openCreate = () => { setEditingId(null); f.reset(); setOpen(true); };
  const openEdit = (item) => {
    if(item.source==="atrstudio.com.br") return toast.error("Serviços oficiais da ATR Studio são somente leitura.");
    setEditingId(item.id);
    f.setForm({code:item.code||"",name:item.name||"",category:item.category||"Serviços",description:item.description||"",unit:item.unit||"serviço",base_price:String(item.base_price||""),recurring:Boolean(item.recurring),active:item.active!==false,source:item.source||"manual"});
    setOpen(true);
  };
  const save = async (event) => {
    event.preventDefault();
    const code = f.form.code || f.form.name.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    try {
      const payload={...f.form,code,base_price:Number(f.form.base_price)||0};
      if(editingId) await http.put(`/services/${editingId}`,payload); else await http.post("/services",payload);
      setOpen(false); setEditingId(null); f.reset(); await reload(); toast.success(editingId?"Serviço atualizado":"Serviço cadastrado");
    } catch (err) { toast.error(apiError(err.response?.data?.error, "Não foi possível salvar o serviço.")); }
  };
  const setActive = async (item, active) => { try { await http.put(`/services/${item.id}`,{active}); await reload(); toast.success(active?"Serviço reativado":"Serviço suspenso"); } catch(err){ toast.error(apiError(err.response?.data?.error,"Não foi possível alterar o serviço.")); } };

  const remove = async (id) => {
    try {
      await http.delete(`/services/${id}`);
      setItems((current) => current.filter((item) => item.id !== id));
      toast.success("Serviço removido");
    } catch (err) {
      toast.error(apiError(err.response?.data?.error, "Não foi possível remover o serviço."));
    }
  };

  return (
    <div className="rise space-y-6" data-testid="servicos-page">
      <PageHeader
        title="Serviços"
        subtitle="Serviços da empresa ativa, isolados dos cadastros de outras empresas."
        action={<button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="new-service-button"><Plus size={15} /> Novo serviço</button>}
      />
  <ModuleOverview cards={[["Serviços cadastrados",countRows(items)],["Ativos no catálogo",items.length?activeItems.length:null],["Categorias",items.length?categories.length:null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>


      <div className="grid gap-3 sm:grid-cols-3">
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Serviços ativos</p><p className="mt-2 font-display text-2xl font-bold">{activeItems.length}</p></div>
        <div className="rounded-xl border border-border bg-card p-4"><p className="text-xs text-muted-foreground">Recorrentes</p><p className="mt-2 font-display text-2xl font-bold">{activeItems.filter((item) => item.recurring).length}</p></div>
        <div className="rounded-xl border border-[#00C853]/25 bg-[#00C853]/5 p-4"><p className="flex items-center gap-1.5 text-xs text-muted-foreground"><BadgeCheck size={13} className="text-[#00C853]" /> Categorias</p><p className="mt-2 font-display text-2xl font-bold">{categories.length}</p><p className="mt-1 text-[11px] text-muted-foreground">Categorias dos serviços desta empresa</p></div>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3 md:flex-row md:items-center">
        <div className="relative flex-1 md:max-w-md"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar serviço, categoria ou descrição" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm" data-testid="services-search" /></div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><Filter size={14} /><select value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground" data-testid="services-category-filter"><option value="todos">Todas as categorias</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {filtered.map((item) => (
          <article key={item.id} className={`rounded-xl border border-border bg-card p-5 hover:-translate-y-0.5 hover:shadow-sm ${item.active===false?"opacity-60":""}`} data-testid={`service-card-${item.id}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-semibold uppercase tracking-[.08em] text-primary">{item.category}</p>{item.source === "atrstudio.com.br" && <span className="inline-flex items-center gap-1 rounded-full border border-[#00C853]/25 bg-[#00C853]/8 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.08em] text-[#00A844] dark:text-[#6EEB3B]"><BadgeCheck size={10} /> ATR oficial</span>}</div><h3 className="mt-2 text-base font-semibold">{item.name}</h3></div>
              <BriefcaseBusiness size={17} className="shrink-0 text-muted-foreground" />
            </div>
            <p className="mt-3 min-h-[58px] text-sm leading-relaxed text-muted-foreground">{item.description || "Sem descrição."}</p>
            {item.metadata?.deadline && <p className="mt-2 text-[11px] text-muted-foreground">Prazo / ciclo: <span className="font-medium text-foreground">{item.metadata.deadline}</span></p>}
            <div className="mt-4 flex items-end justify-between border-t border-border pt-3">
              <div><p className="font-mono text-sm font-semibold">{Number(item.base_price) > 0 ? brlFull(item.base_price) : "Sob consulta"}</p><p className="text-[11px] text-muted-foreground">{item.recurring ? "Recorrente" : "Pontual"} · {item.unit} · {item.active===false?"Suspenso":"Ativo"}</p></div>
              <RecordActions testIdPrefix={`service-${item.id}`} title={item.name} text={`${item.category} · ${Number(item.base_price)>0?brlFull(item.base_price):"Sob consulta"} · ${item.recurring?"Recorrente":"Pontual"}`} onEdit={item.source!=="atrstudio.com.br"?()=>openEdit(item):null} onSuspend={item.source!=="atrstudio.com.br"?()=>setActive(item,false):null} onResume={item.source!=="atrstudio.com.br"?()=>setActive(item,true):null} suspended={item.active===false} onDelete={item.source!=="atrstudio.com.br"?()=>remove(item.id):null} document={{type:"FICHA DE SERVIÇO",number:item.code||String(item.id).slice(0,8).toUpperCase(),title:item.name,subtitle:item.category,company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Categoria",value:item.category},{label:"Unidade",value:item.unit},{label:"Recorrência",value:item.recurring?"Recorrente":"Pontual"},{label:"Situação",value:item.active===false?"Suspenso":"Ativo"}],rows:[{description:item.name,quantity:1,unit:Number(item.base_price||0),total:Number(item.base_price||0)}],total:Number(item.base_price||0)||null,sections:[{title:"Descrição",content:item.description||"Sem descrição."}],responsible:user?.name||"Responsável"}}/>
            </div>
          </article>
        ))}
        {filtered.length === 0 && <div className="col-span-full rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">Nenhum serviço encontrado.</div>}
      </div>

      <Modal open={open} onClose={() => {setOpen(false);setEditingId(null)}} title={editingId?"Alterar serviço":"Novo serviço da empresa"} onSubmit={save} testId="service-modal">
        <Field label="Nome" span><input required value={f.form.name} onChange={f.set("name")} className={inputCls} data-testid="service-name" /></Field>
        <Field label="Categoria"><input value={f.form.category} onChange={f.set("category")} className={inputCls} data-testid="service-category" /></Field>
        <Field label="Unidade"><input value={f.form.unit} onChange={f.set("unit")} className={inputCls} data-testid="service-unit" /></Field>
        <Field label="Preço base"><input type="number" min="0" step="0.01" value={f.form.base_price} onChange={f.set("base_price")} className={inputCls} data-testid="service-price" /></Field>
        <Field label="Código interno"><input value={f.form.code} onChange={f.set("code")} className={inputCls} data-testid="service-code" /></Field>
        <Field label="Descrição" span><textarea rows="4" value={f.form.description} onChange={f.set("description")} className={inputCls} data-testid="service-description" /></Field>
        <div className="sm:col-span-2 flex items-center gap-2"><input id="service-recurring" type="checkbox" checked={f.form.recurring} onChange={(event) => f.setForm((state) => ({ ...state, recurring: event.target.checked }))} data-testid="service-recurring" /><label htmlFor="service-recurring" className="text-sm">Serviço recorrente</label></div>
      </Modal>
    </div>
  );
}
