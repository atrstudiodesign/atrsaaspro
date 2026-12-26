import { useEffect,useState } from "react";
import { useAuth } from "@/context/AuthContext";
import AcquisitionCentral from "@/features/operations-dashboard/AcquisitionCentral";

const fmt=value=>Number.isSafeInteger(value)&&value>=0?value.toLocaleString("pt-BR"):"—";
const date=value=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"})+" (Brasília)":"Não confirmada";
const OWNER="3137dca3-ea84-4ef8-a78e-f8390800a843",TENANT="d400a7f3-caa7-49f8-821d-0ead9302612b";
export default function OsCommandPanel(){
 const {user,accessToken}=useAuth();
 const permitted=user?.id===OWNER&&user?.is_super_admin===true&&String(user?.email||"").toLowerCase()==="tramposshop@gmail.com"&&(user?.tenant_id||user?.tenant?.id)===TENANT&&["owner","admin"].includes(user?.role)&&Boolean(accessToken);
 return permitted?<Panel key={user.id+":"+user.tenant_id} token={accessToken}/>:<p role="status" className="rounded-lg border border-border p-3 text-xs">Consulta ATR OS restrita ao Super Admin autorizado na empresa ATR ativa.</p>;
}
function Panel({token}){
 const [attempt,setAttempt]=useState(0),[state,setState]=useState({status:"loading",data:null});
 useEffect(()=>{
  const controller=new AbortController();
  setState({status:"loading",data:null});
  fetch("/api/os-command-center",{headers:{Authorization:"Bearer "+token},cache:"no-store",signal:controller.signal}).then(async response=>{
   if(!response.ok)throw Error(response.status===429?"rate":response.status===401||response.status===403?"forbidden":"unavailable");
   const data=await response.json();
   if(data?.source!=="ATR_OS"||data?.project!=="akcmkokhfolwtiofcagj"||data?.status!=="ok")throw Error("unavailable");
   if(!controller.signal.aborted)setState({status:"ready",data});
  }).catch(error=>{if(!controller.signal.aborted)setState({status:error.message||"unavailable",data:null});});
  return()=>controller.abort();
 },[attempt,token]);
 const d=state.data;
 const cards=[
  ["Empresas cadastradas","companies_registered","Total cadastrado, não representa clientes pagantes."],
  ["Empresas habilitadas","companies_enabled","Cadastro ativo na base operacional."],
  ["Registros de assinatura","subscription_records","Total de registros; não deduz receita."],
  ["Empresas com assinatura","companies_with_subscription","Empresas distintas vinculadas."],
  ["Status active","active_status","Situação cadastral registrada; pagamento não conciliado."],
  ["Status trialing","trialing_status","Registro em trial, vigente ou não."],
  ["Trials vigentes","trial_valid","Empresa habilitada, status trialing e data de fim futura."],
  ["Status past_due","past_due_status","Registro em atraso; não é valor financeiro."],
  ["Status canceled","canceled_status","Assinatura cancelada."],
  ["Status suspended","suspended_status","Assinatura suspensa."],
  ["Empresas ambíguas","ambiguous_companies","Mais de um registro; não entram nas contagens por status."],
  ["Registros sem empresa","unlinked_records","Sem vínculo confirmado à empresa."]
 ];
 return <div className="space-y-4">
  <section className="space-y-3 rounded-xl border border-border bg-card p-4" aria-label="Assinaturas e empresas ATR OS">
   <div className="flex flex-wrap items-center justify-between gap-3">
    <div><h2 className="font-display text-lg font-semibold">ATR OS · Empresas e assinaturas</h2><p className="text-xs text-muted-foreground">Fonte: Supabase ATR OS · registros agregados, sem dados pessoais ou valores presumidos.</p></div>
    <button type="button" disabled={state.status==="loading"} onClick={()=>setAttempt(x=>x+1)} className="rounded-md border border-border px-3 py-2 text-sm font-medium disabled:opacity-50">Atualizar operação</button>
   </div>
   <p role="status" className="text-xs text-muted-foreground">{state.status==="ready"?"Consulta confirmada":state.status==="loading"?"Consultando base ATR OS…":state.status==="rate"?"Aguarde o limite de atualização":state.status==="forbidden"?"Sessão/empresa não autorizada":"Ponte de leitura ATR OS ainda não confirmada"} · Coleta: {date(d?.checked_at)}</p>
   <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">{cards.map(([label,key,description])=><article key={key} className="rounded-lg border border-border p-3 min-w-0"><h3 className="text-xs text-muted-foreground">{label}</h3><strong className="text-xl">{fmt(d?.[key])}</strong><p className="text-xs text-muted-foreground">{description}</p></article>)}</div>
   <p className="text-xs text-muted-foreground">Receita mensal e Asaas: não conciliados neste painel. Nenhum valor é estimado; os dados abaixo de aquisição Google não são somados às assinaturas.</p>
  </section>
  <AcquisitionCentral asset="os"/>
 </div>;
}
