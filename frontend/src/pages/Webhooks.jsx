import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { useEffect,useMemo,useRef,useState } from "react";
import { RefreshCw,Search,Copy,RotateCcw,Trash2,ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { http,apiError } from "@/lib/api";
import { FUNCTIONS_BASE } from "@/lib/runtimeConfig";
import { PageHeader,inputCls } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import {canRetryWebhook,displayDate,selectWebhooks,webhookState} from "@/features/billing-ops/model";

const tones={ok:"bg-primary/10 text-primary",danger:"bg-destructive/10 text-destructive",wait:"bg-amber-500/10 text-amber-700 dark:text-amber-400",neutral:"bg-secondary text-muted-foreground"};
export default function Webhooks(){
 const {user}=useAuth();
 const [items,setItems]=useState([]),[query,setQuery]=useState(""),[provider,setProvider]=useState(""),[status,setStatus]=useState("");
 const [state,setState]=useState("loading"),[limit,setLimit]=useState(12),[working,setWorking]=useState("");
 const lock=useRef(false);
 const load=async()=>{
  setState("loading");
  try{const {data}=await http.get("/growth/webhooks");if(!Array.isArray(data))throw new Error();setItems(data);setState("ready");}
  catch(_){setItems([]);setState("error");}
 };
 useEffect(()=>{load()},[]);
 const ready=state==="ready",pending=state==="loading";
 const mpEndpoint=user?.tenant_id?`${FUNCTIONS_BASE}/webhook-receiver?provider=mercado_pago&tenant=${encodeURIComponent(user.tenant_id)}`:"";
 const list=useMemo(()=>selectWebhooks(items,{query,provider,status}),[items,query,provider,status]);
 const providers=[...new Set(items.map(x=>x.provider).filter(Boolean))].sort();
 const copy=async()=>{try{await navigator.clipboard.writeText(mpEndpoint);toast.success("Endpoint copiado");}catch(_){toast.error("Não foi possível copiar.");}};
 const perform=async(id,run)=>{
  if(lock.current)return;lock.current=true;setWorking(id);
  try{await run();}
  catch(e){toast.error(apiError(e.response?.data?.error,"Não foi possível concluir a ação."));}
  finally{lock.current=false;setWorking("");}
 };
 const retry=x=>{
  if(!canRetryWebhook(x)||!window.confirm("Recolocar este evento na fila de processamento? Isso não confirma uma nova entrega."))return;
  return perform(x.id,async()=>{await http.post(`/growth/webhooks/${x.id}/retry`,{});toast.success("Evento recolocado na fila. A entrega ainda não foi confirmada.");await load();});
 };
 const remove=x=>{
  if(!window.confirm("Excluir apenas este log de webhook? O registro de origem não será removido."))return;
  return perform(x.id,async()=>{await http.delete(`/growth/webhooks/${x.id}`);setItems(s=>s.filter(y=>y.id!==x.id));toast.success("Log excluído.");});
 };
 const cards=[
  ["Eventos recentes",items.length],
  ["Na fila ou em processamento",items.filter(x=>["pending","processing"].includes(x.status)).length],
  ["Processados",items.filter(x=>x.status==="processed").length],
  ["Falharam ou foram rejeitados",items.filter(x=>["failed","rejected"].includes(x.status)).length],
 ].map(([label,value])=>[label,ready?value:null]);
 return <div className="rise space-y-5" data-testid="webhooks-console">
  <PageHeader title="Webhooks" subtitle="Acompanhe o recebimento e o processamento de eventos da empresa ativa." action={<button onClick={load} disabled={pending||Boolean(working)} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-sm font-semibold"><RefreshCw size={14} className={pending?"animate-spin":""}/>Atualizar</button>}/>
  <ModuleOverview loading={pending} cards={cards}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>
  <details className="rounded-xl border border-border bg-card p-4">
   <summary className="cursor-pointer text-sm font-semibold"><ShieldCheck size={15} className="mr-2 inline text-primary"/>Endpoint do Mercado Pago</summary>
   <p className="mt-2 text-xs text-muted-foreground">Use nas configurações do provedor. A assinatura é validada antes de aceitar o evento.</p>
   <div className="mt-2 flex flex-wrap gap-2"><code className="min-w-0 flex-1 break-all rounded border border-border bg-background p-2 text-[10px]">{mpEndpoint||"Empresa indisponível"}</code><button onClick={copy} disabled={!mpEndpoint} className="inline-flex items-center gap-2 rounded-md border border-border px-3 py-2 text-xs font-semibold"><Copy size={13}/>Copiar</button></div>
  </details>
  <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-label="Histórico de webhooks">
   <header><h2 className="font-display font-semibold">Histórico de eventos</h2><p className="text-xs text-muted-foreground">Últimos eventos retornados pelo sistema. Sem payload ou assinatura na tela.</p></header>
   <div className="flex flex-wrap gap-2">
    <div className="relative min-w-[180px] flex-1"><Search size={14} className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-muted-foreground"/><input aria-label="Buscar evento" value={query} onChange={e=>{setQuery(e.target.value);setLimit(12);}} placeholder="Evento ou ID externo" className={`${inputCls} pl-8`}/></div>
    <select aria-label="Provedor" value={provider} onChange={e=>{setProvider(e.target.value);setLimit(12);}} className={`${inputCls} !w-auto`}><option value="">Todos os provedores</option>{providers.map(p=><option key={p}>{p}</option>)}</select>
    <select aria-label="Status do webhook" value={status} onChange={e=>{setStatus(e.target.value);setLimit(12);}} className={`${inputCls} !w-auto`}><option value="">Todos os status</option>{["pending","received","processing","processed","failed","rejected"].map(x=><option value={x} key={x}>{webhookState(x)[0]}</option>)}</select>
   </div>
   {pending&&<p role="status" className="text-xs text-muted-foreground">Consultando eventos…</p>}
   {state==="error"&&<p role="alert" className="text-sm text-destructive">O histórico não carregou. Confirme suas permissões ou clique em Atualizar.</p>}
   {ready&&!list.length&&<p className="rounded border border-dashed border-border p-4 text-sm text-muted-foreground">{items.length?"Nenhum evento corresponde a esses filtros.":"Nenhum evento registrado na empresa ativa."}</p>}
   {ready&&list.slice(0,limit).map(x=>{
     const [label,tone]=webhookState(x.status);
     return <article key={x.id} className="grid min-w-0 gap-2 rounded-lg border border-border bg-background/55 p-3 md:grid-cols-[minmax(0,1fr)_auto]">
      <div className="min-w-0"><p className="break-words text-sm font-semibold">{x.event_key||"Evento sem identificação"}</p><p className="break-all text-xs text-muted-foreground">{x.provider||"Provedor não informado"} · {displayDate(x.received_at)}{x.external_id?` · ID ${x.external_id}`:""}</p></div>
      <div className="flex flex-wrap items-center gap-2"><span className={`rounded-full px-2 py-1 text-[10px] font-semibold ${tones[tone]}`}>{label}</span><span className="text-xs text-muted-foreground">Tentativas: {x.attempts??"—"}</span>
      {canRetryWebhook(x)&&<button type="button" disabled={Boolean(working)} onClick={()=>retry(x)} aria-label="Reenfileirar evento" className="rounded-md border border-border p-2 text-muted-foreground"><RotateCcw size={13}/></button>}
      <button type="button" disabled={Boolean(working)} onClick={()=>remove(x)} aria-label="Excluir log" className="rounded-md border border-destructive/30 p-2 text-destructive"><Trash2 size={13}/></button></div>
     </article>
   })}
   {ready&&list.length>limit&&<button type="button" onClick={()=>setLimit(n=>n+12)} className="rounded-md border border-border px-3 py-2 text-xs font-semibold">Mostrar mais eventos ({list.length-limit})</button>}
  </section>
 </div>;
}
