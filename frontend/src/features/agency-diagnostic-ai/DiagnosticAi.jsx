import {useEffect,useRef,useState} from "react";
import {useAuth} from "@/context/AuthContext";
import {FUNCTIONS_BASE} from "@/lib/runtimeConfig";
import {agencyPilotEnabled} from "@/features/agency-pilot/AgencyPilot";

export function DiagnosticAi({assessmentId}){
 const {user,accessToken}=useAuth();
 if(process.env.REACT_APP_AGENCY_DIAGNOSTIC_AI!=="true"||!agencyPilotEnabled(user)||!assessmentId||!accessToken||!FUNCTIONS_BASE)return null;
 return <AiRequest key={user.tenant_id+":"+user.id+":"+assessmentId} assessmentId={assessmentId} tenantId={user.tenant_id} token={accessToken}/>;
}
function AiRequest({assessmentId,tenantId,token}){
 const [permission,setPermission]=useState(false),[busy,setBusy]=useState(false),[actions,setActions]=useState([]),[status,setStatus]=useState("");
 const inflight=useRef(null);
 useEffect(()=>()=>{inflight.current?.abort();inflight.current=null;},[token]);
 async function run(){
  if(!permission||inflight.current||actions.length)return;
  const controller=new AbortController();
  inflight.current=controller;
  setBusy(true);setStatus("");
  try{
   const params=new URLSearchParams({assessment:assessmentId,tenant:tenantId});
   const r=await fetch(FUNCTIONS_BASE+"/agency-diagnostic-ai?"+params,{method:"POST",headers:{Authorization:"Bearer "+token},signal:controller.signal});
   if(controller.signal.aborted)return;
   if(r.status===429){setStatus("Limite de tentativas de hoje atingido (UTC). Use as prioridades acima.");return;}
   if(!r.ok)throw new Error("indisponível");
   const data=await r.json();
   if(controller.signal.aborted)return;
   if(!Array.isArray(data.actions)||data.actions.length<1||data.actions.length>3||data.actions.some(x=>typeof x!=="string"||x.length>160))throw new Error("resposta inválida");
   setActions(data.actions);
  }catch{if(!controller.signal.aborted)setStatus("IA indisponível. As prioridades acima continuam disponíveis.");}
  finally{if(inflight.current===controller){inflight.current=null;setBusy(false);}}
 }
 return <section aria-labelledby="agency-ai-title" className="space-y-2 border-t border-border pt-3">
  <h4 id="agency-ai-title" className="font-semibold">Sugestões com IA (opcional)</h4>
  <p className="text-sm text-muted-foreground">A IA recebe apenas a versão e as pontuações dos pilares, com opções de ações. Não recebe respostas individuais, nomes nem dados de clientes. Limite de três tentativas por empresa por dia (UTC).</p>
  {!actions.length&&<><label className="block text-sm"><input type="checkbox" checked={permission} onChange={e=>setPermission(e.target.checked)}/> Concordo com o envio dessas pontuações ao Gemini.</label>
  <button type="button" disabled={!permission||busy} onClick={run} className="rounded-md border border-border px-3 py-2 disabled:opacity-50">{busy?"Gerando…":"Gerar recomendações"}</button></>}
  {status&&<p role="status">{status}</p>}
  {!!actions.length&&<ol className="list-decimal space-y-1 pl-5 text-sm">{actions.map(x=><li key={x}>{x}</li>)}</ol>}
 </section>;
}
