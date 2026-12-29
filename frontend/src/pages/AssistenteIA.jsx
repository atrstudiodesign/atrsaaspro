import { useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, ArrowRight, Bot, Boxes, FolderKanban, Loader2, MessageSquare, Plus, RefreshCw, Send, Sparkles, Target, UserRound, Wallet } from "lucide-react";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { attentionCounts, briefDate, replaceOptimistic } from "@/features/assistant/model.mjs";
import { http, requestError } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import {engajarAccess} from "@/features/engajar/access.mjs";
import MrAtrCall from "./MrAtrCall";

const QUICK=[
 {icon:AlertTriangle,label:"Centro de atenção",tip:"Prioridades e pendências da empresa",prompt:"Mostre o centro de atenção P0, P1 e P2 da empresa."},
 {icon:Sparkles,label:"Resumo executivo",tip:"Resumo dos riscos e oportunidades",prompt:"Faça um resumo executivo da empresa com os principais riscos e oportunidades."},
 {icon:Wallet,label:"Financeiro",tip:"Recebíveis, atrasos e cobranças",prompt:"Analise financeiro, inadimplência, contas a receber e prioridades de cobrança."},
 {icon:Target,label:"Follow-up comercial",tip:"Leads e oportunidades em aberto",prompt:"Liste leads sem retorno, oportunidades abertas e follow-ups prioritários."},
 {icon:FolderKanban,label:"Projetos em risco",tip:"Prazos, margens e tarefas vencidas",prompt:"Analise projetos, tarefas vencidas, margens e prazos que precisam de atenção."},
 {icon:Boxes,label:"Estoque e compras",tip:"Reposição e pedidos em aberto",prompt:"Mostre estoque crítico, itens para reposição e compras em aberto."},
 {icon:UserRound,label:"Cliente 360°",tip:"Complete com o nome do cliente",prompt:"Resuma o cliente "},
];
const COMMANDS=[
 "/criar tarefa Título | Responsável | AAAA-MM-DD | horas",
 "/gerar proposta Cliente | Título | Valor | AAAA-MM-DD",
 "/criar lead Nome | Empresa | Email | Telefone | Origem",
 "/criar cobrança Cliente | Descrição | Valor | AAAA-MM-DD | Categoria",
 "/registrar despesa Descrição | Valor | AAAA-MM-DD | Categoria",
 "/criar projeto Nome | Cliente | Orçamento | AAAA-MM-DD | AAAA-MM-DD",
];
const ctl="inline-flex min-h-9 items-center gap-2 rounded-md border border-border px-3 text-xs font-semibold disabled:opacity-50";
function Bubble({item}){
 const mine=item.role==="user";
 return <li className={"flex min-w-0 "+(mine?"justify-end":"justify-start")}><div className={"min-w-0 max-w-[90%] rounded-xl px-3 py-2.5 text-sm leading-6 sm:px-4 "+(mine?"bg-primary text-primary-foreground":"border border-border bg-card text-foreground")}>
  <p className="text-[10px] font-semibold opacity-75">{mine?"Você":"Assistente"}</p><p className="whitespace-pre-wrap break-words">{item.content}</p>
  {briefDate(item.created_at)&&<time className="mt-1 block text-[10px] opacity-70">{briefDate(item.created_at)}</time>}
 </div></li>;
}

function StandardAssistenteIA(){
 const {user}=useAuth();
 const [useGemini,setUseGemini]=useState(false);
 const [threads,setThreads]=useState([]),[threadId,setThreadId]=useState(""),[messages,setMessages]=useState([]),[input,setInput]=useState("");
 const [historyState,setHistoryState]=useState("loading"),[messageState,setMessageState]=useState("idle"),[briefingState,setBriefingState]=useState("loading");
 const [briefing,setBriefing]=useState(null),[sending,setSending]=useState(false),[sendError,setSendError]=useState("");
 const ownerAi=briefing?.owner_ai_manual===true;
 const guards=useRef({history:0,brief:0,message:0,selection:false,sending:false});
 const composer=useRef(null),chatLog=useRef(null);
 const active=useMemo(()=>threads.find(thread=>thread.id===threadId)??null,[threads,threadId]);

 async function loadThreads(selectFirst=false){
  const stamp=++guards.current.history;
  setHistoryState("loading");
  try{
   const {data}=await http.get("/ai/threads");
   if(!Array.isArray(data))throw new Error("Resposta inválida");
   if(stamp!==guards.current.history)return;
   setThreads(data);setHistoryState("ready");
   if(selectFirst&&!guards.current.selection&&data[0]?.id)setThreadId(data[0].id);
  }catch{if(stamp===guards.current.history)setHistoryState("error");}
 }
 async function loadBriefing(){
  const stamp=++guards.current.brief;
  setBriefingState("loading");
  try{
   const {data}=await http.get("/ai/briefing");
   if(!data||typeof data.attention!=="object"||!data.attention)throw new Error("Resumo inválido");
   if(stamp===guards.current.brief){setBriefing(data);setBriefingState("ready");}
  }catch{if(stamp===guards.current.brief){setBriefing(null);setBriefingState("error");}}
 }
 async function loadMessages(id){
  const stamp=++guards.current.message;
  if(!id){setMessageState("idle");return;}
  setMessageState("loading");
  try{
   const {data}=await http.get("/ai/threads/"+encodeURIComponent(id)+"/messages");
   if(!Array.isArray(data))throw new Error("Histórico inválido");
   if(stamp===guards.current.message){setMessages(data);setMessageState("ready");}
  }catch{if(stamp===guards.current.message)setMessageState("error");}
 }
 useEffect(()=>{
  const guard=guards.current;
  loadThreads(true);loadBriefing();
  return()=>{guard.history++;guard.brief++;guard.message++;};
 },[]);
 useEffect(()=>{loadMessages(threadId);},[threadId]);
 useEffect(()=>{const log=chatLog.current;if(log)log.scrollTop=log.scrollHeight;},[messages,sending]);

 function selectThread(id){
  if(guards.current.sending)return;
  guards.current.selection=true;
  if(id!==threadId){
   guards.current.message++;
   setMessages([]);setMessageState(id?"loading":"idle");setThreadId(id);
  }
  setInput("");setSendError("");
 }
 function draft(prompt){
  if(guards.current.sending)return;
  guards.current.selection=true;
  setInput(prompt);setSendError("");composer.current?.focus();
 }
 async function send(){
  const text=input.trim();
  if(!text||guards.current.sending||messageState==="loading")return;
  if(/^\s*\/(?:criar|gerar|registrar)\s/i.test(text)&&!window.confirm("Enviar este comando? Se for válido e autorizado, ele pode criar um registro na empresa."))return;
  guards.current.selection=true;
  guards.current.sending=true;
  const stamp=++guards.current.message;
  const optimistic={id:"local-"+Date.now(),role:"user",content:text,created_at:new Date().toISOString()};
  setSending(true);setInput("");setUseGemini(false);setSendError("");setMessages(current=>current.concat(optimistic));
  try{
   const {data}=await http.post("/ai/chat",{thread_id:threadId||null,message:text,...(ownerAi?{use_ai:useGemini}:{})});
   if(stamp!==guards.current.message)return;
   if(!data?.thread_id||!data?.message?.id||typeof data.message.content!=="string")throw new Error("Resposta não confirmada.");
   setMessages(current=>replaceOptimistic(current,optimistic,data.message));
   setMessageState("ready");
   if(!threadId)setThreadId(data.thread_id);
   loadThreads();loadBriefing();
  }catch(error){
   if(stamp!==guards.current.message)return;
   setMessages(current=>current.filter(item=>item.id!==optimistic.id));setInput(text);
   setSendError(error.response?requestError(error,"Não foi possível consultar o Assistente."):error.message==="Resposta não confirmada."?error.message:requestError(error));
  }finally{guards.current.sending=false;setSending(false);}
 }

 const counts=attentionCounts(briefing);
 const priorities=Array.isArray(briefing?.attention?.items)?briefing.attention.items.slice(0,4):[];
 return <div className="rise min-w-0 space-y-5" data-testid="assistant-dashboard">
  <PageHeader title="Assistente Inteligente" subtitle={"Consultas e conversas de "+(user?.tenant_name||"sua empresa")+"."} action={<button type="button" onClick={()=>{loadThreads();loadBriefing();}} className={ctl} disabled={sending||historyState==="loading"||briefingState==="loading"}><RefreshCw size={14}/> Atualizar painel</button>}/>
  <ModuleOverview title="Painel do Assistente" description="Escolha um ponto de partida ou retome uma conversa. Nenhum atalho envia mensagens sozinho." actionLabel="Ir para a conversa"
   cards={[["Conversas recentes",historyState==="ready"?threads.length:null,"Até 50 no histórico"],["Sessão",threadId?"Conversa aberta":"Nova conversa"],["Centro de atenção",briefingState==="ready"?"Disponível":briefingState==="error"?"Indisponível":null]]}>
   <section className="atr-ops-box min-w-0" aria-label="Centro de atenção">
    <h3 className="text-sm font-semibold">Centro de atenção</h3>
    <p className="mt-1 text-xs text-muted-foreground">{briefingState==="ready"?(briefDate(briefing?.generated_at)?"Resumo calculado em "+briefDate(briefing.generated_at):"Resumo dos módulos disponíveis."):(briefingState==="error"?"Resumo indisponível. Atualizar o painel não envia nenhuma mensagem.":"Carregando resumo da empresa…")}</p>
    {briefingState==="ready"&&<>
     <dl className="my-3 grid grid-cols-3 gap-2">{counts.map(([key,value])=><div key={key} className="rounded-lg border border-border p-2.5"><dt className={"text-xs font-semibold "+(key==="P0"?"text-destructive":key==="P1"?"text-amber-500":"text-primary")}>{key}</dt><dd className="mt-1 text-xl font-bold">{value??"—"}</dd></div>)}</dl>
     {priorities.length>0&&<ul className="grid gap-2 md:grid-cols-2">{priorities.map((item,index)=><li key={(item.entity_id??"priority")+":"+index} className="min-w-0 rounded-lg border border-border p-2.5 text-xs break-words"><strong>{item.priority} · {item.title}</strong><p className="mt-1 text-muted-foreground">{item.detail}</p></li>)}</ul>}
    </>}
   </section>
  </ModuleOverview>
  <section className="min-w-0 space-y-3" aria-label="Atalhos de consulta">
   <h2 className="text-lg font-bold">Atalhos de consulta</h2>
   <div className="atr-ops grid min-w-0 gap-2 sm:grid-cols-2 xl:grid-cols-3">{QUICK.map(({icon:Icon,label,tip,prompt})=><button type="button" key={label} className="atr-ops-box flex min-w-0 items-center gap-3 text-left hover:border-primary/50 disabled:opacity-50" onClick={()=>draft(prompt)} disabled={sending}>
    <span className="rounded-md bg-primary/10 p-2 text-primary"><Icon size={16} aria-hidden="true"/></span><span className="min-w-0 flex-1"><strong className="block text-sm">{label}</strong><small className="block text-xs text-muted-foreground">{tip}</small></span><ArrowRight size={14} aria-hidden="true" className="shrink-0 text-muted-foreground"/>
   </button>)}</div>
  </section>
  <section id="module-details" tabIndex={-1} aria-label="Área de conversa" className="atr-module-details-anchor grid min-w-0 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[245px_minmax(0,1fr)]">
   <aside className="min-w-0 border-b border-border bg-background/55 lg:border-b-0 lg:border-r">
    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3"><h2 className="text-sm font-semibold">Conversas</h2><button type="button" onClick={()=>{selectThread("");composer.current?.focus();}} className={ctl} disabled={sending}><Plus size={14}/> Nova conversa</button></div>
    <div className="max-h-40 overflow-y-auto p-2 lg:max-h-[28rem]">
     {historyState==="error"?<p role="alert" className="p-2 text-xs">Histórico indisponível. <button type="button" onClick={()=>loadThreads(true)} className="text-primary underline">Tentar novamente</button></p>:historyState==="loading"?<p className="p-2 text-xs text-muted-foreground">Carregando conversas…</p>:!threads.length?<p className="p-2 text-xs text-muted-foreground">Ainda não há conversas.</p>:threads.map(thread=><button type="button" aria-pressed={threadId===thread.id} key={thread.id} onClick={()=>selectThread(thread.id)} disabled={sending} className={"mb-1 flex w-full min-w-0 items-start gap-2 rounded-md p-2.5 text-left disabled:opacity-60 "+(threadId===thread.id?"bg-primary/10 text-primary":"hover:bg-secondary")}>
      <MessageSquare size={14} className="mt-0.5 shrink-0" aria-hidden="true"/><span className="min-w-0"><strong className="block truncate text-xs">{thread.title||"Conversa sem título"}</strong><small className="block text-[10px] text-muted-foreground">{briefDate(thread.updated_at||thread.created_at)}</small></span>
     </button>)}
    </div>
   </aside>
   <div className="flex min-w-0 flex-col">
    <header className="flex items-center gap-3 border-b border-border p-3 sm:px-5"><span className="rounded-md bg-primary/10 p-2 text-primary"><Bot size={17} aria-hidden="true"/></span><div className="min-w-0"><h2 className="truncate text-sm font-semibold">{active?.title||(threadId?"Conversa aberta":"Nova conversa")}</h2><p className="text-xs text-muted-foreground">Histórico da sua conta na empresa ativa.</p></div></header>
    <div ref={chatLog} role="log" aria-label="Mensagens da conversa" className="min-h-36 max-h-[min(55vh,560px)] flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5" data-testid="assistant-log">
     {!messages.length&&!sending&&<p className="text-sm text-muted-foreground">{messageState==="loading"?"Carregando mensagens…":messageState==="error"?"Não foi possível carregar as mensagens.":"Comece com um atalho ou escreva sua pergunta."}</p>}
     {messageState==="error"&&<button type="button" disabled={sending} onClick={()=>loadMessages(threadId)} className={ctl+" mt-2"}>Recarregar mensagens</button>}
     <ul className="grid gap-3">{messages.map(item=><Bubble key={item.id} item={item}/>)}</ul>
     {sending&&<p role="status" className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={14} className="animate-spin" aria-hidden="true"/> Aguardando resposta…</p>}
    </div>
    <form onSubmit={event=>{event.preventDefault();send();}} className="min-w-0 border-t border-border p-3 sm:p-4">
     {sendError&&<p role="alert" className="mb-2 text-xs text-destructive">{sendError} O rascunho foi preservado. Se era um comando, confira se já foi executado antes de enviar de novo.</p>}
     <div className="flex min-w-0 items-end gap-2 rounded-lg border border-border p-2 focus-within:border-primary/50"><textarea ref={composer} aria-label="Mensagem para o Assistente" data-testid="assistant-composer" value={input} maxLength={4000} disabled={sending} onChange={event=>{guards.current.selection=true;setInput(event.target.value);}} onKeyDown={event=>{if(event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();send();}}} rows={2} placeholder="Escreva sua pergunta ou revise o atalho antes de enviar." className="min-w-0 flex-1 resize-y bg-transparent px-2 py-1 text-sm outline-none"/>
      <button type="submit" aria-label="Enviar mensagem" disabled={!input.trim()||sending||messageState==="loading"} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-40"><Send size={16} aria-hidden="true"/></button></div>
     {ownerAi&&<label className="mt-2 flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" className="mt-0.5" checked={useGemini} onChange={event=>setUseGemini(event.target.checked)} disabled={sending}/><span>Consultar Gemini 3.5 Flash-Lite nesta mensagem (opcional). Envia somente tema e contagens, sem dados identificáveis. Limites: 1/minuto, 5/hora; sujeito à cobrança do provedor.</span></label>}
     <details className="mt-3 rounded-lg border border-border px-3 py-2 text-xs"><summary className="cursor-pointer font-semibold">Ver comandos disponíveis</summary><p className="my-2 text-muted-foreground">Esses comandos podem gravar dados se seu usuário tiver permissão. Revise antes de enviar.</p><ul className="grid gap-2">{COMMANDS.map(command=><li key={command}><code className="break-words">{command}</code></li>)}</ul></details>
    </form>
   </div>
  </section>
 </div>;
}

// Only the authorized ATR account sees the private voice-enabled workspace.
export default function AssistenteIA(){
 const {user}=useAuth();
 return engajarAccess(user)?<MrAtrCall key={user.id+":"+user.tenant_id}/>:<StandardAssistenteIA/>;
}
