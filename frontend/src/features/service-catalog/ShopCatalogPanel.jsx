import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ShoppingBag, Plus, X } from "lucide-react";
import { apiError, brlFull, http } from "@/lib/api";
import { inputCls } from "@/components/ui-kit";
import { shopCatalogRows, shopSelectionsFromResponse } from "./shop-model.mjs";

export default function ShopCatalogPanel({ items, catalogState, writable }) {
  const [ids,setIds]=useState(null), [error,setError]=useState(""), [notice,setNotice]=useState("");
  const [busy,setBusy]=useState(false),[candidate,setCandidate]=useState(""),[pending,setPending]=useState(false);
  const mounted=useRef(false), lock=useRef(false), generation=useRef({value:0});
  const refresh=useCallback(async()=>{
    const seq=++generation.current.value;
    setBusy(true);setError("");
    try {
      const response=await http.get("/shop-catalog");
      if(mounted.current&&generation.current.value===seq)setIds(shopSelectionsFromResponse(response.data));
    } catch(e) {
      if(mounted.current&&generation.current.value===seq){setIds(null);setError(apiError(e.response?.data?.error,"Não foi possível confirmar as ofertas da loja."));}
    } finally {if(mounted.current&&generation.current.value===seq)setBusy(false);}
  },[]);
  useEffect(()=>{
    const guard=generation.current;
    mounted.current=true;void refresh();
    return ()=>{mounted.current=false;guard.value++;};
  },[refresh]);
  const groups=useMemo(()=>shopCatalogRows(items,ids||[]),[items,ids]);
  const ready=catalogState==="ready"&&ids!==null&&!busy;
  const save=async (serviceId, listed)=>{
    if(!ready||!writable||lock.current||!serviceId)return;
    if(listed&&!groups.candidates.some(x=>x.id===serviceId))return;
    lock.current=true;setError("");setNotice("");setPending(true);
    try {
      const response=await http.put(`/shop-catalog/${encodeURIComponent(serviceId)}`,{listed});
      if(response.data?.id!==serviceId||response.data?.listed!==listed) throw new Error("unconfirmed");
      if(!mounted.current)return;
      setIds(prev=>listed?[...new Set([...prev,serviceId])]:prev.filter(id=>id!==serviceId));
      setCandidate("");
      setNotice(listed?"Oferta incluída na seleção interna.":"Oferta retirada. O serviço segue no catálogo.");
    } catch(e) {
      if(mounted.current)setError(apiError(e.response?.data?.error,"Não foi possível confirmar a alteração. Atualize a seleção antes de tentar novamente."));
    } finally {lock.current=false;if(mounted.current)setPending(false);}
  };
  const button="inline-flex items-center justify-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold hover:border-primary/45 disabled:opacity-50";
  return <section aria-labelledby="atr-shop-catalog" className="rounded-xl border border-border bg-card p-4">
    <div className="flex items-start gap-3"><span className="rounded-lg bg-primary/10 p-2 text-primary"><ShoppingBag size={17}/></span>
      <div><h2 id="atr-shop-catalog" className="font-display font-semibold">Catálogo ATR Shop</h2>
        <p className="mt-1 text-xs text-muted-foreground">Prepare a seleção de ofertas desta empresa. A seleção é interna: não publica na vitrine, cria pedidos ou cobra clientes.</p></div>
    </div>
    {(busy||catalogState==="loading")&&<p role="status" className="mt-3 text-sm text-muted-foreground">Carregando seleção da loja…</p>}
    {error&&<div role="alert" className="mt-3 rounded-md border border-destructive/30 p-2 text-sm">{error} <button type="button" onClick={refresh} className="font-semibold underline" disabled={busy||pending}>Recarregar seleção</button></div>}
    {notice&&<p role="status" className="mt-3 text-sm text-primary">{notice}</p>}
    {ready&&<>
      <p className="mt-3 text-sm">{groups.available.length} selecionado(s) · {groups.paused.length} suspenso(s)</p>
      {writable&&groups.candidates.length>0&&<form className="my-3 flex flex-wrap gap-2" onSubmit={e=>{e.preventDefault();void save(candidate,true);}}>
        <select className={inputCls+" min-w-0 flex-1"} value={candidate} onChange={e=>setCandidate(e.target.value)} aria-label="Serviço para incluir na ATR Shop" disabled={pending}>
          <option value="">Selecione um serviço ativo</option>{groups.candidates.map(row=><option key={row.id} value={row.id}>{row.name}{row.category?` · ${row.category}`:""}</option>)}
        </select>
        <button type="submit" className={button+" bg-primary text-primary-foreground"} disabled={!candidate||pending}><Plus size={14}/> Incluir oferta</button>
      </form>}
      {!groups.available.length&&!groups.paused.length&&<p className="mt-3 text-sm text-muted-foreground">Nenhum serviço foi selecionado para a loja.</p>}
      <ul className="mt-2 divide-y divide-border">
        {[...groups.available,...groups.paused].map(row=><li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
          <div className="min-w-0"><p className="break-words text-sm font-semibold">{row.name}</p>
            <p className="text-xs text-muted-foreground">{row.active===true?(Number(row.base_price)>0?brlFull(row.base_price):"Sob consulta"):"Serviço suspenso · fora da seleção ativa"}{row.active===true&&(row.recurring?" · Recorrente":" · Pontual")}</p></div>
          {writable&&<button type="button" className={button} disabled={pending} aria-label={`Retirar oferta: ${row.name}`} onClick={()=>void save(row.id,false)}><X size={13}/> Retirar oferta</button>}
        </li>)}
      </ul>
    </>}
  </section>;
}
