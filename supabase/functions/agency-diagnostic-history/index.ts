import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";

import {agencyPilotTenant} from "../_shared/agency-pilot-rollout.mjs";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Authorization"}});
const columns = "id,questionnaire_version,scores,created_at";

async function readEvaluation(req:Request){
 if(!req.body||!req.headers.get("content-type")?.match(/^application\/json(?:\s*;|$)/i))return null;
 const reader=req.body.getReader();
 const decoder=new TextDecoder("utf-8",{fatal:true});
 let bytes=0,raw="";
 try{
  for(;;){
   const chunk=await reader.read();
   if(chunk.done)break;
   bytes+=chunk.value.byteLength;
   if(bytes>2048){void reader.cancel().catch(()=>{});return null;}
   raw+=decoder.decode(chunk.value,{stream:true});
  }
  const data=JSON.parse(raw+decoder.decode());
  return data&&typeof data==="object"&&!Array.isArray(data)?data:null;
 }catch{return null;}
 finally{reader.releaseLock();}
}
Deno.serve(async req => {
 if (req.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
 if (req.method !== "GET" && req.method !== "POST") return json({error:"Método indisponível."},405);
 const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if (!token) return json({error:"Sessão necessária."},401);
 try {
  const a = createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const identity = await a.auth.getUser(token);
  if (identity.error || !identity.data.user) return json({error:"Sessão inválida."},401);
  const userId = identity.data.user.id;
  const params=new URL(req.url).searchParams;
  const requested=params.getAll("tenant");
  if(requested.length!==1||params.size!==1||requested[0]!==agencyPilotTenant)return json({error:"Empresa indisponível."},403);
  const isRead=req.method==="GET";
  const access=await enforceAgencyAccess({token,actorId:userId,expectedTenant:agencyPilotTenant,
    permission:isRead?"crm.read":"crm.write",scope:isRead?"history_read":"history_write"});
  if(access.status!==200)return json({error:agencyAccessError(access.status)},access.status);
  const tid=access.tenantId;
  if (req.method==="GET") {
   const {data,error}=await a.from("agency_diagnostic_history").select(columns).eq("tenant_id",tid).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(12);
   if(error) throw error;
   return json({records:data});
  }
  const payload=await readEvaluation(req);
  const answers=payload?.answers;
  if(!payload||Object.keys(payload).length!==2||payload.version!==1 || !Array.isArray(answers) || answers.length!==30 || answers.some((x:unknown)=>typeof x!=="number"||!Number.isInteger(x)||x<0||x>4))return json({error:"Informe as 30 respostas."},400);
  const scores=Array.from({length:6},(_,i)=>answers.slice(i*5,i*5+5).reduce((sum:number,x:number)=>sum+x,0)*5);
  const {data,error}=await a.from("agency_diagnostic_history").insert({tenant_id:tid,questionnaire_version:1,scores}).select(columns).single();
  if(error) throw error;
  return json({record:data},201);
 } catch {
  return json({error:"Não foi possível consultar ou gravar o histórico."},500);
 }
});