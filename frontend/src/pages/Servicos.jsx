import ShopOrdersPanel from "@/features/shop-orders/ShopOrdersPanel";
import ShopCatalogPanel from "@/features/service-catalog/ShopCatalogPanel";
import { Link } from "react-router-dom";
import { summarizeCatalog } from "@/features/service-catalog/model.mjs";
import "@/features/service-catalog/services.css";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useRef, useState } from "react";
import { BriefcaseBusiness, Plus, Search, BadgeCheck, Filter } from "lucide-react";
import { toast } from "sonner";
import { http, brlFull, apiError } from "@/lib/api";
import { Field, Modal, PageHeader, inputCls, useForm } from "@/components/ui-kit";
import RecordActions from "@/components/RecordActions";
import { useAuth } from "@/context/AuthContext";
import { documentIssuerFromUser } from "@/lib/documents";

export default function Servicos() {
  const { user } = useAuth();
  return <ServicosView key={user?.tenant_id} user={user}/>;
}

function ServicosView({user}) {
  const canReadClients=user?.is_super_admin||user?.effective_permissions?.["clients.read"]===true;
  const canCurate=Boolean(user?.is_super_admin||user?.effective_permissions?.["services.write"]===true);
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("todos");
  const [planFilter,setPlanFilter]=useState("active"),[source,setSource]=useState("loading");
  const seq=useRef({value:0});
  const canPropose=Boolean(user?.is_super_admin||user?.effective_permissions?.["crm.write"]===true);
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const f = useForm({ code: "", name: "", category: "Serviços", description: "", unit: "serviço", base_price: "", recurring: false, active: true, source: "manual" });

  const reload = async () => {
    const request=++seq.current.value;
    setItems([]);
    setSource("loading");
    try {
      const {data}=await http.get("/services");
      if(request!==seq.current.value)return;
      if(!Array.isArray(data))throw new Error("Catálogo não confirmado");
      setItems(data);setSource("ready");
    }catch(err){
      if(request!==seq.current.value)return;
      setItems([]);setSource("error");
      toast.error(apiError(err.response?.data?.error,"Não foi possível carregar os serviços."));
    }
  };
  useEffect(()=>{const guard=seq.current;reload();return()=>{guard.value++;};},[]);
  const summary=useMemo(()=>summarizeCatalog(items),[items]);
  const scope=useMemo(()=>{
    const term=query.toLowerCase().trim();
    return items.filter(x=>(category==="todos"||x.category===category)&&(!term||`${x.name} ${x.category} ${x.description||""}`.toLowerCase().includes(term)));
  },[items,category,query]);
  const categories=useMemo(()=>[...new Set(items.map(x=>x.category).filter(Boolean))].sort(),[items]);
  const filtered=scope.filter(x=>planFilter==="all"||planFilter==="suspended"&&x.active===false||x.active!==false&&(planFilter==="active"||planFilter==="recurring"&&x.recurring===true||planFilter==="one-off"&&x.recurring!==true));
  const scoped=useMemo(()=>summarizeCatalog(scope),[scope]);
  const leadValue=n=>source==="ready"?n:null;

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
    if(!window.confirm("Excluir este serviço do catálogo?"))return;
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
        title="Serviços e Pacotes"
        subtitle="Serviços da empresa ativa, isolados dos cadastros de outras empresas."
        action={<button type="button" onClick={openCreate} className="inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:opacity-90" data-testid="new-service-button"><Plus size={15} /> Novo serviço</button>}
      />
      <ModuleOverview title="Catálogo da empresa" loading={source==="loading"} actionLabel="Ver catálogo"
        description="Indicadores do catálogo conforme categoria e busca. O filtro de recorrência ou suspensão vale para os cartões."
        cards={[["Serviços ativos",leadValue(scoped.active)],["Recorrentes",leadValue(scoped.recurring)],["Sob consulta",leadValue(scoped.quote)],["Suspensos",leadValue(scoped.suspended)]]}>
        <div className="atr-service-overview" data-testid="service-catalog-overview">
          <section className="atr-ops-box" aria-label="Serviços por categoria"><h3>Serviços por categoria</h3><small>Participação entre os serviços ativos desta seleção.</small>
            {source==="loading"?<p>Carregando catálogo…</p>:source==="error"?<p>Dados do catálogo não confirmados.</p>:!scoped.active?<p>Nenhum serviço ativo neste filtro.</p>:<ul>{scoped.categories.map(([label,n])=><li key={label}><span>{label}</span><strong>{n}</strong><span className="atr-service-track" aria-hidden="true"><span style={{width:`${n/scoped.active*100}%`}}/></span></li>)}</ul>}
          </section>
          <section className="atr-ops-box"><h3>Elabore propostas a partir do catálogo</h3><small>Escolha um serviço ativo, selecione o cliente e confira o valor antes de salvar. Nada é enviado automaticamente.</small><small className="mt-2">{leadValue(summary.active)===null?"Catálogo não confirmado":`${summary.active} serviços ativos na empresa`}</small></section>
        </div>
      </ModuleOverview>
      {source==="error"&&<div role="alert" className="rounded-lg border border-amber-500/30 p-3 text-sm">Não foi possível confirmar o catálogo. <button type="button" onClick={reload} className="text-primary underline">Tentar novamente</button></div>}

      <ShopCatalogPanel items={items} catalogState={source} writable={canCurate}/>
      {canReadClients&&<ShopOrdersPanel writable={canCurate}/>}

      <div id="module-details" tabIndex={-1} aria-label="Filtros de serviços" className="atr-module-details-anchor flex flex-col gap-3 rounded-xl border border-border bg-card p-3 md:flex-row md:flex-wrap md:items-center">
        <div className="relative flex-1 md:max-w-md"><Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" /><input aria-label="Buscar serviço" value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Buscar serviço, categoria ou descrição" className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm" data-testid="services-search" /></div>
        <label className="flex items-center gap-2 text-xs text-muted-foreground"><Filter size={14} /><select aria-label="Categoria do serviço" value={category} onChange={(event) => setCategory(event.target.value)} className="h-9 rounded-md border border-input bg-background px-3 text-xs text-foreground" data-testid="services-category-filter"><option value="todos">Todas as categorias</option>{categories.map((item) => <option key={item} value={item}>{item}</option>)}</select></label>
        <select aria-label="Situação do catálogo" value={planFilter} onChange={e=>setPlanFilter(e.target.value)} className="h-9 rounded-md border border-border bg-background px-3 text-xs"><option value="active">Serviços ativos</option><option value="recurring">Recorrentes ativos</option><option value="one-off">Pontuais ativos</option><option value="suspended">Suspensos</option><option value="all">Todos os serviços</option></select>
      </div>

      <div className="atr-ops atr-service-grid">
        {filtered.map((item) => (
          <article key={item.id} className={`atr-ops-box ${item.active===false?"opacity-70":""}`} data-testid={`service-card-${item.id}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0"><div className="flex flex-wrap items-center gap-2"><p className="text-xs font-semibold uppercase tracking-[.08em] text-primary">{item.category}</p>{item.source === "atrstudio.com.br" && <span className="inline-flex items-center gap-1 rounded-full border border-[#00C853]/25 bg-[#00C853]/8 px-2 py-0.5 text-[9px] font-bold uppercase tracking-[.08em] text-[#00A844] dark:text-[#6EEB3B]"><BadgeCheck size={10} /> ATR oficial</span>}</div><h3 className="mt-2 text-base font-semibold">{item.name}</h3></div>
              <BriefcaseBusiness size={17} className="shrink-0 text-muted-foreground" />
            </div>
            <p className="mt-3 line-clamp-4 text-sm leading-relaxed text-muted-foreground">{item.description || "Sem descrição."}</p>
            {item.metadata?.deadline && <p className="mt-2 text-[11px] text-muted-foreground">Prazo / ciclo: <span className="font-medium text-foreground">{item.metadata.deadline}</span></p>}
            <div className="mt-4 flex flex-wrap items-end justify-between gap-2 border-t border-border pt-3">
              <div><p className="font-mono text-sm font-semibold">{Number(item.base_price) > 0 ? brlFull(item.base_price) : "Sob consulta"}</p><p className="text-[11px] text-muted-foreground">{item.recurring ? "Recorrente" : "Pontual"} · {item.unit} · {item.active===false?"Suspenso":"Ativo"}</p></div>
              <RecordActions testIdPrefix={`service-${item.id}`} title={item.name} text={`${item.category} · ${Number(item.base_price)>0?brlFull(item.base_price):"Sob consulta"} · ${item.recurring?"Recorrente":"Pontual"}`} onEdit={item.source!=="atrstudio.com.br"?()=>openEdit(item):null} onSuspend={item.source!=="atrstudio.com.br"?()=>setActive(item,false):null} onResume={item.source!=="atrstudio.com.br"?()=>setActive(item,true):null} suspended={item.active===false} onDelete={item.source!=="atrstudio.com.br"?()=>remove(item.id):null} document={{type:"FICHA DE SERVIÇO",number:item.code||String(item.id).slice(0,8).toUpperCase(),title:item.name,subtitle:item.category,company:user?.tenant_name||"ATR Studio",issuer:documentIssuerFromUser(user),recipient:[{label:"Categoria",value:item.category},{label:"Unidade",value:item.unit},{label:"Recorrência",value:item.recurring?"Recorrente":"Pontual"},{label:"Situação",value:item.active===false?"Suspenso":"Ativo"}],rows:[{description:item.name,quantity:1,unit:Number(item.base_price||0),total:Number(item.base_price||0)}],total:Number(item.base_price||0)||null,sections:[{title:"Descrição",content:item.description||"Sem descrição."}],responsible:user?.name||"Responsável"}}/>
            </div>
            {canPropose&&item.active!==false&&<Link to={`/app/propostas?catalog_service=${encodeURIComponent(item.id)}`} className="atr-ops-link mt-3" data-testid={`service-proposal-${item.id}`}>Elaborar proposta <Plus size={14} aria-hidden="true"/></Link>}
          </article>
        ))}
        {filtered.length === 0 && <div className="col-span-full rounded-xl border border-dashed border-border p-10 text-center text-muted-foreground">{source==="loading"?"Carregando serviços…":source==="error"?"Catálogo não confirmado.":"Nenhum serviço encontrado neste filtro."}</div>}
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
