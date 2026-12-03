import { useEffect, useMemo, useState } from "react";
import { Building2, Pencil, Plus } from "lucide-react";
import { http } from "@/lib/api";
import { displayRegion, portfolioPayload, portfolioRows } from "./model.mjs";

const fields=[["name","Nome",160,true],["services","Serviços realizados",400],["domain","Domínio",253],["logo_url","URL pública do logo (HTTPS, sem parâmetros)",500],
  ["city","Cidade",100],["region","Estado / região",100],["country","País (sigla)",2,true],["sort_order","Ordem",4,true]];
const input="block w-full min-w-0 rounded-lg border border-border bg-background p-2 text-sm";
const button="inline-flex min-h-9 items-center gap-2 rounded-lg border border-border px-3 py-2 text-sm font-semibold hover:bg-secondary disabled:opacity-50";
const green=button+" border-primary/40 bg-primary/10 text-primary";
const errorText=(error,fallback)=>error?.response?.data?.error||fallback;
const defaultRow={name:"",services:"",domain:"",logo_url:"",city:"",region:"",country:"BR",sort_order:0,notes:"",active:false,featured:false};

export default function ShopPortfolioPanel({ writable }) {
  const [page,setPage]=useState(null),[offset,setOffset]=useState(0),[attempt,setAttempt]=useState(0),[error,setError]=useState("");
  const [query,setQuery]=useState(""),[status,setStatus]=useState("all"),[editing,setEditing]=useState(null),[message,setMessage]=useState("");
  useEffect(()=>{
    let current=true;
    setPage(null);setError("");
    void http.get("/shop-portfolio",{params:{offset}}).then(({data})=>{
      if(!Array.isArray(data?.entries))throw new Error();
      if(current)setPage(data);
    }).catch(err=>{if(current)setError(errorText(err,"Não foi possível ler o portfólio."));});
    return()=>{current=false;};
  },[offset,attempt]);
  const rows=useMemo(()=>portfolioRows(page?.entries??[],query,status),[page,query,status]);
  const more=page?.more;
  const reload=()=>setAttempt(n=>n+1);
  return <section aria-labelledby="shop-portfolio-title" className="space-y-4">
    <header className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
      <div><h2 id="shop-portfolio-title" className="font-display text-lg font-semibold">Clientes do site</h2>
        <p className="mt-1 text-sm text-muted-foreground">Prepare as fichas do portfólio. Este cadastro não altera o CRM, a loja ou o site público.</p></div>
      <div className="flex flex-wrap gap-2"><button type="button" className={button} onClick={reload}>Atualizar</button>
        {writable&&<button type="button" className={green} disabled={!!editing} onClick={()=>setEditing({...defaultRow,draftId:crypto.randomUUID()})}><Plus size={16} aria-hidden="true"/>Nova ficha</button>}</div>
    </header>
    {!!message&&<p role="status" className="text-sm">{message}</p>}
    {editing&&writable&&<PortfolioForm key={editing.id||editing.draftId} row={editing} close={()=>setEditing(null)} saved={()=>{setEditing(null);setMessage("Ficha salva no portfólio interno.");reload();}}/>}
    {error&&<p role="alert" className="rounded-lg border border-border p-3 text-sm">{error}</p>}
    {!page&&!error&&<p role="status" className="text-sm">Carregando portfólio…</p>}
    {page&&<>
      <div className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-2">
        <label className="text-sm">Buscar nesta página<input className={input} value={query} onChange={e=>setQuery(e.target.value)} placeholder="Nome, serviço ou região"/></label>
        <label className="text-sm">Status<select className={input} value={status} onChange={e=>setStatus(e.target.value)}>
          <option value="all">Todas</option><option value="active">Ativas para seleção</option><option value="inactive">Inativas</option><option value="featured">Destaques</option></select></label>
      </div>
      {!rows.length&&<p className="rounded-xl border border-border bg-card p-4 text-sm">{page.entries.length?"Nenhuma ficha corresponde aos filtros.":offset?"Não há fichas nesta página.":"Nenhuma ficha cadastrada no portfólio."}</p>}
      <ul className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{rows.map(row=><li key={row.id} className="space-y-2 rounded-xl border border-border bg-card p-4">
        <div className="flex items-start gap-2"><Building2 size={18} className="mt-0.5 shrink-0 text-primary" aria-hidden="true"/><div className="min-w-0">
          <h3 className="break-words font-semibold">{row.name}</h3><p className="break-words text-xs text-muted-foreground">{displayRegion(row)}</p>
        </div></div>
        {row.services&&<p className="break-words text-sm">{row.services}</p>}
        {row.domain&&<p className="break-all text-xs text-muted-foreground">{row.domain}</p>}
        <p className="text-xs">{row.active?"Ativa para seleção":"Inativa"} · {row.featured?"Destaque · ":""}Ordem {row.sort_order}</p>
        {writable&&<button type="button" className={button} disabled={!!editing} onClick={()=>{setEditing(row);setMessage("");}} aria-label={`Editar ficha de ${row.name}`}><Pencil size={14} aria-hidden="true"/>Editar ficha</button>}
      </li>)}</ul>
      {(offset>0||more)&&<nav className="flex items-center gap-3" aria-label="Páginas do portfólio"><button type="button" className={button} disabled={!offset||!!editing} onClick={()=>setOffset(n=>n-50)}>Anterior</button>
        <span className="text-sm">Página {Math.floor(offset/50)+1}</span><button type="button" className={button} disabled={!more||!!editing} onClick={()=>setOffset(n=>n+50)}>Próxima</button></nav>}
    </>}
  </section>;
}

function PortfolioForm({ row, close, saved }) {
  const [active,setActive]=useState(row.active),[featured,setFeatured]=useState(row.featured),[saving,setSaving]=useState(false),[error,setError]=useState("");
  async function submit(event) {
    event.preventDefault();
    const values=Object.fromEntries(new FormData(event.currentTarget));
    setSaving(true);setError("");
    try {
      const payload=portfolioPayload(values,active,featured);
      if(row.id)await http.put(`/shop-portfolio/${row.id}`,{...payload,updated_at:row.updated_at});
      else await http.post("/shop-portfolio",{...payload,id:row.draftId});
      saved();
    } catch(cause) {setError(cause.response?errorText(cause,"Não foi possível salvar a ficha."):cause.message||"Não foi possível salvar a ficha.");}
    finally {setSaving(false);}
  }
  return <form aria-label={row.id?"Editar ficha do site":"Nova ficha do site"} onSubmit={submit} className="space-y-3 rounded-xl border border-border bg-card p-4">
    <h3 className="font-semibold">{row.id?"Editar ficha":"Nova ficha do site"}</h3>
    <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">{fields.map(([key,label,length,required],idx)=>
      <label key={key} className="text-sm">{label}<input className={input} name={key} defaultValue={row[key]??""} maxLength={length} required={required}
        inputMode={key==="sort_order"?"numeric":undefined} autoFocus={idx===0}/></label>)}
      <label className="text-sm sm:col-span-2 lg:col-span-3">Notas internas<textarea className={input} name="notes" rows={3} maxLength={2000} defaultValue={row.notes??""}/></label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={active} onChange={e=>setActive(e.target.checked)}/>Ativa para seleção</label>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={featured} onChange={e=>setFeatured(e.target.checked)}/>Destaque no portfólio</label>
    </fieldset>
    {error&&<p role="alert" className="text-sm">{error}</p>}
    <div className="flex gap-2"><button className={green} disabled={saving}>{saving?"Salvando…":"Salvar ficha"}</button><button type="button" className={button} disabled={saving} onClick={close}>Cancelar</button></div>
  </form>;
}
