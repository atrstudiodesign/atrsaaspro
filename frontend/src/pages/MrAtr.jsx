import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AlertTriangle, Bot, Boxes, FolderKanban, Loader2, MessageSquare, Mic, MicOff, Volume2, VolumeX, Plus, RefreshCw, Send, Sparkles, Target, UserRound, Wallet } from "lucide-react";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { attentionCounts, briefDate, replaceOptimistic } from "@/features/assistant/model.mjs";
import { http, requestError } from "@/lib/api";
import { PageHeader } from "@/components/ui-kit";
import { useAuth } from "@/context/AuthContext";
import {engajarAccess} from "@/features/engajar/access.mjs";
import {commandTemplates,buildCommand,naturalTask,localPortugueseVoices} from "@/features/assistant/mr-atr.mjs";
import "@/features/assistant/mr-atr.css";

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
function Bubble({item,name,readAloud}){
 const mine=item.role==="user";
 return <li className={"flex min-w-0 "+(mine?"justify-end":"justify-start")}><div className={"min-w-0 max-w-[90%] rounded-xl px-3 py-2.5 text-sm leading-6 sm:px-4 "+(mine?"bg-primary text-primary-foreground":"border border-border bg-card text-foreground")}>
  <p className="text-[10px] font-semibold opacity-75">{mine?"Você":name}</p><p className="whitespace-pre-wrap break-words">{item.content}</p>
  {!mine&&readAloud&&<button type="button" className="mt-2 inline-flex items-center gap-1 text-xs text-primary" onClick={()=>readAloud(item.content)}><Volume2 size={14}/> Ouvir resposta</button>}
  {briefDate(item.created_at)&&<time className="mt-1 block text-[10px] opacity-70">{briefDate(item.created_at)}</time>}
 </div></li>;
}

export default function MrAtr(){
 const {user}=useAuth();
 const [useGemini,setUseGemini]=useState(false);
 const [threads,setThreads]=useState([]),[threadId,setThreadId]=useState(""),[messages,setMessages]=useState([]),[input,setInput]=useState("");
 const [historyState,setHistoryState]=useState("loading"),[messageState,setMessageState]=useState("idle"),[briefingState,setBriefingState]=useState("loading");
 const [briefing,setBriefing]=useState(null),[sending,setSending]=useState(false),[sendError,setSendError]=useState("");
 const ownerAi=briefing?.owner_ai_manual===true;
 const [accessState,setAccessState]=useState("loading");
 const accessVersion=useRef({version:0});
 const personal=engajarAccess(user)&&accessState==="ready";
 const verifyAccess=useCallback(async()=>{
  const stamp=++accessVersion.current.version;setAccessState("loading");
  try{
   const {data}=await http.get("/ai/mr-atr/access");
   if(stamp===accessVersion.current.version)setAccessState(data?.allowed===true&&data.tenant_id===user?.tenant_id?"ready":"denied");
  }catch{if(stamp===accessVersion.current.version)setAccessState("error");}
 },[user?.tenant_id]);
 const atrOwner=engajarAccess(user);
 const displayName=atrOwner?"Mr ATR":"Assistente IA";
 const [listening,setListening]=useState(false),[voiceStatus,setVoiceStatus]=useState(""),[autoSpeak,setAutoSpeak]=useState(false),[voices,setVoices]=useState([]),[voiceName,setVoiceName]=useState("");
 const [selectedCommand,setSelectedCommand]=useState(null),[commandFields,setCommandFields]=useState([]);
 const recognition=useRef(null),micDeadline=useRef(null),speech=useRef(null);
 const speechSupported=typeof window!=="undefined"&&Boolean(window.SpeechRecognition||window.webkitSpeechRecognition);
 useEffect(()=>{
  if(!personal)return;
  const synth=window.speechSynthesis;
  const refresh=()=>setVoices(localPortugueseVoices(synth?.getVoices()));
  refresh();synth?.addEventListener?.("voiceschanged",refresh);
  return()=>{synth?.removeEventListener?.("voiceschanged",refresh);clearTimeout(micDeadline.current);if(recognition.current){recognition.current.onresult=null;recognition.current.onend=null;recognition.current.onerror=null;try{recognition.current.abort();}catch{} recognition.current=null;}if(speech.current){synth?.cancel();speech.current=null;}};
 },[personal]);
 function stopListening(){
  clearTimeout(micDeadline.current);
  try{recognition.current?.stop();}catch{}
 }
 function cancelListening(){
  clearTimeout(micDeadline.current);
  const rec=recognition.current;recognition.current=null;
  if(rec){rec.onresult=null;rec.onend=null;rec.onerror=null;try{rec.abort();}catch{}}
  setListening(false);
 }
 function startListening(){
  if(!personal||sending||recognition.current||!speechSupported)return;
  if(!window.confirm("Ativar o microfone? O navegador pode enviar áudio ao serviço de reconhecimento de voz. O SaaS recebe somente o texto revisado. Não dite senhas ou dados sensíveis."))return;
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  try{
   window.speechSynthesis?.cancel();
   const rec=new Recognition();recognition.current=rec;
   rec.lang="pt-BR";rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=1;
   rec.onresult=event=>{if(recognition.current!==rec)return;const text=Array.from(event.results).filter(r=>r.isFinal).map(r=>r[0]?.transcript||"").join(" ").trim();if(text){setInput(naturalTask(text)||text.slice(0,4000));setVoiceStatus("Revise a transcrição antes de enviar.");}};
   rec.onerror=()=>{if(recognition.current!==rec)return;setVoiceStatus("Não consegui ouvir. Use o texto ou tente novamente.");};
   rec.onend=()=>{if(recognition.current!==rec)return;clearTimeout(micDeadline.current);recognition.current=null;setListening(false);};
   rec.start();setListening(true);setVoiceStatus("Ouvindo…");micDeadline.current=setTimeout(()=>{try{rec.stop();}catch{}},30000);
  }catch{recognition.current=null;setListening(false);setVoiceStatus("Microfone indisponível. Continue por texto.");}
 }
 function say(text){
  if(!personal)return;
  const synth=window.speechSynthesis,voice=voices.find(v=>v.name===voiceName)||voices[0];
  if(!synth||!voice||!window.SpeechSynthesisUtterance){setVoiceStatus("Nenhuma voz portuguesa local disponível neste dispositivo. Use a resposta em texto.");return;}
  synth.cancel();
  const utterance=new SpeechSynthesisUtterance(String(text).replace(/[*#_]/g,"").slice(0,6000));utterance.voice=voice;utterance.lang=voice.lang;utterance.rate=1;utterance.pitch=1;
  speech.current=utterance;utterance.onend=()=>{if(speech.current===utterance)speech.current=null;};utterance.onerror=()=>{if(speech.current===utterance){speech.current=null;setVoiceStatus("Não foi possível reproduzir a voz local.");}};synth.speak(utterance);
 }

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
  const guard=guards.current,accessGuard=accessVersion.current;
  verifyAccess();loadThreads(true);loadBriefing();
  return()=>{guard.history++;guard.brief++;guard.message++;accessGuard.version++;};
 },[verifyAccess]);
 useEffect(()=>{loadMessages(threadId);},[threadId]);
 useEffect(()=>{const log=chatLog.current;if(log)log.scrollTop=log.scrollHeight;},[messages,sending]);

 function selectThread(id){
  if(guards.current.sending)return;
  cancelListening();window.speechSynthesis?.cancel();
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
  const raw=input.trim();
  const prepared=personal?naturalTask(raw):null;
  if(prepared){setInput(prepared);setVoiceStatus("Revise o comando preparado e envie para confirmar.");return;}
  const text=raw;
  if(!text||guards.current.sending||messageState==="loading"||listening)return;
  if(atrOwner&&!personal){setSendError("O acesso privado do Mr ATR ainda não foi confirmado. Atualize o painel.");return;}
  const command=/^\s*\/(?:criar|gerar|registrar)\s/i.test(text);
  if(command&&!window.confirm("Confirmar a criação na empresa ativa?\n\n"+text+"\n\nNenhum pagamento ou envio externo será feito por este comando."))return;
  guards.current.selection=true;
  guards.current.sending=true;
  const stamp=++guards.current.message;
  const optimistic={id:"local-"+Date.now(),role:"user",content:text,created_at:new Date().toISOString()};
  setSending(true);setInput("");setUseGemini(false);setSendError("");setMessages(current=>current.concat(optimistic));
  try{
   const {data}=await http.post("/ai/chat",{thread_id:threadId||null,message:text,...(ownerAi?{use_ai:useGemini}:{}) ,...(atrOwner?{mr_atr:true,confirmed:command}:{})});
   if(stamp!==guards.current.message)return;
   if(!data?.thread_id||!data?.message?.id||typeof data.message.content!=="string")throw new Error("Resposta não confirmada.");
   setMessages(current=>replaceOptimistic(current,optimistic,data.message));
   setMessageState("ready");
   if(personal&&autoSpeak)say(data.message.content);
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
 return <div className="rise min-w-0 space-y-5" data-testid="assistant-dashboard" data-mr-atr-private="true">
  <PageHeader title={displayName} subtitle={"Consultas e conversas de "+(user?.tenant_name||"sua empresa")+"."} action={<button type="button" onClick={()=>{verifyAccess();loadThreads();loadBriefing();}} className={ctl} disabled={sending||historyState==="loading"||briefingState==="loading"}><RefreshCw size={14}/> Atualizar painel</button>}/>
  <details className="rounded-lg border border-border p-3"><summary className="cursor-pointer text-sm font-semibold">Indicadores do Mr ATR</summary><ModuleOverview title={"Indicadores do "+displayName} description="Escolha um ponto de partida ou retome uma conversa. Nenhum atalho envia mensagens sozinho." actionLabel="Ir para a conversa"
   cards={[["Conversas recentes",historyState==="ready"?threads.length:null,"Até 50 no histórico"],["Sessão",threadId?"Conversa aberta":"Nova conversa"],["Centro de atenção",briefingState==="ready"?"Disponível":briefingState==="error"?"Indisponível":null]]}>
   <section className="atr-ops-box min-w-0" aria-label="Centro de atenção">
    <h3 className="text-sm font-semibold">Centro de atenção</h3>
    <p className="mt-1 text-xs text-muted-foreground">{briefingState==="ready"?(briefDate(briefing?.generated_at)?"Resumo calculado em "+briefDate(briefing.generated_at):"Resumo dos módulos disponíveis."):(briefingState==="error"?"Resumo indisponível. Atualizar o painel não envia nenhuma mensagem.":"Carregando resumo da empresa…")}</p>
    {briefingState==="ready"&&<>
     <dl className="my-3 grid grid-cols-3 gap-2">{counts.map(([key,value])=><div key={key} className="rounded-lg border border-border p-2.5"><dt className={"text-xs font-semibold "+(key==="P0"?"text-destructive":key==="P1"?"text-amber-500":"text-primary")}>{key}</dt><dd className="mt-1 text-xl font-bold">{value??"—"}</dd></div>)}</dl>
     {priorities.length>0&&<ul className="grid gap-2 md:grid-cols-2">{priorities.map((item,index)=><li key={(item.entity_id??"priority")+":"+index} className="min-w-0 rounded-lg border border-border p-2.5 text-xs break-words"><strong>{item.priority} · {item.title}</strong><p className="mt-1 text-muted-foreground">{item.detail}</p></li>)}</ul>}
    </>}
   </section>
  </ModuleOverview></details>
  {!personal&&<p role="status" className="rounded-lg border border-border p-3 text-sm">{accessState==="loading"?"Validando seu acesso privado…":"Não consegui validar seu acesso privado. Confira a empresa ativa e atualize o painel."}</p>}
  {personal&&<div className="atr-jarvis-console" aria-label="Mr ATR · central de voz"><div className="atr-jarvis-orb" data-listening={listening}><Bot size={29}/></div><div><span className="atr-jarvis-eyebrow">ASSISTENTE DA ATR · AMBIENTE PRIVADO</span><h2>{listening?"Estou ouvindo, Marcel.":"Olá, Marcel. O que vamos resolver?"}</h2><p>Consulte dados reais, prepare tarefas, propostas e registros financeiros. Você confirma antes de gravar.</p></div><div className="atr-jarvis-controls"><button type="button" className={ctl} disabled={sending||!speechSupported} onClick={listening?stopListening:startListening}>{listening?<MicOff size={16}/>:<Mic size={16}/>} {listening?"Parar de ouvir":"Falar com Mr ATR"}</button>{listening&&<button type="button" className={ctl} onClick={cancelListening}>Cancelar</button>}<button type="button" className={ctl} onClick={()=>window.speechSynthesis?.cancel()}><VolumeX size={15}/> Parar voz</button></div><div className="atr-jarvis-options"><label><input type="checkbox" checked={autoSpeak} onChange={e=>setAutoSpeak(e.target.checked)}/> Falar as respostas</label>{voices.length>0&&<select aria-label="Voz do Mr ATR" value={voiceName||voices[0].name} onChange={e=>setVoiceName(e.target.value)}>{voices.map(v=><option key={v.voiceURI} value={v.name}>{v.name} · {v.lang}</option>)}</select>}<small>{speechSupported?"Microfone por turno; confirme o texto.":"Microfone indisponível neste navegador."} {voices.length?"Voz local, sem envio do texto a serviço de fala.":"Voz local em português não encontrada."}</small></div>{voiceStatus&&<p role="status" className="atr-jarvis-status">{voiceStatus}</p>}</div>}
   <section id="module-details" tabIndex={-1} aria-label="Área de conversa" className="atr-mr-assistant atr-module-details-anchor grid min-w-0 overflow-hidden rounded-xl border border-border bg-card lg:grid-cols-[245px_minmax(0,1fr)]">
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
    <div ref={chatLog} role="log" aria-label="Mensagens da conversa" className="atr-assistant-chat-log min-h-36 flex-1 overflow-y-auto overscroll-contain p-3 sm:p-5" data-testid="assistant-log">
     {!messages.length&&!sending&&<div className="atr-assistant-suggestions" aria-label="Atalhos de consulta">{QUICK.map(({icon:Icon,label,tip,prompt})=><button title={tip} type="button" key={label} onClick={()=>draft(prompt)}><Icon size={14} aria-hidden="true"/>{label}</button>)}</div>}
     {!messages.length&&!sending&&<p className="text-sm text-muted-foreground">{messageState==="loading"?"Carregando mensagens…":messageState==="error"?"Não foi possível carregar as mensagens.":"Comece com um atalho ou escreva sua pergunta."}</p>}
     {messageState==="error"&&<button type="button" disabled={sending} onClick={()=>loadMessages(threadId)} className={ctl+" mt-2"}>Recarregar mensagens</button>}
     <ul className="grid gap-3">{messages.map(item=><Bubble key={item.id} item={item} name={displayName} readAloud={personal?say:null}/>)}</ul>
     {sending&&<p role="status" className="mt-3 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 size={14} className="animate-spin" aria-hidden="true"/> Aguardando resposta…</p>}
    </div>
    <form onSubmit={event=>{event.preventDefault();send();}} className="min-w-0 border-t border-border p-3 sm:p-4">
     {sendError&&<p role="alert" className="mb-2 text-xs text-destructive">{sendError} O rascunho foi preservado. Se era um comando, confira se já foi executado antes de enviar de novo.</p>}
     <div className="flex min-w-0 items-end gap-2 rounded-lg border border-border p-2 focus-within:border-primary/50"><textarea ref={composer} aria-label={"Mensagem para o "+displayName} data-testid="assistant-composer" value={input} maxLength={4000} disabled={!personal||sending||listening} onChange={event=>{guards.current.selection=true;setInput(event.target.value);}} onKeyDown={event=>{if(event.key==="Enter"&&!event.shiftKey&&!event.nativeEvent.isComposing){event.preventDefault();send();}}} rows={2} placeholder="Escreva sua pergunta ou revise o atalho antes de enviar." className="min-w-0 flex-1 resize-y bg-transparent px-2 py-1 text-sm outline-none"/>
      <button type="submit" aria-label="Enviar mensagem" disabled={!personal||!input.trim()||sending||listening||messageState==="loading"} className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground disabled:opacity-40"><Send size={16} aria-hidden="true"/></button></div>
     {ownerAi&&<label className="mt-2 flex items-start gap-2 text-xs text-muted-foreground"><input type="checkbox" className="mt-0.5" checked={useGemini} onChange={event=>setUseGemini(event.target.checked)} disabled={sending}/><span>Consultar Gemini 3.5 Flash-Lite nesta mensagem (opcional). Envia somente tema e contagens, sem dados identificáveis. Limites: 1/minuto, 5/hora; sujeito à cobrança do provedor.</span></label>}
     {personal&&<details className="mt-3 rounded-lg border border-border px-3 py-2 text-xs"><summary className="cursor-pointer font-semibold">Preparar uma ação no SaaS</summary><div className="mt-2 flex flex-wrap gap-2">{commandTemplates.map(t=><button className={ctl} type="button" key={t.prefix} disabled={sending||listening} onClick={()=>{setSelectedCommand(t);setCommandFields(t.fields.map(()=> ""));}}>{t.label}</button>)}</div>{selectedCommand&&<div className="mt-3 grid gap-2 sm:grid-cols-2">{selectedCommand.fields.map((field,index)=><label key={field} className="grid gap-1">{field}<input value={commandFields[index]} onChange={e=>setCommandFields(prev=>prev.map((value,i)=>i===index?e.target.value:value))} className="min-w-0 rounded border border-border bg-background p-2" maxLength={300}/></label>)}<button className={ctl} type="button" disabled={!buildCommand(selectedCommand,commandFields)||sending||listening} onClick={()=>draft(buildCommand(selectedCommand,commandFields))}>Preparar para revisão</button></div>}</details>}
     <details className="mt-3 rounded-lg border border-border px-3 py-2 text-xs"><summary className="cursor-pointer font-semibold">Ver comandos disponíveis</summary><p className="my-2 text-muted-foreground">Esses comandos podem gravar dados se seu usuário tiver permissão. Revise antes de enviar.</p><ul className="grid gap-2">{COMMANDS.map(command=><li key={command}><code className="break-words">{command}</code></li>)}</ul></details>
    </form>
   </div>
  </section>
 </div>;
}
