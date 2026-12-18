import {createClient} from "https://esm.sh/@supabase/supabase-js@2";

type AgencyScope = "status" | "history_read" | "history_write" | "diagnostic_ai" | "commercial_audit_ai";
type AgencyPermission = "crm.read" | "crm.write";
type VerifyResult = {status:401|403|429|503} | {status:200;tenantId:string};
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
export const agencyAccessMode=()=>Deno.env.get("AGENCY_ACCESS_MODE")==="entitlement";
export const agencyAccessError=(status:number)=>({
 401:"Sessão necessária ou inválida.",
 403:"Gestão da Agência indisponível para esta empresa.",
 429:"Limite temporário atingido. Tente em instantes.",
 503:"Não foi possível confirmar o acesso."
} as Record<number,string>)[status]||"Gestão da Agência indisponível.";

export async function enforceAgencyAccess({
 token, actorId, expectedTenant, permission, scope,
}:{token:string;actorId:string;expectedTenant?:string|null;permission:AgencyPermission;scope:AgencyScope}):Promise<VerifyResult>{
 if(!token||!uuid.test(actorId))return {status:401};
 const base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!base||!anon||!service)return {status:503};
 try {
  const opts={auth:{persistSession:false,autoRefreshToken:false}};
  const caller=createClient(base,anon,{...opts,global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data:tenant,error}=await caller.rpc("agency_access_v1",{p_permission:permission});
  if(error)return {status:503};
  if(typeof tenant!=="string"||!uuid.test(tenant)||(expectedTenant!==undefined&&expectedTenant!==tenant))return {status:403};
  const serviceDb=createClient(base,service,opts);
  // actorId is from server-verified getUser(token), never from request parameters.
  const {data:allowed,error:limitError}=await serviceDb.rpc("agency_consume_access_limit_v1",{p_tenant:tenant,p_actor:actorId,p_scope:scope});
  if(limitError||typeof allowed!=="boolean")return {status:503};
  return allowed?{status:200,tenantId:tenant}:{status:429};
 }catch{return {status:503};}
}
