import { useCallback, useEffect, useRef, useState } from "react";
import { ClipboardList, Plus, X } from "lucide-react";
import { http, apiError } from "@/lib/api";
import { inputCls } from "@/components/ui-kit";
import { draftLinePayload, onboardingProgress, onboardingSteps } from "./model.mjs";

const button="inline-flex items-center gap-1.5 rounded-md border border-border px-3 py-2 text-xs font-semibold hover:border-primary/40 disabled:opacity-50";
const newLine=()=>({key:crypto.randomUUID(),service_id:"",quantity:"1"});
const msg=(e,fallback)=>apiError(e?.response?.data?.error,fallback);

export default function ShopOrdersPanel({writable,initiallyExpanded=false,focusDraft=null}) {
 const [expanded,setExpanded]=useState(initiallyExpanded);
 return <section aria-labelledby="atr-shop-orders" className="rounded-xl border border-border bg-card p-4">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 id="atr-shop-orders" className="flex items-center gap-2 font-display font-semibold"><ClipboardList size={17} className="text-primary"/>Pedidos ATR Shop</h2>
    <p className="mt-1 text-xs text-muted-foreground">Organize rascunhos e a preparação interna. Não gera cobrança, chamado nem mensagem ao cliente.</p></div>
   <button type="button" className={button} aria-expanded={expanded} aria-controls="atr-shop-order-content" onClick={()=>setExpanded(x=>!x)}>{expanded?"Ocultar rascunhos":"Abrir rascunhos"}</button>
  </div>
  <div id="atr-shop-order-content">{expanded&&<OrderWorkspace writable={writable} focusDraft={focusDraft}/>}</div>
 </section>;
}

function OrderWorkspace({writable,focusDraft}) {
 const [orders,setOrders]=useState(null),[options,setOptions]=useState(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [notice,setNotice]=useState(""),[busy,setBusy]=useState(false),[client,setClient]=useState(""),[lines,setLines]=useState(()=>[newLine()]);
 const request=useRef(null),lock=useRef(false),mounted=useRef(false);
 const load=useCallback(async ()=>{
  setLoading(true);setError("");
  const [list,picks]=await Promise.allSettled([http.get("/shop-orders"),writable?http.get("/shop-orders/options"):Promise.resolve(null)]);
  if(!mounted.current)return;
  if(list.status==="fulfilled"&&Array.isArray(list.value.data?.orders))setOrders(list.value.data.orders);
  else {setOrders(null);setError(msg(list.reason,"Não foi possível confirmar os rascunhos."));}
  if(picks.status==="fulfilled"&&Array.isArray(picks.value?.data?.clients)&&Array.isArray(picks.value?.data?.offers))setOptions(picks.value.data);
  else if(writable){setOptions(null);if(list.status==="fulfilled")setError(msg(picks.reason,"Não foi possível confirmar a lista de clientes e ofertas."));}
  setLoading(false);
 },[writable]);
 useEffect(()=>{mounted.current=true;void load();return()=>{mounted.current=false;};},[load]);

 const save=async event=>{
  event.preventDefault();
  const items=draftLinePayload(lines);
  if(lock.current||!writable||!options||!client||!items)return;
  const fingerprint=JSON.stringify([client,items]);
  if(request.current?.fingerprint!==fingerprint)request.current={id:crypto.randomUUID(),fingerprint};
  lock.current=true;setBusy(true);setNotice("");setError("");
  try {
   const {data}=await http.post("/shop-orders",{id:request.current.id,client_id:client,items});
   if(data?.id!==request.current.id)throw new Error("not confirmed");
   if(mounted.current){setNotice("Rascunho salvo. Nenhuma cobrança foi criada.");request.current=null;setClient("");setLines([newLine()]);await load();}
  }catch(e){if(mounted.current)setError(msg(e,"O salvamento não foi confirmado. Ao tentar de novo com os mesmos itens, não será criado outro rascunho."));}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const update=async (order,step,checked)=>{
  if(lock.current||!writable)return;
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{
   const {data}=await http.put(`/shop-orders/${encodeURIComponent(order.id)}/onboarding`,{step,checked});
   if(data?.id!==order.id||data?.[`onboarding_${step}`]!==checked)throw new Error("not confirmed");
   if(mounted.current){
    setOrders(prev=>prev.map(row=>row.id===data.id?{...row,...data}:row));
    setNotice("Preparação atualizada.");
   }
  }catch(e){if(mounted.current)setError(msg(e,"Não foi possível confirmar a alteração."));}
  finally{lock.current=false;if(mounted.current)setBusy(false);}
 };
 const revise=(key,change)=>setLines(prev=>prev.map(x=>x.key===key?{...x,...change}:x));
 const ready=orders!==null&&!loading;
 const focused=ready&&focusDraft?orders.find(row=>row.id===focusDraft):null;
 const visible=ready?(focused?[focused,...orders.filter(row=>row.id!==focused.id)]:orders):[];
 const focusTarget=useRef(null);
 const focusedId=focused?.id;
 useEffect(()=>{
  if(focusedId&&focusTarget.current) focusTarget.current.focus();
 },[focusedId]);
 const picks=options?.offers||[];
 const canCreate=writable&&ready&&!!options?.clients?.length&&picks.length>0;
 return <div className="mt-4 space-y-3">
  {loading&&<p role="status" className="text-sm text-muted-foreground">Carregando rascunhos…</p>}
  {error&&<div role="alert" className="rounded-md border border-destructive/30 p-2 text-sm">{error} <button type="button" onClick={load} disabled={loading||busy} className="underline">Atualizar lista</button></div>}
  {notice&&<p role="status" className="text-sm text-primary">{notice}</p>}
  {writable&&ready&&options&&(!options.clients.length||!picks.length)&&<p className="rounded-md border border-border p-2 text-xs text-muted-foreground">Para criar um rascunho, selecione pelo menos uma oferta ativa no catálogo e tenha um cliente cadastrado nesta empresa.</p>}
  {canCreate&&!focused&&<form className="space-y-3 rounded-lg border border-border p-3" onSubmit={save}>
   <h3 className="font-semibold">Novo rascunho</h3>
   <label className="block text-xs">Cliente existente<select className={inputCls+" mt-1"} value={client} onChange={e=>setClient(e.target.value)} disabled={busy} required><option value="">Selecione um cliente</option>{options.clients.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
   {lines.map((line,index)=>{
     const chosenElsewhere=new Set(lines.filter(x=>x.key!==line.key).map(x=>x.service_id));
     return <div key={line.key} className="flex flex-wrap items-end gap-2">
       <label className="min-w-[170px] flex-1 text-xs">Oferta {index+1}<select className={inputCls+" mt-1"} value={line.service_id} onChange={e=>revise(line.key,{service_id:e.target.value})} disabled={busy} required><option value="">Selecione uma oferta</option>{picks.filter(x=>!chosenElsewhere.has(x.id)).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
       <label className="w-24 text-xs">Quantidade<input className={inputCls+" mt-1"} type="number" value={line.quantity} onChange={e=>revise(line.key,{quantity:e.target.value})} min="1" max="99" step="1" disabled={busy} required/></label>
       {lines.length>1&&<button type="button" className={button} disabled={busy} aria-label={`Retirar a linha ${index+1}`} onClick={()=>setLines(prev=>prev.filter(x=>x.key!==line.key))}><X size={14}/></button>}
     </div>;
   })}
   <div className="flex flex-wrap gap-2">
    {lines.length<Math.min(20,picks.length)&&<button type="button" className={button} disabled={busy} onClick={()=>setLines(prev=>[...prev,newLine()])}><Plus size={14}/> Adicionar item</button>}
    <button type="submit" className={button+" bg-primary text-primary-foreground"} disabled={busy||!client||!draftLinePayload(lines)}>Salvar rascunho</button>
   </div>
  </form>}
  {ready&&<>
    <p className="text-xs text-muted-foreground">Últimos 50 rascunhos desta empresa.</p>
    {orders.length===0&&<p className="text-sm text-muted-foreground">Nenhum rascunho cadastrado.</p>}
    {focusDraft&&!focused&&<p role="status" className="text-sm">Este rascunho não está entre os últimos 50 da empresa ativa.</p>}
    <div className="grid gap-2 lg:grid-cols-2">{visible.map(row=><article id={row.id===focusedId?"shop-preparacao":undefined} ref={row.id===focusedId?focusTarget:undefined} tabIndex={row.id===focusedId?-1:undefined} className="rounded-lg border border-border p-3" key={row.id}>
      <div className="flex flex-wrap justify-between gap-1"><h3 className="text-sm font-semibold">{row.clients?.name||"Cliente não disponível"}</h3><span className="rounded border border-border px-2 py-0.5 text-xs">Rascunho · {row.id.slice(0,8)}</span></div>
      <ul aria-label="Itens do rascunho" className="mt-2 space-y-1 text-xs text-muted-foreground">{(row.shop_order_draft_items||[]).map((item,i)=><li key={item.service_id||i}>{item.quantity} × {item.service_name}</li>)}</ul>
      <fieldset className="mt-2 border-t border-border pt-2"><legend className="pr-2 text-xs font-semibold">Preparação · {onboardingProgress(row)}/{onboardingSteps.length}</legend>
      <div className="flex flex-wrap gap-x-3 gap-y-2 text-xs">{onboardingSteps.map(([key,label])=><label className="flex items-center gap-1" key={key}><input type="checkbox" checked={row[`onboarding_${key}`]===true} disabled={!writable||busy} onChange={e=>void update(row,key,e.target.checked)}/>{label}</label>)}</div></fieldset>
    </article>)}</div>
  </>}
 </div>;
}
