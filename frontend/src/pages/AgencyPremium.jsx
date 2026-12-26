import {PageHeader} from "@/components/ui-kit";
import {useEffect,useState} from "react";
import {Link} from "react-router-dom";
import {useAuth} from "@/context/AuthContext";
import {http} from "@/lib/api";
import {FUNCTIONS_BASE} from "@/lib/runtimeConfig";
import {CRM_STAGES} from "@/features/crm-overview/model.mjs";
import {AgencyWorkspace} from "@/features/agency-pilot/AgencyWorkspace";
import {scopedRows,granted} from "@/features/agency-pilot/premium-scope.mjs";

const buildEnabled=process.env.REACT_APP_AGENCY_PREMIUM==="true";
const pilotTenant=process.env.REACT_APP_AGENCY_PREMIUM_TENANT_ID;
const fields=["id","title","client_id","client","stage","expected_close","value","currency"];
const projectOpportunity=row=>Object.fromEntries(fields.map(k=>[k,row[k]]));

function AgencyForScope({user,accessToken}){
 const [result,setResult]=useState(null),[attempt,setAttempt]=useState(0);
 const tenantId=user.tenant_id;
 useEffect(()=>{
  const controller=new AbortController();
  const signal=controller.signal;
  const load=async()=>{
   try{
    const response=await fetch(FUNCTIONS_BASE+"/agency-access",{headers:{Authorization:"Bearer "+accessToken},cache:"no-store",signal});
    const data=await response.json().catch(()=>null);
    if(signal.aborted)return;
    if(!granted(response.status,data,tenantId)){
     setResult({state:[401,403,404].includes(response.status)?"denied":"unavailable"});return;
    }
    const sources=await Promise.allSettled(["/opportunities","/leads","/commercial/proposals","/commercial/contracts"].map(path=>http.get(path,{signal,params:{agency_view:"premium"}})));
    if(signal.aborted)return;
    const [opps,leads,proposals,contracts]=sources.map(x=>x.status==="fulfilled"?scopedRows(x.value.data,tenantId):null);
    setResult({state:"allowed",opps:opps?.map(projectOpportunity),leads:leads?.length??null,proposals:proposals?.length??null,contracts:contracts?.length??null,linked:proposals?.filter(x=>!!x.opportunity_id).length??null});
   }catch(_){if(!signal.aborted)setResult({state:"unavailable"});}
  };
  load();
  return()=>controller.abort();
 },[accessToken,attempt,tenantId]);
 if(!result)return <p role="status">Verificando a liberação da empresa ativa…</p>;
 if(result.state==="denied")return <section className="atr-reference-heading space-y-3" aria-labelledby="agency-premium-gate"><h1 id="agency-premium-gate" className="text-xl font-bold">Gestão da Agência</h1><p role="status">O módulo não está liberado para esta empresa ou perfil.</p><Link className="underline" to="/app/planos">Ver meu plano</Link></section>;
 if(result.state==="unavailable")return <div className="space-y-3"><p role="status">Não foi possível confirmar o acesso ao módulo.</p><button type="button" className="rounded-md border border-border p-2" onClick={()=>{setResult(null);setAttempt(n=>n+1);}}>Tentar novamente</button></div>;
 return <div data-testid="agency-premium-page" className="space-y-3"><PageHeader title="Gestão da Agência" subtitle="Simuladores, diagnóstico, academia e visão de execução da empresa ativa."/>
  <Link className="text-sm underline" to="/app/crm">Voltar ao CRM</Link>
  <AgencyWorkspace user={user} premium opportunities={result.opps??[]} stages={CRM_STAGES} loading={false} available={Array.isArray(result.opps)} leadsCount={result.leads} proposalsCount={result.proposals} contractsCount={result.contracts} linkedCount={result.linked} canCreate={user.effective_permissions?.["crm.write"]===true} />
 </div>;
}
export default function AgencyPremium(){
 const {user,accessToken}=useAuth();
 if(!buildEnabled||!pilotTenant||user?.tenant_id!==pilotTenant||user?.demo_active||!user?.id||!accessToken)return <section className="atr-reference-heading"><h1>Gestão da Agência</h1><p role="status">Gestão da Agência não disponível neste ambiente.</p></section>;
 // Never keep a previously granted view mounted across tenant or identity switches.
 return <AgencyForScope key={JSON.stringify([user.id,user.tenant_id])} user={user} accessToken={accessToken}/>;
}
