import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {agencyPilotTenant} from "../_shared/agency-pilot-rollout.mjs";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,apikey,x-client-info,content-type","Access-Control-Allow-Methods":"GET, POST, OPTIONS"};
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Authorization"}});
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const reasonCodes=new Set(["verified_request","review","end_access"]);
async function body(req:Request){
 if(!req.body||!/^application\/json(?:\s*;|$)/i.test(req.headers.get("content-type")||""))return null;
 const reader=req.body.getReader(),decoder=new TextDecoder("utf-8",{fatal:true});
 let size=0,text="";
 try{
  while(true){const next=await reader.read();if(next.done)break;
   size+=next.value.byteLength;if(size>1600){await reader.cancel();return null;}
   text+=decoder.decode(next.value,{stream:true});
  }
  const data=JSON.parse(text+decoder.decode());
  return data&&typeof data==="object"&&!Array.isArray(data)?data:null;
 }catch{return null;}finally{reader.releaseLock();}
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(Deno.env.get("AGENCY_MANUAL_ADMIN")!=="atr-only")return json({error:"Controle indisponível."},404);
 if(req.method!=="GET"&&req.method!=="POST")return json({error:"Método indisponível."},405);
 const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({error:"Sessão necessária."},401);
 const params=new URL(req.url).searchParams,tenant=params.get("tenant");
 if(!tenant||!uuid.test(tenant)||params.getAll("tenant").length!==1)return json({error:"Selecione uma empresa válida."},400);
 if(tenant.toLowerCase()!==agencyPilotTenant)return json({error:"Empresa indisponível."},404);
 let args={p_tenant:agencyPilotTenant,p_command:"read",p_expected:null as string|null,p_expiry:null as string|null,p_reason:null as string|null};
 if(req.method==="POST"){
  const input=await body(req);
  if(!input||!["grant","revoke"].includes(input.command)||
   typeof input.version!=="string"||!/^(?:none|[a-f0-9]{32})$/.test(input.version)||
   !reasonCodes.has(input.reason)||
   (input.command==="grant"&&(typeof input.expiry!=="string"||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(input.expiry)||!Number.isFinite(Date.parse(input.expiry))))||
   (input.command==="revoke"&&input.expiry!=null)
  )return json({error:"Confira a ação, a validade e o motivo."},400);
  args={...args,p_command:input.command,p_expected:input.version,p_expiry:input.expiry??null,p_reason:input.reason};
 }
 try{
  const base=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!base||!anon||!service)return json({error:"Controle indisponível."},503);
  const caller=createClient(base,anon,{auth:{persistSession:false,autoRefreshToken:false},global:{headers:{Authorization:`Bearer ${token}`}}});
  const {data:identity,error:identityError}=await caller.auth.getUser(token);
  if(identityError||!identity.user)return json({error:"Sessão inválida."},401);
  const trusted=createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data,error}=await trusted.rpc("agency_admin_manual_v1",{...args,p_actor:identity.user.id});
  if(error||!data)return json({error:"Não foi possível confirmar a ação."},503);
  const messages:Record<number,string>={400:"Confira os campos.",403:"Controle exclusivo do Super Admin autorizado.",404:"Empresa indisponível.",409:"A situação mudou ou a ação não é válida. Atualize a consulta.",429:"Limite temporário atingido. Tente em instantes."};
  return data.status===200?json(data,200):messages[data.status]?json({error:messages[data.status]},data.status):json({error:"Controle indisponível."},503);
 }catch{return json({error:"Controle indisponível."},503);}
});
