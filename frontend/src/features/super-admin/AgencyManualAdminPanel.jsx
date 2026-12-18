import React,{useState} from "react";
import {http, requestError} from "@/lib/api";

const reasonList=[
 ["verified_request","Solicitação validada"],
 ["review","Revisão administrativa"],
 ["end_access","Encerramento de acesso"],
];
const endpoint=(tenant)=>"/admin/agency-manual?tenant="+encodeURIComponent(tenant);
const fmt=(time)=>new Intl.DateTimeFormat("pt-BR",{dateStyle:"short",timeStyle:"short"}).format(new Date(time));

export default function AgencyManualAdminPanel({companies=[]}){
 const [target,setTarget]=useState(""),[state,setState]=useState(null),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState(""),[expiry,setExpiry]=useState(""),[reason,setReason]=useState("");
 const company=companies.find(item=>item.id===target);
 const ready=company&&state?.tenant_id===target;
 const label=state?.active?"Ativa":state?.grant?.revoked_at?"Revogada":state?.grant?"Vencida":"Sem liberação manual";
 const reset=(id)=>{setTarget(id);setState(null);setExpiry("");setReason("");setError("");setNotice("");};
 const load=async()=>{
  if(!company||busy)return;
  setBusy(true);setError("");setNotice("");setState(null);
  try{
   const {data}=await http.get(endpoint(target));
   if(data?.tenant_id!==target)throw new Error("unmatched tenant");
   setState(data);
  }catch(e){setError(requestError(e,"Não foi possível consultar a liberação manual."));}
  finally{setBusy(false);}
 };
 const apply=async(command)=>{
  if(!ready||busy||!reason)return;
  let until=null;
  if(command==="grant"){
   const at=new Date(expiry),end=at.getTime(),now=Date.now();
   if(!Number.isFinite(end)||end<=now||end>now+365*86400000){setError("Escolha uma data futura, com no máximo 365 dias.");return;}
   until=at.toISOString();
  }
  const action=command==="grant"?"Liberar Gestão da Agência até "+fmt(until):"Revogar a liberação manual da Gestão da Agência";
  if(!window.confirm(action+"?\nEmpresa: "+company.name+"\nNão altera pagamentos nem assinatura."))return;
  setBusy(true);setError("");setNotice("");
  try{
   const {data}=await http.post(endpoint(target),{command,version:state.version,expiry:until,reason});
   if(data?.tenant_id!==target)throw new Error("unmatched tenant");
   setState(data);setReason("");setExpiry("");
   setNotice(command==="grant"?"Liberação manual registrada com auditoria.":"Liberação manual revogada com auditoria.");
  }catch(e){
   // Even after a network failure the mutation could have succeeded. Read first, don't replay.
   setState(null);setError(requestError(e,"A ação não pôde ser confirmada. Consulte a empresa antes de tentar novamente."));
  }finally{setBusy(false);}
 };
 return <section className="min-w-0 rounded-xl border border-border bg-card p-4 sm:p-5" data-testid="agency-manual-admin">
  <h2 className="font-display text-lg font-semibold">Gestão da Agência: liberação manual</h2>
  <p className="mt-1 text-sm text-muted-foreground">Escolha uma empresa para consultar ou liberar por prazo. Não gera cobrança nem altera o plano. Uma assinatura elegível continua valendo mesmo após a revogação manual.</p>
  <fieldset disabled={busy} className="mt-4 grid gap-3 md:grid-cols-[minmax(0,1fr)_auto]">
   <label className="min-w-0 text-sm">Empresa
    <select value={target} onChange={e=>reset(e.target.value)} className="mt-1 block w-full min-w-0 rounded-md border border-border bg-background p-2" aria-label="Empresa da liberação manual">
     <option value="">Selecione uma empresa</option>
     {companies.map(item=><option value={item.id} key={item.id}>{item.name}</option>)}
    </select>
   </label>
   <button type="button" onClick={load} disabled={!company} className="self-end rounded-md border border-border px-3 py-2 text-sm disabled:opacity-50">Consultar empresa</button>
  </fieldset>
  {busy&&<p role="status" className="mt-2 text-sm">Consultando controle de acesso…</p>}
  {error&&<p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
  {notice&&<p role="status" className="mt-3 text-sm">{notice}</p>}
  {ready&&<div className="mt-3 rounded-lg border border-border p-3">
   <p className="text-sm"><strong>{company.name}:</strong> {label}{state.grant?.expires_at?` · validade: ${fmt(state.grant.expires_at)}`:""}</p>
   {!state.tenant_active&&<p className="mt-2 text-sm text-muted-foreground">Empresa inativa. Uma nova liberação não é permitida.</p>}
   <fieldset disabled={busy} className="mt-3 grid gap-3 sm:grid-cols-2">
    <label className="text-sm">Validade (horário deste dispositivo)
      <input className="mt-1 block w-full min-w-0 rounded-md border border-border bg-background p-2" type="datetime-local" value={expiry} onChange={e=>setExpiry(e.target.value)}/>
    </label>
    <label className="text-sm">Motivo
      <select className="mt-1 block w-full rounded-md border border-border bg-background p-2" value={reason} onChange={e=>setReason(e.target.value)}>
       <option value="">Selecione o motivo</option>{reasonList.map(([key,text])=><option key={key} value={key}>{text}</option>)}
      </select>
    </label>
    <div className="flex flex-wrap gap-2 sm:col-span-2">
     <button type="button" disabled={!reason||!expiry||!state.tenant_active} onClick={()=>apply("grant")} className="rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{state.active?"Atualizar validade":"Liberar acesso manual"}</button>
     <button type="button" disabled={!reason||!state.active} onClick={()=>apply("revoke")} className="rounded-md border border-border px-3 py-2 text-sm font-medium disabled:opacity-50">Revogar acesso manual</button>
    </div>
   </fieldset>
  </div>}
 </section>;
}
