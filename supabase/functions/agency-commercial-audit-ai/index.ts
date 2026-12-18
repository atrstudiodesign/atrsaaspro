import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";
import {agencyPilotTenant} from "../_shared/agency-pilot-rollout.mjs";
import {chooseAuditAction} from "./model.mjs";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type,apikey,x-client-info","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{
 status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store","Vary":"Authorization"}
});
const reportError:Record<number,string>={
 429:"Limite de sugestões desta empresa atingido. Tente novamente mais tarde.",
 502:"Não foi possível gerar a sugestão. A auditoria manual continua disponível.",
 503:"Não foi possível confirmar os dados da auditoria."
};

async function validConsent(req:Request){
 if(!req.headers.get("content-type")?.match(/^application\/json(?:\s*;|$)/i)||!req.body)return false;
 const reader=req.body.getReader();
 const decoder=new TextDecoder("utf-8",{fatal:true});
 let total=0,out="";
 try{
  for(;;){
   const {value,done}=await reader.read();
   if(done)break;
   total+=value.byteLength;
   if(total>64){void reader.cancel().catch(()=>{});return false;}
   out+=decoder.decode(value,{stream:true});
  }
  const request=JSON.parse(out+decoder.decode());
  return request&&typeof request==="object"&&!Array.isArray(request)&&Object.keys(request).length===1&&request.confirm===true;
 }catch{return false;}
}

Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(Deno.env.get("AGENCY_COMMERCIAL_AUDIT_AI")!=="true")return json({error:"Recurso indisponível."},404);
 if(req.method!=="POST")return json({error:"Método indisponível."},405);
 const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({error:agencyAccessError(401)},401);
 if(new URL(req.url).search||!(await validConsent(req)))return json({error:"Confirme o uso de IA sem enviar dados adicionais."},400);
 const host=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const model=Deno.env.get("AGENCY_COMMERCIAL_AUDIT_GEMINI_MODEL");
 const apiKey=Deno.env.get("AGENCY_COMMERCIAL_AUDIT_GEMINI_KEY");
 if(!host||!anon||!service||!model||!/^gemini-[a-z0-9.-]{1,55}$/i.test(model)||!apiKey)return json({error:reportError[503]},503);
 try{
  const opts={auth:{persistSession:false,autoRefreshToken:false}};
  const caller=createClient(host,anon,opts);
  const {data:identity,error:authError}=await caller.auth.getUser(token);
  if(authError||!identity.user)return json({error:agencyAccessError(401)},401);
  const access=await enforceAgencyAccess({token,actorId:identity.user.id,expectedTenant:agencyPilotTenant,permission:"crm.write",scope:"commercial_audit_ai"});
  if(access.status!==200)return json({error:agencyAccessError(access.status)},access.status);
  const tenant=access.tenantId;
  const db=createClient(host,service,opts);
  const {data:counts,error:countError}=await db.rpc("agency_commercial_audit_counts_v1",{p_tenant:tenant});
  if(countError)return json({error:reportError[503]},503);
  const result=await chooseAuditAction({
   counts,
   reserve:async()=>{
    const {data,error}=await db.rpc("reserve_agency_commercial_audit_ai_v1",{p_tenant:tenant});
    if(error)throw error;
    return data;
   },
   generate:async(input:Array<{code:string;severity:string}>)=>{
    const responseSchema={type:"OBJECT",required:["code"],properties:{code:{type:"STRING",enum:input.map(x=>x.code)}}};
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
     method:"POST",
     signal:AbortSignal.timeout(10000),
     headers:{"Content-Type":"application/json","x-goog-api-key":apiKey},
     body:JSON.stringify({
      contents:[{parts:[{text:"Priorize uma pendência da lista. Selecione apenas um código fornecido. Use a gravidade como critério. Lista:"+JSON.stringify(input)}]}],
      generationConfig:{temperature:0,maxOutputTokens:1024,responseMimeType:"application/json",responseSchema}
     })
    });
    if(!response.ok)throw new Error("provider_unavailable");
    const result=await response.json();
    const content=result?.candidates?.[0]?.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text||"").join("");
    if(typeof content!=="string"||!content||content.length>256)throw new Error("provider_output_invalid");
    return JSON.parse(content);
   }
  });
  return json(result.status===200?{action:result.action}:{error:reportError[result.status]||reportError[503]},result.status);
 }catch{return json({error:reportError[503]},503);}
});
