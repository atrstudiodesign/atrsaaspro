import { ModuleOverview, countRows } from "@/features/module-overviews/ModuleOverview";
import { useEffect, useMemo, useRef, useState } from "react";
import { Bot, Plus, Send, Sparkles, MessageSquare, ShieldCheck, Target, Wallet, FolderKanban, Boxes, UserRound, Loader2, AlertTriangle } from "lucide-react";
import { toast } from "sonner";
import { http, requestError } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";

const QUICK = [
  { icon: AlertTriangle, label: "Centro de atenção", prompt: "Mostre o centro de atenção P0, P1 e P2 da empresa." },
  { icon: Sparkles, label: "Resumo executivo", prompt: "Faça um resumo executivo da empresa com os principais riscos e oportunidades." },
  { icon: Wallet, label: "Financeiro", prompt: "Analise financeiro, inadimplência, contas a receber e prioridades de cobrança." },
  { icon: Target, label: "Follow-up comercial", prompt: "Liste leads sem retorno, oportunidades abertas e follow-ups prioritários." },
  { icon: FolderKanban, label: "Projetos em risco", prompt: "Analise projetos, tarefas vencidas, margens e prazos que precisam de atenção." },
  { icon: Boxes, label: "Estoque & compras", prompt: "Mostre estoque crítico, itens para reposição e compras em aberto." },
  { icon: UserRound, label: "Cliente 360°", prompt: "Resuma o cliente " },
];

function Bubble({item}) {
  const mine=item.role==="user";
  return <div className={`flex ${mine?"justify-end":"justify-start"}`}><div className={`max-w-[88%] rounded-2xl px-4 py-3 text-sm leading-6 sm:max-w-[78%] ${mine?"bg-primary text-primary-foreground":"border border-border bg-card text-foreground"}`}><div className="whitespace-pre-wrap">{item.content}</div>{item.created_at&&<div className={`mt-2 text-[9px] ${mine?"text-primary-foreground/65":"text-muted-foreground"}`}>{new Date(item.created_at).toLocaleString("pt-BR")}</div>}</div></div>
}

export default function AssistenteIA(){
 const {user}=useAuth();
 const [threads,setThreads]=useState([]),[threadId,setThreadId]=useState(""),[messages,setMessages]=useState([]),[input,setInput]=useState(""),[sending,setSending]=useState(false),[loading,setLoading]=useState(true),[briefing,setBriefing]=useState(null);
 const endRef=useRef(null);
 const active=useMemo(()=>threads.find(x=>x.id===threadId)||null,[threads,threadId]);

 const loadThreads=async(selectFirst=false)=>{try{const {data}=await http.get("/ai/threads");const rows=Array.isArray(data)?data:[];setThreads(rows);if(selectFirst&&!threadId&&rows[0])setThreadId(rows[0].id)}catch(e){toast.error(requestError(e,"Não foi possível carregar as conversas."))}finally{setLoading(false)}};
 const loadMessages=async(id)=>{if(!id){setMessages([]);return;}try{const {data}=await http.get(`/ai/threads/${id}/messages`);setMessages(Array.isArray(data)?data:[])}catch(e){toast.error(requestError(e,"Não foi possível carregar a conversa."))}};
 // Initial thread load is intentionally mounted once; refreshes are explicit after sends.\n // eslint-disable-next-line react-hooks/exhaustive-deps\n useEffect(()=>{loadThreads(true)},[]);
 useEffect(()=>{loadMessages(threadId)},[threadId]);
 useEffect(()=>{let activeBriefing=true;http.get("/ai/briefing").then(r=>{if(activeBriefing)setBriefing(r.data||null)}).catch(()=>{});return()=>{activeBriefing=false}},[]);
 useEffect(()=>{endRef.current?.scrollIntoView({behavior:"smooth"})},[messages,sending]);

 const newThread=()=>{setThreadId("");setMessages([]);setInput("")};
 const send=async(custom)=>{
   const text=String(custom??input).trim();if(!text||sending)return;
   setSending(true);setInput("");
   const optimistic={id:"local-"+Date.now(),role:"user",content:text,created_at:new Date().toISOString()};
   setMessages(prev=>[...prev,optimistic]);
   try{
     const {data}=await http.post("/ai/chat",{thread_id:threadId||null,message:text});
     if(data?.thread_id&&!threadId)setThreadId(data.thread_id);
     if(data?.message)setMessages(prev=>[...prev.filter(x=>x.id!==optimistic.id),optimistic,data.message]);
     await loadThreads(false);
     http.get("/ai/briefing").then(r=>setBriefing(r.data||null)).catch(()=>{});
   }catch(e){
     setMessages(prev=>prev.filter(x=>x.id!==optimistic.id));
     toast.error(requestError(e,"Não foi possível consultar o Assistente IA."));
   }finally{setSending(false)}
 };

 return <div className="rise space-y-5">
   <PageHeader title="Assistente Inteligente" subtitle={`Contexto isolado de ${user?.tenant_name||"sua empresa"} · CRM, operação e financeiro conforme suas permissões.`} />
  <ModuleOverview loading={loading} cards={[["Conversas",countRows(threads)],["Sessão atual",active?"Em andamento":null],["Resumo da empresa",briefing?"Disponível":null]]}/>
  <div id="module-details" className="atr-module-details-anchor" tabIndex={-1} aria-label="Detalhes do módulo"/>

   {briefing?.attention&&<section className="rounded-xl border border-border bg-card p-4">
     <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
       <div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-primary">Centro de atenção</p><p className="mt-1 text-xs text-muted-foreground">Prioridades operacionais calculadas apenas com os módulos que seu usuário pode consultar.</p></div>
       <button onClick={()=>send("Mostre o centro de atenção P0, P1 e P2 da empresa.")} className="rounded-md border border-border px-3 py-2 text-xs font-semibold hover:bg-secondary">Abrir análise</button>
     </div>
     <div className="mt-3 grid grid-cols-3 gap-2">
       {[["P0",briefing.attention.counts?.P0||0,"text-destructive"],["P1",briefing.attention.counts?.P1||0,"text-amber-500"],["P2",briefing.attention.counts?.P2||0,"text-primary"]].map(([p,n,t])=><div key={p} className="rounded-lg border border-border bg-background p-3"><p className={`text-[10px] font-bold ${t}`}>{p}</p><p className="mt-1 font-display text-xl font-bold">{n}</p></div>)}
     </div>
     {briefing.attention.items?.length>0&&<div className="mt-3 grid gap-2 md:grid-cols-2">{briefing.attention.items.slice(0,4).map((item,i)=><div key={item.entity_id||i} className="rounded-lg border border-border bg-background p-3"><div className="flex items-start gap-2"><span className={`rounded px-1.5 py-0.5 text-[9px] font-bold ${item.priority==="P0"?"bg-destructive/10 text-destructive":item.priority==="P1"?"bg-amber-500/10 text-amber-500":"bg-primary/10 text-primary"}`}>{item.priority}</span><div className="min-w-0"><p className="truncate text-xs font-semibold">{item.title}</p><p className="mt-1 text-[10px] leading-4 text-muted-foreground">{item.detail}</p></div></div></div>)}</div>}
   </section>}
   <div className="grid min-h-[calc(100vh-210px)] overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[280px_minmax(0,1fr)]">
     <aside className="border-b border-border bg-background/55 lg:border-b-0 lg:border-r">
       <div className="flex items-center justify-between border-b border-border p-3"><div><p className="text-xs font-semibold">Conversas</p><p className="text-[10px] text-muted-foreground">Privadas por usuário e empresa</p></div><button onClick={newThread} className="flex h-8 w-8 items-center justify-center rounded-md border border-border hover:border-primary/35 hover:text-primary"><Plus size={15}/></button></div>
       <div className="max-h-[220px] overflow-y-auto p-2 lg:max-h-[calc(100vh-290px)]">{loading?<p className="p-4 text-xs text-muted-foreground">Carregando…</p>:threads.map(t=><button key={t.id} onClick={()=>setThreadId(t.id)} className={`mb-1 flex w-full items-start gap-2 rounded-lg p-3 text-left ${threadId===t.id?"bg-primary/10 text-primary":"hover:bg-secondary"}`}><MessageSquare size={14} className="mt-0.5 shrink-0"/><div className="min-w-0"><p className="truncate text-xs font-semibold">{t.title}</p><p className="mt-1 text-[9px] text-muted-foreground">{new Date(t.updated_at||t.created_at).toLocaleString("pt-BR")}</p></div></button>)}{!loading&&!threads.length&&<p className="p-4 text-xs text-muted-foreground">Inicie sua primeira conversa.</p>}</div>
     </aside>

     <section className="flex min-h-[620px] min-w-0 flex-col">
       <div className="flex items-center justify-between border-b border-border px-4 py-3"><div className="flex min-w-0 items-center gap-3"><span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary"><Bot size={18}/></span><div className="min-w-0"><p className="truncate text-sm font-semibold">{active?.title||"Nova conversa"}</p><p className="truncate text-[10px] text-muted-foreground">Ações respeitam tenant, assinatura e permissões do usuário</p></div></div><span className="hidden items-center gap-1 rounded-full border border-primary/25 bg-primary/5 px-2.5 py-1 text-[9px] font-semibold text-primary sm:inline-flex"><ShieldCheck size={11}/> Isolamento ativo</span></div>

       {!messages.length&&!sending?<div className="flex flex-1 flex-col items-center justify-center p-5 text-center"><span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary"><Sparkles size={24}/></span><h2 className="mt-4 font-display text-xl font-bold">Central de IA da operação</h2><p className="mt-2 max-w-xl text-sm text-muted-foreground">Consulte seus dados, identifique pendências, analise clientes e execute ações assistidas sem sair do SaaS.</p><div className="mt-6 grid w-full max-w-3xl gap-2 sm:grid-cols-2 xl:grid-cols-3">{QUICK.map(({icon:Icon,label,prompt})=><button key={label} onClick={()=>label==="Cliente 360°"?setInput(prompt):send(prompt)} className="flex items-center gap-3 rounded-lg border border-border bg-background p-3 text-left hover:border-primary/30 hover:bg-primary/5"><Icon size={15} className="text-primary"/><span className="text-xs font-semibold">{label}</span></button>)}</div><div className="mt-5 max-w-3xl rounded-lg border border-border bg-background/60 p-3 text-left text-[11px] leading-5 text-muted-foreground"><strong className="text-foreground">Ações diretas:</strong><br/>/criar tarefa Título | Responsável | AAAA-MM-DD | horas<br/>/gerar proposta Cliente | Título | Valor | AAAA-MM-DD<br/>/criar lead Nome | Empresa | Email | Telefone | Origem<br/>/criar cobrança Cliente | Descrição | Valor | AAAA-MM-DD | Categoria<br/>/registrar despesa Descrição | Valor | AAAA-MM-DD | Categoria<br/>/criar projeto Nome | Cliente | Orçamento | AAAA-MM-DD | AAAA-MM-DD</div></div>:
       <div className="flex-1 space-y-4 overflow-y-auto p-4 sm:p-5">{messages.map(m=><Bubble key={m.id} item={m}/>)}{sending&&<div className="flex justify-start"><div className="flex items-center gap-2 rounded-2xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground"><Loader2 size={14} className="animate-spin"/> Analisando dados da empresa…</div></div>}<div ref={endRef}/></div>}

       <form onSubmit={e=>{e.preventDefault();send()}} className="border-t border-border bg-background/75 p-3 sm:p-4"><div className="flex items-end gap-2 rounded-xl border border-border bg-card p-2 focus-within:border-primary/35"><textarea value={input} onChange={e=>setInput(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&!e.shiftKey){e.preventDefault();send()}}} rows={2} placeholder="Pergunte sobre CRM, projetos, financeiro, clientes, estoque… ou execute um comando." className="max-h-32 min-h-[52px] flex-1 resize-none bg-transparent px-2 py-2 text-sm outline-none"/><button type="submit" disabled={!input.trim()||sending} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground disabled:opacity-40"><Send size={16}/></button></div><p className="mt-2 text-[9px] text-muted-foreground">O assistente só consulta módulos permitidos para seu usuário. Ações realizadas ficam registradas em auditoria.</p></form>
     </section>
   </div>
 </div>
}
