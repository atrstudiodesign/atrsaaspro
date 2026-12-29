import {useEffect,useRef,useState} from "react";
import {Bot,Mic,Phone,PhoneOff,Volume2,Loader2,ShieldCheck} from "lucide-react";
import {useAuth} from "@/context/AuthContext";
import {engajarAccess} from "@/features/engajar/access.mjs";
import {http} from "@/lib/api";
import {localPortugueseVoices} from "@/features/assistant/mr-atr.mjs";
import {voiceDialogue} from "@/features/assistant/voice-dialogue.mjs";
import "@/features/assistant/mr-atr-call.css";

const PHASES={idle:"Pronto para conversar",checking:"Validando acesso privado",listening:"Ouvindo você",thinking:"Consultando o SaaS",speaking:"Mr ATR está falando",error:"Chamada interrompida"};
const makeRuntime=()=>({active:false,epoch:0,recognition:null,utterance:null,timer:null,deadline:null,abort:null,threadId:null,pending:null,turns:0,write:false,voice:null});
function dispose(r){
 r.active=false;r.epoch++;clearTimeout(r.timer);clearTimeout(r.deadline);
 if(r.recognition){r.recognition.onresult=null;r.recognition.onend=null;r.recognition.onerror=null;try{r.recognition.abort();}catch{}r.recognition=null;}
 if(r.utterance){r.utterance.onend=null;r.utterance.onerror=null;try{window.speechSynthesis?.cancel();}catch{}r.utterance=null;}
 r.abort?.abort();r.abort=null;r.pending=null;
}
export default function MrAtrCall({embedded=false}){
 const {user}=useAuth();
 const [access,setAccess]=useState("checking"),[phase,setPhase]=useState("idle"),[message,setMessage]=useState(""),[voices,setVoices]=useState([]),[choice,setChoice]=useState(""),[retry,setRetry]=useState(0);
 const runtime=useRef(makeRuntime());
 const allowed=engajarAccess(user)&&access==="ready";
 const supported=typeof window!=="undefined"&&Boolean(window.SpeechRecognition||window.webkitSpeechRecognition);
 const tenantId=user?.tenant_id,owner=engajarAccess(user);
 useEffect(()=>{
  const r=runtime.current,controller=new AbortController();
  let mounted=true;
  const synth=window.speechSynthesis,refresh=()=>{if(mounted)setVoices(localPortugueseVoices(synth?.getVoices()));};
  refresh();synth?.addEventListener?.("voiceschanged",refresh);
  if(owner){
   http.get("/ai/mr-atr/access",{signal:controller.signal}).then(({data})=>{if(mounted)setAccess(data?.allowed===true&&data.tenant_id===tenantId?"ready":"denied");}).catch(()=>{if(mounted)setAccess("error");});
  }else setAccess("denied");
  return()=>{mounted=false;controller.abort();synth?.removeEventListener?.("voiceschanged",refresh);dispose(r);};
 },[tenantId,owner,retry]);
 const current=(r,epoch)=>r.active&&r.epoch===epoch;
 function finish(reason="Chamada encerrada."){
  const r=runtime.current,uncertain=r.write;
  dispose(r);r.write=false;setPhase(reason==="Chamada encerrada."?"idle":"error");setMessage(uncertain?"Ação enviada. Confira o registro no SaaS antes de repetir.":reason);
 }
 function listen(r,epoch){
  if(!current(r,epoch))return;
  const Recognition=window.SpeechRecognition||window.webkitSpeechRecognition;
  if(!Recognition){finish("Este navegador não oferece reconhecimento de voz.");return;}
  try{
   let phrase="";
   const rec=new Recognition();r.recognition=rec;
   rec.lang="pt-BR";rec.continuous=false;rec.interimResults=false;rec.maxAlternatives=1;
   rec.onresult=e=>{if(!current(r,epoch)||r.recognition!==rec)return;phrase=Array.from(e.results).filter(x=>x.isFinal).map(x=>x[0]?.transcript||"").join(" ").trim();};
   rec.onerror=()=>{if(current(r,epoch)&&r.recognition===rec)finish("Microfone indisponível ou sem fala. Ligue novamente.");};
   rec.onend=()=>{if(!current(r,epoch)||r.recognition!==rec)return;clearTimeout(r.timer);r.recognition=null;if(!phrase){finish("Não ouvi nenhuma fala. Ligue novamente.");return;}handleSpeech(r,epoch,phrase);};
   setPhase("listening");rec.start();
   r.timer=setTimeout(()=>{if(current(r,epoch)&&r.recognition===rec){try{rec.stop();}catch{finish("Tempo de escuta encerrado.");}}},30000);
  }catch{finish("Não consegui abrir o microfone. Confira a permissão do navegador.");}
 }
 function speak(r,epoch,text){
  if(!current(r,epoch))return;
  try{
   const utterance=new SpeechSynthesisUtterance(String(text).replace(/[*#_]/g,"").slice(0,6000));
   utterance.voice=r.voice;utterance.lang=r.voice.lang;utterance.rate=1;utterance.pitch=1;
   r.utterance=utterance;setPhase("speaking");
   utterance.onend=()=>{if(!current(r,epoch)||r.utterance!==utterance)return;r.utterance=null;listen(r,epoch);};
   utterance.onerror=()=>{if(current(r,epoch)&&r.utterance===utterance)finish("Não consegui reproduzir a voz local. Verifique o áudio.");};
   window.speechSynthesis.speak(utterance);
  }catch{finish("Voz local indisponível.");}
 }
 async function handleSpeech(r,epoch,phrase){
  if(!current(r,epoch))return;
  const next=voiceDialogue(r.pending,phrase);r.pending=next.state;
  if(next.kind==="end"){finish();return;}
  if(next.kind==="say"){speak(r,epoch,next.text);return;}
  if(r.turns>=20){finish("Limite de 20 consultas por chamada atingido. Ligue novamente se precisar.");return;}
  r.turns++;r.write=next.kind==="command";setPhase("thinking");
  const controller=new AbortController();r.abort=controller;
  try{
   const {data}=await http.post("/ai/chat",{thread_id:r.threadId,message:next.text,mr_atr:true,confirmed:r.write,use_ai:false},{signal:controller.signal,timeout:25000});
   if(!current(r,epoch))return;
   if(!data?.thread_id||typeof data?.message?.content!=="string")throw new Error("unconfirmed");
   r.threadId=data.thread_id;r.abort=null;r.write=false;speak(r,epoch,data.message.content);
  }catch{if(current(r,epoch))finish("Não consegui confirmar a resposta do SaaS. Ligue novamente.");}
 }
 function start(){
  if(!allowed||runtime.current.active||!supported)return;
  const voice=voices.find(v=>v.voiceURI===choice)||voices[0];
  if(!voice||!window.speechSynthesis||!window.SpeechSynthesisUtterance){setMessage("Instale uma voz local de português nas configurações do Windows e reabra o navegador.");return;}
  if(!window.confirm("Iniciar chamada? O navegador pode processar sua voz em serviço externo de reconhecimento. O SaaS recebe a transcrição, não o áudio. As respostas usam voz local. Não dite senhas. Encerrar para parar o microfone."))return;
  const r=runtime.current;r.active=true;r.epoch++;r.turns=0;r.threadId=null;r.pending=null;r.write=false;r.voice=voice;
  setMessage("");const epoch=r.epoch;
  r.deadline=setTimeout(()=>{if(current(r,epoch))finish("Chamada encerrada pelo limite de dez minutos.");},10*60*1000);
  speak(r,epoch,"Olá, Marcel. Estou aqui. O que você precisa fazer na ATR hoje?");
 }
 const active=["listening","thinking","speaking"].includes(phase);
 return <section className={"atr-call-panel"+(embedded?" atr-call-embedded":"")} data-testid="assistant-dashboard" data-mr-atr-private="true" aria-label="Chamada por voz com Mr ATR">
  <div className="atr-call-eyebrow"><ShieldCheck size={14}/> EXCLUSIVO ATR STUDIO</div>
  <div className="atr-call-orbit" data-phase={phase}><div className="atr-call-orb"><Bot size={44} aria-hidden="true"/></div></div>
  <h2>Mr ATR</h2><p className="atr-call-state" role="status" data-testid="mr-atr-call-state">{access==="checking"?PHASES.checking:allowed?PHASES[phase]:"Acesso não confirmado"}</p>
  <div className="atr-call-wave" aria-hidden="true" data-phase={phase}>{[1,2,3,4,5,6,7,8,9].map(i=><i key={i} style={{"--i":i}}/>)}</div>
  <div className="atr-call-controls">{active?<button type="button" className="atr-call-end" onClick={()=>finish()}><PhoneOff size={20}/> Desligar</button>:<button type="button" className="atr-call-start" disabled={!allowed||!supported||!voices.length} onClick={start}><Phone size={20}/> Ligar</button>}</div>
  {access==="error"||access==="denied"?<button type="button" className="atr-call-secondary" onClick={()=>{setAccess("checking");setRetry(n=>n+1);}}>Verificar acesso novamente</button>:null}
  {message&&<p className="atr-call-note" role="alert">{message}</p>}
  {!active&&allowed&&<div className="atr-call-settings"><p><Mic size={14}/> O microfone só liga quando você clicar em Ligar.</p>{!supported?<p>O reconhecimento de voz não está disponível. Abra no Chrome ou Edge compatível.</p>:!voices.length?<p>Não foi encontrada uma voz local de português. Instale uma nas configurações de fala do dispositivo.</p>:<label><Volume2 size={14}/> Voz <select aria-label="Voz do Mr ATR" value={choice||voices[0].voiceURI} onChange={e=>setChoice(e.target.value)}>{voices.map(v=><option key={v.voiceURI} value={v.voiceURI}>{v.name} · {v.lang}</option>)}</select></label>}</div>}
  {active&&<div className="atr-call-note">{phase==="thinking"?<Loader2 size={14} className="animate-spin"/>:null} As ações são confirmadas por voz antes de gravar. Diga desligar para encerrar.</div>}
  <small>Conversa por turnos, voz do dispositivo. Sem cobrança de IA adicional neste modo.</small>
 </section>;
}
