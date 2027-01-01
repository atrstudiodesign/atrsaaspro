import {useEffect,useRef,useState} from "react";
import {Bot,Mic,Phone,PhoneOff,Volume2,Loader2,ShieldCheck} from "lucide-react";
import {useAuth} from "@/context/AuthContext";
import {engajarAccess} from "@/features/engajar/access.mjs";
import {http} from "@/lib/api";
import {createNeuralVoice} from "@/features/assistant/neural-voice.mjs";
import {localVoiceReply} from "@/features/assistant/voice-turn.mjs";
import {voiceDialogue} from "@/features/assistant/voice-dialogue.mjs";
import "@/features/assistant/mr-atr-call.css";

const PHASES={idle:"Pronto para conversar",checking:"Validando acesso privado",listening:"Ouvindo você",thinking:"Consultando o SaaS",loading:"Preparando a voz neural Alex",speaking:"Mr ATR está falando",error:"Chamada interrompida"};
const makeRuntime=()=>({active:false,epoch:0,recognition:null,timer:null,deadline:null,abort:null,threadId:null,pending:null,turns:0,write:false,voice:null,voiceReady:false,silence:0,networkRetries:0});
function dispose(r){
 r.active=false;r.epoch++;clearTimeout(r.timer);clearTimeout(r.deadline);
 if(r.recognition){r.recognition.onresult=null;r.recognition.onend=null;r.recognition.onerror=null;try{r.recognition.abort();}catch{}r.recognition=null;}
 r.voice?.close();r.voice=null;
 r.abort?.abort();r.abort=null;r.pending=null;
}
export default function MrAtrCall({embedded=false}){
 const {user}=useAuth();
 const [access,setAccess]=useState("checking"),[phase,setPhase]=useState("idle"),[message,setMessage]=useState(""),[progress,setProgress]=useState(null),[voiceReady,setVoiceReady]=useState(false),[retry,setRetry]=useState(0);
 const runtime=useRef(makeRuntime());
 const allowed=engajarAccess(user)&&access==="ready";
 const supported=typeof window!=="undefined"&&Boolean((window.SpeechRecognition||window.webkitSpeechRecognition)&&(window.AudioContext||window.webkitAudioContext)&&window.Worker);
 const tenantId=user?.tenant_id,owner=engajarAccess(user);
 useEffect(()=>{
  const r=runtime.current,controller=new AbortController();
  let mounted=true;
  if(owner){
   http.get("/ai/mr-atr/access",{signal:controller.signal}).then(({data})=>{if(mounted)setAccess(data?.allowed===true&&data.tenant_id===tenantId?"ready":"denied");}).catch(()=>{if(mounted)setAccess("error");});
  }else setAccess("denied");
  return()=>{mounted=false;controller.abort();dispose(r);};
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
   const rec=new Recognition();r.recognition=rec;
   let settled=false;
   const owns=()=>current(r,epoch)&&r.recognition===rec&&!settled;
   const release=()=>{settled=true;clearTimeout(r.timer);r.recognition=null;rec.onresult=null;rec.onerror=null;rec.onend=null;try{rec.abort();}catch{}};
   const reopen=(kind)=>{
    if(!owns())return;
    release();
    if(kind==="network"){
     if(++r.networkRetries>1){finish("O reconhecimento de voz do navegador perdeu a conexão. Ligue novamente.");return;}
     setMessage("Reconectando reconhecimento de voz…");
    }else{
     if(++r.silence>3){finish("Não ouvi sua voz nas últimas tentativas. Confira o microfone e ligue novamente.");return;}
     setMessage("Ainda estou ouvindo. Pode falar.");
    }
    r.timer=setTimeout(()=>listen(r,epoch),350);
   };
   rec.lang="pt-BR";rec.continuous=false;rec.interimResults=true;rec.maxAlternatives=1;
   rec.onresult=e=>{
    if(!owns())return;
    const results=Array.from(e.results);
    if(!results.length||!results.at(-1).isFinal)return;
    const phrase=results.filter(x=>x.isFinal).map(x=>x[0]?.transcript||"").join(" ").trim();
    if(!phrase)return;
    release();r.silence=0;r.networkRetries=0;setMessage("Entendi: “"+phrase+"”");
    // A final transcription is authoritative; Chrome can delay or omit onend.
    handleSpeech(r,epoch,phrase);
   };
   rec.onerror=e=>{
    if(!owns())return;
    if(e.error==="no-speech"||e.error==="aborted"){reopen("silence");return;}
    if(e.error==="network"){reopen("network");return;}
    release();
    finish(e.error==="not-allowed"||e.error==="service-not-allowed"?"Permissão de microfone ou reconhecimento bloqueada. Confira as permissões do navegador.":e.error==="audio-capture"?"Nenhum microfone disponível. Confira o dispositivo de entrada.":"Não consegui reconhecer sua fala. Ligue novamente.");
   };
   rec.onend=()=>reopen("silence");
   setPhase("listening");rec.start();
   r.timer=setTimeout(()=>reopen("silence"),30000);
  }catch{finish("Não consegui abrir o microfone. Confira a permissão do navegador.");}
 }
 function speak(r,epoch,text){
  if(!current(r,epoch))return;
  try{
   setPhase("loading");
   r.voice.speak(text);
  }catch{finish("Não consegui iniciar a voz neural Alex. Ligue novamente.");}
 }
 async function handleSpeech(r,epoch,phrase){
  if(!current(r,epoch))return;
  const local=!r.pending&&localVoiceReply(phrase);
  if(local){speak(r,epoch,local);return;}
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
  }catch{if(current(r,epoch)){if(r.write){finish("Não consegui confirmar a ação do SaaS. Confira o registro antes de repetir.");return;}r.abort=null;setMessage("Consulta temporariamente indisponível. Pode tentar de novo.");speak(r,epoch,"Não consegui consultar o SaaS agora. Pode tentar novamente.");}}
 }
 function start(){
  if(!allowed||runtime.current.active||!supported)return;
  if(!window.confirm("Iniciar chamada com Alex? A voz neural roda no dispositivo, sem cobrança de API. No primeiro uso, serão baixados cerca de 115 MB de arquivos do modelo. O navegador pode processar sua fala em serviço externo de reconhecimento. O SaaS recebe a transcrição, não o áudio. Não dite senhas."))return;
  const r=runtime.current;r.active=true;r.epoch++;r.turns=0;r.threadId=null;r.pending=null;r.write=false;r.voiceReady=false;r.silence=0;r.networkRetries=0;
  setMessage("");setProgress(null);setVoiceReady(false);const epoch=r.epoch;
  try{
   r.voice=createNeuralVoice({
    onProgress:percent=>{if(current(r,epoch))setProgress(percent);},
    onReady:()=>{if(current(r,epoch)){r.voiceReady=true;setVoiceReady(true);setProgress(null);}},
    onAudio:()=>{if(current(r,epoch)){setProgress(null);setPhase("speaking");}},
    onEnd:()=>{if(current(r,epoch))listen(r,epoch);},
    onError:stage=>{if(current(r,epoch))finish(stage==="download"?"O modelo Alex não terminou de carregar. Confira a conexão e tente novamente.":stage==="synthesis"?"A geração da voz demorou demais ou falhou. Ligue novamente.":"Não consegui reproduzir a voz Alex. Confira a saída de áudio e tente novamente.");}
   });
  }catch{finish("Voz neural indisponível neste navegador. Tente Chrome ou Edge.");return;}
  r.deadline=setTimeout(()=>{if(current(r,epoch))finish("Chamada encerrada pelo limite de dez minutos.");},10*60*1000);
  listen(r,epoch);
 }
 const active=["listening","thinking","loading","speaking"].includes(phase);
 return <section className={"atr-call-panel"+(embedded?" atr-call-embedded":"")} data-testid="assistant-dashboard" data-mr-atr-private="true" aria-label="Chamada por voz com Mr ATR">
  <div className="atr-call-eyebrow"><ShieldCheck size={14}/> EXCLUSIVO ATR STUDIO</div>
  <div className="atr-call-orbit" data-phase={phase}><div className="atr-call-orb"><Bot size={44} aria-hidden="true"/></div></div>
  <h2>Mr ATR</h2><p className="atr-call-state" role="status" data-testid="mr-atr-call-state">{access==="checking"?PHASES.checking:allowed?PHASES[phase]:"Acesso não confirmado"}</p>
  <div className="atr-call-wave" aria-hidden="true" data-phase={phase}>{[1,2,3,4,5,6,7,8,9].map(i=><i key={i} style={{"--i":i}}/>)}</div>
  <div className="atr-call-controls">{active?<button type="button" className="atr-call-end" onClick={()=>finish()}><PhoneOff size={20}/> Desligar</button>:<button type="button" className="atr-call-start" disabled={!allowed||!supported} onClick={start}><Phone size={20}/> Ligar</button>}</div>
  {access==="error"||access==="denied"?<button type="button" className="atr-call-secondary" onClick={()=>{setAccess("checking");setRetry(n=>n+1);}}>Verificar acesso novamente</button>:null}
  {message&&<p className="atr-call-note" role="alert">{message}</p>}
  {!active&&allowed&&<div className="atr-call-settings"><p><Mic size={14}/> O microfone só liga quando você clicar em Ligar.</p>{!supported?<p>A chamada neural não está disponível. Abra no Chrome ou Edge compatível.</p>:<p><Volume2 size={14}/> Alex · voz neural brasileira, processamento local</p>}</div>}
  {active&&<div className="atr-call-note">{["thinking","loading"].includes(phase)?<Loader2 size={14} className="animate-spin"/>:null} {phase==="loading"?(voiceReady?"Gerando a resposta com Alex no dispositivo…":progress===null?"Carregando o modelo Alex. O primeiro download pode demorar.":"Baixando modelo: "+progress+"%."):phase==="listening"&&!voiceReady?(progress===null?"Pode falar. Alex está carregando em paralelo.":"Pode falar. Modelo Alex: "+progress+"%."):"As ações são confirmadas por voz antes de gravar. Diga desligar para encerrar."}</div>}
  <small>Conversa por turnos · voz neural Alex · sem cobrança de API de voz.</small>
 </section>;
}
