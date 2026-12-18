import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";

import {agencyStatusTenant} from "../_shared/agency-pilot-rollout.mjs";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info","Access-Control-Allow-Methods":"GET, OPTIONS"};
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{
 status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Authorization"}
});
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="GET"||req.body!==null)return json({allowed:false},405);
 const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({allowed:false,error:agencyAccessError(401)},401);
 try{
  const base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY");
  if(!base||!anon)return json({allowed:false,error:agencyAccessError(503)},503);
  const caller=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:identity,error}=await caller.auth.getUser(token);
  if(error||!identity.user)return json({allowed:false,error:agencyAccessError(401)},401);
  const result=await enforceAgencyAccess({token,actorId:identity.user.id,expectedTenant:agencyStatusTenant(Deno.env.get("AGENCY_ACCESS_MODE")),permission:"crm.read",scope:"status"});
  return result.status===200?json({allowed:true,tenant_id:result.tenantId},200):
    json({allowed:false,error:agencyAccessError(result.status)},result.status);
 }catch{return json({allowed:false,error:agencyAccessError(503)},503);}
});
