import {useEffect,useRef,useState} from "react";
import {Link} from "react-router-dom";
import {useAuth} from "@/context/AuthContext";
import {FUNCTIONS_BASE} from "@/lib/runtimeConfig";

const validCount=n=>Number.isSafeInteger(n)&&n>=0;
const validResult=(d,id)=>d?.tenant_id===id&&d.window_days===90&&
 [d.count_proposals,d.count_linked_proposals,d.count_signed_contracts].every(validCount)&&
 (d.receipt_access===true?validCount(d.count_receipts):d.receipt_access===false&&d.count_receipts===null);
export function AgencyFlowEvidence(){
 const {user,accessToken}=useAuth(),request=useRef(null);
 const [result,setResult]=useState(null),[busy,setBusy]=useState(false);
 const tenantId=user?.tenant_id;
 useEffect(()=>()=>request.current?.abort(),[]);
 const check=async()=>{
  if(!tenantId||!accessToken||request.current)return;
  const ctrl=new AbortController();request.current=ctrl;setBusy(true);setResult(null);
  try{
   const res=await fetch(FUNCTIONS_BASE+"/agency-flow-evidence",{headers:{Authorization:"Bearer "+accessToken},signal:ctrl.signal,cache:"no-store"});
   if(!res.ok){if(!ctrl.signal.aborted)setResult({error:res.status===429?"Limite temporário atingido.":"Sem confirmação da trilha nesta empresa."});return;}
   const d=await res.json();
   if(!ctrl.signal.aborted)setResult(validResult(d,tenantId)?d:{error:"Não foi possível validar a origem da trilha."});
  }catch(_){if(!ctrl.signal.aborted)setResult({error:"Não foi possível consultar a trilha agora."});}
  finally{if(request.current===ctrl){request.current=null;if(!ctrl.signal.aborted)setBusy(false);}}
 };
 const sameResult=result?.tenant_id===tenantId?result:null;
 return <section className="space-y-3 rounded-lg border border-border p-4" aria-label="Trilha comercial verificada">
  <h3 className="font-semibold">Da proposta ao recebimento</h3>
  <p className="text-sm text-muted-foreground">Rastreia os vínculos de propostas dos últimos 90 dias. Não cria contratos nem movimenta cobranças.</p>
  <button type="button" className="rounded-md border border-border px-3 py-2 text-sm font-semibold disabled:opacity-50" onClick={check} disabled={busy||!accessToken}>{busy?"Consultando…":"Verificar vínculos"}</button>
  <div aria-live="polite">{result?.error&&<p>{result.error}</p>}{sameResult&&<dl className="grid gap-2 sm:grid-cols-2">{[["Propostas não arquivadas",sameResult.count_proposals],["Ligadas a uma oportunidade",sameResult.count_linked_proposals],["Contratos assinados vinculados",sameResult.count_signed_contracts],["Recebimentos vinculados no Asaas",sameResult.receipt_access?sameResult.count_receipts:"Sem permissão para conferir"]].map(([label,value])=><div className="rounded border border-border p-2" key={label}><dt className="text-sm">{label}</dt><dd className="font-semibold">{value}</dd></div>)}</dl>}</div>
  <p className="text-sm text-muted-foreground">Recebimento é o status RECEIVED da última sincronização armazenada, sem duplicidade e com vínculo por projeto. Um zero nessa trilha não significa caixa zerado.</p>
  {sameResult?.receipt_access&&<Link className="text-sm underline" to="/app/financeiro">Abrir Financeiro</Link>}
 </section>;
}
