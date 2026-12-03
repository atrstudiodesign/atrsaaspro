import { useCallback, useEffect, useRef, useState } from "react";
import { CalendarDays, Check, WalletCards } from "lucide-react";
import { toast } from "sonner";
import { http, brlFull, apiError } from "@/lib/api";
import { PageHeader, inputCls } from "@/components/ui-kit";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { MoneyBars } from "@/features/finance-overview/FinancePanels";
import { partitionFinance, receivableWindows, spToday } from "@/features/finance-overview/model.mjs";

const dateLabel=(date)=>date?new Date(date+"T12:00:00").toLocaleDateString("pt-BR"):"Sem vencimento";
export default function Cobranca(){
  const [items,setItems]=useState([]),[loadState,setLoadState]=useState("loading");
  const [working,setWorking]=useState(""),[query,setQuery]=useState(""),[windowFilter,setWindowFilter]=useState("all");
  const writeLock=useRef(false);
  const load=useCallback(async()=>{
    setLoadState("loading");
    try {
      const {data}=await http.get("/finance");
      if(!Array.isArray(data))throw new Error("Resposta não confirmada");
      setItems(data);setLoadState("ready");
    }catch(e){
      setItems([]);setLoadState("error");
      toast.error(apiError(e?.response?.data?.error,"Não foi possível carregar cobranças."));
    }
  },[]);
  useEffect(()=>{load();},[load]);
  const today=spToday();
  const term=query.trim().toLowerCase();
  const open=items.filter(x=>x.kind==="receber"&&x.status!=="pago"&&(!term||`${x.client||""} ${x.description||""}`.toLowerCase().includes(term)));
  const windows=receivableWindows(open,today);
  const undated=open.filter(x=>!x.due_date);
  const amounts=windows.map(([label,rows])=>[label,partitionFinance(rows,today).total]);
  const visible=(windowFilter==="all"?open:windowFilter==="undated"?undated:windows[Number(windowFilter)]?.[1]||[]).slice().sort((a,b)=>(a.due_date||"9999").localeCompare(b.due_date||"9999"));
  const mark=async x=>{
    if(writeLock.current)return;writeLock.current=true;setWorking(x.id);
    try{
      await http.put("/finance/"+x.id,{status:"pago"});
      await load();toast.success("Recebimento marcado como pago");
    }catch(e){toast.error(apiError(e?.response?.data?.error,"Não foi possível confirmar o recebimento."));}
    finally{setWorking("");writeLock.current=false;}
  };
  return <div className="rise space-y-6" data-testid="cobranca-page">
    <PageHeader title="Cobrança" subtitle="Acompanhe as contas a receber em aberto por faixa de vencimento."
      action={<button type="button" onClick={load} disabled={loadState==="loading"} className="rounded-md border border-border px-3 py-2 text-sm">Atualizar</button>}/>
    <ModuleOverview title="Painel de recebíveis" description="Somente cobranças ainda não pagas. Os cards refletem a busca; a faixa escolhida vale para a lista." loading={loadState==="loading"} actionLabel="Ver cobranças"
      cards={amounts.map(([label,amount],i)=>[label,loadState==="ready"?brlFull(amount):null,loadState==="ready"?windows[i][1].length+" cobrança(s)":null])}>
      <MoneyBars title="Valores por vencimento" subtitle="Valores em aberto até 30 dias à frente, além das contas vencidas." values={amounts} loading={loadState==="loading"} error={loadState==="error"}/>
    </ModuleOverview>
    <section id="module-details" tabIndex={-1} className="atr-module-details-anchor rounded-xl border border-border bg-card p-4 space-y-4" aria-label="Cobranças individuais">
      <div className="atr-finance-filters">
        <label className="text-xs font-semibold">Buscar cliente ou descrição<input className={inputCls} value={query} onChange={e=>setQuery(e.target.value)}/></label>
        <label className="text-xs font-semibold">Faixa de vencimento<select className={inputCls} value={windowFilter} onChange={e=>setWindowFilter(e.target.value)}><option value="all">Todas as cobranças em aberto</option>{windows.map(([label],i)=><option key={label} value={i}>{label}</option>)}<option value="undated">Sem vencimento</option></select></label>
      </div>
      {loadState==="loading"?<p role="status" className="text-sm text-muted-foreground">Carregando cobranças…</p>:loadState==="error"?<p role="alert" className="text-sm text-destructive">Não foi possível confirmar as cobranças.</p>:visible.length===0?<p className="py-5 text-sm text-muted-foreground">Nenhuma cobrança neste filtro.</p>:
      <ul className="grid gap-2 lg:grid-cols-2">{visible.map(x=>{
        const late=x.due_date&&x.due_date<today;
        return <li key={x.id} className="rounded-xl border border-border p-3 flex flex-wrap justify-between gap-2">
          <div className="min-w-0"><p className="text-sm font-semibold break-words">{x.description||"Cobrança"}</p><p className="mt-1 text-xs text-muted-foreground">{x.client||"Cliente não informado"}</p><p className={`mt-2 flex items-center gap-1 text-xs ${late?"text-destructive":"text-muted-foreground"}`}><CalendarDays size={13}/>{dateLabel(x.due_date)} · {late?"Vencida":"Em aberto"}</p></div>
          <div className="text-right"><strong className="inline-flex items-center gap-1 text-sm"><WalletCards size={14}/>{brlFull(x.amount)}</strong><button type="button" disabled={Boolean(working)} onClick={()=>mark(x)} className="mt-2 flex items-center gap-1 rounded-md border border-border px-2 py-1.5 text-xs disabled:opacity-60"><Check size={13}/>{working===x.id?"Confirmando…":"Marcar como paga"}</button></div>
        </li>;
      })}</ul>}
    </section>
  </div>;
}
