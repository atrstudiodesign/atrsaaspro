import {useEffect,useRef,useState} from "react";
import {useAuth} from "@/context/AuthContext";
import {FUNCTIONS_BASE} from "@/lib/runtimeConfig";

const enabled=process.env.REACT_APP_AGENCY_COMMERCIAL_AUDIT_AI==="true";

function actionFrom(data){
 if(data?.action===null)return null;
 const item=data?.action;
 if(!item||!["NO_CLOSE_DATE","NO_LINKED_CLIENT","NO_POSITIVE_VALUE"].includes(item.code)||typeof item.title!=="string"||typeof item.detail!=="string"||
    item.title.length>160||item.detail.length>600||!item.title.trim()||!item.detail.trim())throw new Error("invalid_result");
 return {title:item.title,detail:item.detail};
}
export function AgencyCommercialAuditAi(){
 const {accessToken}=useAuth();
 const request=useRef(null);
 const [confirmed,setConfirmed]=useState(false),[pending,setPending]=useState(false),[output,setOutput]=useState(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const ask=async()=>{
  if(!confirmed||!accessToken||request.current)return;
  const ctrl=new AbortController();
  request.current=ctrl;setPending(true);setConfirmed(false);setOutput(null);
  try{
   const response=await fetch(FUNCTIONS_BASE+"/agency-commercial-audit-ai",{
    method:"POST",headers:{Authorization:"Bearer "+accessToken,"Content-Type":"application/json"},
    body:JSON.stringify({confirm:true}),cache:"no-store",signal:ctrl.signal
   });
   if(ctrl.signal.aborted)return;
   if(response.status===429){setOutput({message:"Limite de auditoria por IA atingido. Use a auditoria padrão enquanto isso."});return;}
   if(!response.ok){setOutput({message:"Auditoria por IA indisponível para esta empresa ou perfil."});return;}
   const data=await response.json();
   if(ctrl.signal.aborted)return;
   const action=actionFrom(data);
   setOutput(action??{message:"Nenhuma prioridade adicional foi sugerida."});
  }catch(_){if(!ctrl.signal.aborted)setOutput({message:"Não foi possível gerar a recomendação agora."});}
  finally{if(request.current===ctrl){request.current=null;if(!ctrl.signal.aborted)setPending(false);}}
 };
 if(!enabled||!accessToken)return null;
 return <section className="space-y-2 rounded-lg border border-border p-3" aria-label="Auditoria comercial por IA">
  <h3 className="font-semibold">Prioridade sugerida por IA</h3>
  <p className="text-sm text-muted-foreground">Opcional. Usa apenas indicadores agregados, sem nomes, contatos, notas, custos ou valores de clientes. Não altera registros.</p>
  <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={confirmed} disabled={pending} onChange={e=>setConfirmed(e.target.checked)}/> Autorizo esta consulta</label>
  <button type="button" className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50" disabled={!confirmed||pending} onClick={ask}>{pending?"Consultando…":"Gerar recomendação"}</button>
  <div aria-live="polite">{output&&(output.title?<><strong>{output.title}</strong><p>{output.detail}</p></>:<p>{output.message}</p>)}</div>
 </section>;
}
