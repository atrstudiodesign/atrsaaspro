import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";
import {agencyPilotTenant} from "../_shared/agency-pilot-rollout.mjs";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info","Access-Control-Allow-Methods":"GET, OPTIONS"};
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{
 status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Authorization"}
});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="GET"||req.body!==null||new URL(req.url).search)return json({error:"Requisição inválida."},400);
 const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({error:agencyAccessError(401)},401);
 try{
  const base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!base||!anon||!service)return json({error:agencyAccessError(503)},503);
  const opts={auth:{persistSession:false,autoRefreshToken:false}};
  const caller=createClient(base,anon,{...opts,global:{headers:{Authorization:"Bearer "+token}}});
  const {data:identity,error}=await caller.auth.getUser(token);
  if(error||!identity.user)return json({error:agencyAccessError(401)},401);
  const result=await enforceAgencyAccess({token,actorId:identity.user.id,expectedTenant:agencyPilotTenant,permission:"crm.read",scope:"status"});
  if(result.status!==200)return json({error:agencyAccessError(result.status)},result.status);
  const checks=await Promise.all(["finance.read","projects.read"].map(permission_key=>caller.rpc("tenant_has_permission",{target_tenant:result.tenantId,permission_key})));
  const allowFinance=checks.every(check=>!check.error&&check.data===true);
  const trusted=createClient(base,service,opts);
  const data=await trusted.rpc("agency_flow_evidence_v1",{p_tenant:result.tenantId,p_financial:allowFinance});
  if(data.error||!data.data)return json({error:agencyAccessError(503)},503);
  return json({tenant_id:result.tenantId,...data.data},200);
 }catch{return json({error:agencyAccessError(503)},503);}
});
