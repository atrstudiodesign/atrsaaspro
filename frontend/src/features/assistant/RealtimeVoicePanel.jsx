import {useEffect,useRef,useState,useCallback} from "react";
import {http,requestError} from "@/lib/api";
import {Phone,PhoneOff} from "lucide-react";

const BASE="/ai/realtime";
const fresh=()=>({closed:false,pc:null,dc:null,stream:null,audio:null,reservation:null,timer:null,seen:new Set()});
function send(r,event){if(!r.closed&&r.dc?.readyState==="open")r.dc.send(JSON.stringify(event));}
async function hangup(id){if(id)try{await http.post(BASE+"/hangup",{reservation_id:id},{timeout:12000});}catch{/* peer is already closed */}}
function dispose(r){
 if(!r||r.closed)return;
 r.closed=true;clearTimeout(r.timer);
 try{r.dc?.close();}catch{}
 try{r.pc?.close();}catch{}
 r.stream?.getTracks().forEach(t=>t.stop());
 if(r.audio){r.audio.pause();r.audio.srcObject=null;}
 if(r.reservation)void hangup(r.reservation);
}
export default function RealtimeVoicePanel({onAction,onBeforeStart,onActiveChange}){
 const [available,setAvailable]=useState(null),[active,setActive]=useState(false),[note,setNote]=useState(""),[needAudio,setNeedAudio]=useState(false);
 const runtime=useRef(null),delegates=useRef({onAction,onBeforeStart,onActiveChange});
 useEffect(()=>{delegates.current={onAction,onBeforeStart,onActiveChange};});
 const stop=useCallback((message="Conversa encerrada.")=>{
  dispose(runtime.current);runtime.current=null;setActive(false);setNeedAudio(false);setNote(message);delegates.current.onActiveChange?.(false);
 },[]);
 useEffect(()=>{
  let mounted=true;
  http.get(BASE+"/status").then(({data})=>{if(mounted)setAvailable(data?.enabled===true);}).catch(()=>{if(mounted)setAvailable(false);});
  return()=>{mounted=false;dispose(runtime.current);runtime.current=null;delegates.current.onActiveChange?.(false);};
 },[]);
 async function start(){
  if(runtime.current||available!==true)return;
  if(!navigator.mediaDevices?.getUserMedia||!window.RTCPeerConnection){setNote("Seu navegador não oferece áudio WebRTC.");return;}
  if(!window.confirm("Iniciar voz conversacional em tempo real? O áudio e as consultas agregadas solicitadas serão processados pela OpenAI e podem gerar cobrança por uso. Não informe senhas, credenciais ou dados pessoais de terceiros. A sessão termina em até cinco minutos neste navegador."))return;
  delegates.current.onBeforeStart?.();
  const r=fresh();runtime.current=r;setActive(true);delegates.current.onActiveChange?.(true);setNote("Abrindo microfone…");
  try{
   r.stream=await navigator.mediaDevices.getUserMedia({audio:{echoCancellation:true,noiseSuppression:true,autoGainControl:true}});
   if(r.closed){r.stream.getTracks().forEach(t=>t.stop());return;}
   const pc=new RTCPeerConnection();r.pc=pc;const audio=new Audio();r.audio=audio;audio.autoplay=true;
   pc.ontrack=e=>{if(r.closed)return;audio.srcObject=e.streams[0]||new MediaStream([e.track]);audio.play().catch(()=>{if(!r.closed)setNeedAudio(true);});};
   pc.onconnectionstatechange=()=>{if(r.closed)return;if(pc.connectionState==="failed"||pc.connectionState==="disconnected")stop("Conexão de áudio interrompida. Ligue novamente.");};
   r.stream.getTracks().forEach(t=>pc.addTrack(t,r.stream));
   const dc=pc.createDataChannel("oai-events");r.dc=dc;
   dc.onopen=()=>{if(!r.closed)setNote("Conectada. Pode falar e interromper naturalmente.");};
   dc.onmessage=async e=>{
    if(r.closed)return;let event;try{event=JSON.parse(e.data);}catch{return;}
    if(event.type==="input_audio_buffer.speech_started")setNote("Ouvindo você…");
    if(event.type==="response.created")setNote("Respondendo…");
    if(event.type==="error"){stop("A sessão de voz retornou erro. Confira a configuração e tente novamente.");return;}
    if(event.type!=="response.done"||event.response?.status!=="completed")return;
    const calls=(event.response.output||[]).filter(x=>x.type==="function_call"&&typeof x.call_id==="string"&&!r.seen.has(x.call_id));
    if(!calls.length){setNote("Pode continuar falando.");return;}
    for(const call of calls){
     if(r.closed)return;r.seen.add(call.call_id);
     let output;
     try{
      const args=JSON.parse(call.arguments||"{}");
      if(call.name==="end_call"){stop();return;}
      output=await delegates.current.onAction?.(call.name,args)||{ok:false,error:"Ferramenta indisponível."};
     }catch{output={ok:false,error:"Não consegui confirmar a operação."};}
     send(r,{type:"conversation.item.create",item:{type:"function_call_output",call_id:call.call_id,output:JSON.stringify(output)}});
    }
    send(r,{type:"response.create"});
   };
   const offer=await pc.createOffer();await pc.setLocalDescription(offer);
   if(r.closed)return;
   setNote("Conectando à voz em tempo real…");
   const {data}=await http.post(BASE+"/session",{sdp:pc.localDescription.sdp,consent:true},{timeout:35000});
   r.reservation=data?.reservation_id;
   if(r.closed){void hangup(r.reservation);return;}
   if(!r.reservation||typeof data?.sdp!=="string")throw new Error("Resposta de conexão inválida.");
   await pc.setRemoteDescription({type:"answer",sdp:data.sdp});
   r.timer=setTimeout(()=>{if(!r.closed)stop("Sessão encerrada pelo limite de cinco minutos.");},Math.min(300,Number(data.max_seconds)||300)*1000);
  }catch(error){if(!r.closed)stop(requestError(error,error?.name==="NotAllowedError"?"Microfone não autorizado.":"Não foi possível conectar a voz em tempo real."));}
 }
 return <div className="atr-ai-realtime" data-testid="atr-realtime-panel">
  <strong>Voz conversacional em tempo real</strong>
  {available===true?<button type="button" onClick={active?()=>stop():start}>{active?<PhoneOff size={16}/>:<Phone size={16}/>} {active?"Encerrar ligação":"Ligar para Músi"}</button>:<small>{available===null?"Verificando configuração…":"Aguardando autorização de uso e configuração da API."}</small>}
  {note&&<small role="status">{note}</small>}
  {needAudio&&<button type="button" onClick={()=>runtime.current?.audio?.play().then(()=>setNeedAudio(false)).catch(()=>{})}>Ouvir resposta</button>}
 </div>;
}
