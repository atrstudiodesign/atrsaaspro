import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import {agencyAccessMode,agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";

const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, content-type", "Access-Control-Allow-Methods": "GET, POST, OPTIONS" };
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {status, headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const columns = "id,questionnaire_version,scores,created_at";
const pilots = Deno.env.get("AGENCY_DIAGNOSTIC_TEST_TENANT_ID");
Deno.serve(async req => {
 if (req.method === "OPTIONS") return new Response(null,{status:204,headers:cors});
 const entitled=agencyAccessMode();
 if (!pilots&&!entitled) return json({error:"Histórico não habilitado."},404);
 if (req.method !== "GET" && req.method !== "POST") return json({error:"Método indisponível."},405);
 const token = req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if (!token) return json({error:"Sessão necessária."},401);
 try {
  const a = createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const identity = await a.auth.getUser(token);
  if (identity.error || !identity.data.user) return json({error:"Sessão inválida."},401);
  const userId = identity.data.user.id;
  const expectedTenant=new URL(req.url).searchParams.get("tenant");
  let tid: string;
  if(entitled){
   const isRead=req.method==="GET";
   const access=await enforceAgencyAccess({token,actorId:userId,expectedTenant,
     permission:isRead?"crm.read":"crm.write",scope:isRead?"history_read":"history_write"});
   if(access.status!==200)return json({error:agencyAccessError(access.status)},access.status);
   tid=access.tenantId;
  }else{
   const profile = await a.from("profiles").select("tenant_id,active_tenant_id").eq("id",userId).maybeSingle();
   if (profile.error) throw profile.error;
   const activeId = profile.data?.active_tenant_id || profile.data?.tenant_id;
   if (!activeId || activeId!==pilots || activeId!==expectedTenant) return json({error:"Empresa indisponível."},403);
   const current = await a.from("tenant_memberships").select("role,permissions").eq("tenant_id",activeId).eq("user_id",userId).eq("is_active",true).maybeSingle();
   if (current.error) throw current.error;
   const member=current.data;
   if (!member || member.role==="client" || (!["owner","admin"].includes(member.role) && member.permissions?.["crm.write"]!==true)) return json({error:"Sem permissão."},403);
   tid=activeId;
  }
  if (req.method==="GET") {
   const {data,error}=await a.from("agency_diagnostic_history").select(columns).eq("tenant_id",tid).order("created_at",{ascending:false}).order("id",{ascending:false}).limit(12);
   if(error) throw error;
   return json({records:data});
  }
  const raw=await req.text();
  if(raw.length>2048)return json({error:"Avaliação inválida."},400);
  let payload;try{payload=JSON.parse(raw)}catch{return json({error:"Avaliação inválida."},400)}
  const answers=payload?.answers;
  if(payload?.version!==1 || !Array.isArray(answers) || answers.length!==30 || answers.some((x:unknown)=>typeof x!=="number"||!Number.isInteger(x)||x<0||x>4))return json({error:"Informe as 30 respostas."},400);
  const scores=Array.from({length:6},(_,i)=>answers.slice(i*5,i*5+5).reduce((sum:number,x:number)=>sum+x,0)*5);
  const {data,error}=await a.from("agency_diagnostic_history").insert({tenant_id:tid,questionnaire_version:1,scores}).select(columns).single();
  if(error) throw error;
  return json({record:data},201);
 } catch {
  return json({error:"Não foi possível consultar ou gravar o histórico."},500);
 }
});