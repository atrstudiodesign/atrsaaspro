import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {buildModelInput,recommend} from "./model.mjs";
import {agencyAccessMode,agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status:number)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const fail:Record<number,string>={400:"Avaliação sem recomendações elegíveis.",429:"Limite de 3 tentativas por dia (UTC) atingido.",502:"Não foi possível gerar as sugestões.",503:"Recomendações indisponíveis."};
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 const entitled=agencyAccessMode();
 const pilot=Deno.env.get("AGENCY_DIAGNOSTIC_TEST_TENANT_ID");
 const model=Deno.env.get("AGENCY_DIAGNOSTIC_GEMINI_MODEL");
 if(Deno.env.get("AGENCY_DIAGNOSTIC_AI")!=="true"||(!pilot&&!entitled))return json({error:"Recurso indisponível."},404);
 if(!model||!/^gemini-[a-z0-9.-]{1,55}$/i.test(model))return json({error:fail[503]},503);
 if(req.method!=="POST")return json({error:"Método indisponível."},405);
 const token=req.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
 if(!token)return json({error:"Sessão necessária."},401);
 const params=new URL(req.url).searchParams, id=params.get("assessment"), expectedTenant=params.get("tenant");
 if(!id||!uuid.test(id)||!expectedTenant||(!entitled&&expectedTenant!==pilot)||req.body!==null)return json({error:"Avaliação indisponível."},400);
 try{
  const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:identity,error:authError}=await db.auth.getUser(token);
  if(authError||!identity.user)return json({error:"Sessão inválida."},401);
  const user=identity.user.id;
  let tenant: string;
  if(entitled){
   const access=await enforceAgencyAccess({token,actorId:user,expectedTenant,permission:"crm.write",scope:"diagnostic_ai"});
   if(access.status!==200)return json({error:agencyAccessError(access.status)},access.status);
   tenant=access.tenantId;
  }else{
   tenant=expectedTenant;
   const {data:profile,error:profileError}=await db.from("profiles").select("tenant_id,active_tenant_id").eq("id",user).maybeSingle();
   if(profileError)throw profileError;
   if((profile?.active_tenant_id||profile?.tenant_id)!==tenant)return json({error:"Empresa indisponível."},403);
   const {data:member,error:memberError}=await db.from("tenant_memberships").select("role,permissions").eq("tenant_id",tenant).eq("user_id",user).eq("is_active",true).maybeSingle();
   if(memberError)throw memberError;
   if(!member||member.role==="client"||(!["owner","admin"].includes(member.role)&&member.permissions?.["crm.write"]!==true))return json({error:"Sem permissão."},403);
  }
  const {data:assessment,error:resultError}=await db.from("agency_diagnostic_history").select("questionnaire_version,scores").eq("tenant_id",tenant).eq("id",id).maybeSingle();
  if(resultError)throw resultError;
  if(!assessment)return json({error:"Avaliação indisponível."},404);
  const input=buildModelInput(assessment.questionnaire_version,assessment.scores);
  if(!input)return json({error:fail[400]},400);
  const {data:settings,error:settingsError}=await db.from("platform_integrations").select("secret_refs").eq("provider","lead_hunter").maybeSingle();
  if(settingsError)throw settingsError;
  const name=settings?.secret_refs?.gemini_api_key;
  if(typeof name!=="string"||!name)return json({error:fail[503]},503);
  const {data:secret,error:secretError}=await db.rpc("read_integration_secret",{secret_name:name});
  if(secretError)throw secretError;
  const key=typeof secret==="string"?secret:secret?.secret_value;
  if(typeof key!=="string"||!key)return json({error:fail[503]},503);
  const result=await recommend({
   input,
   reserve:async()=>{const {data,error}=await db.rpc("reserve_agency_diagnostic_ai_v1",{p_tenant_id:tenant});if(error)throw error;return data;},
   generate:async (data:NonNullable<ReturnType<typeof buildModelInput>>)=>{
    const responseSchema={type:"OBJECT",required:["choices"],properties:{choices:{type:"ARRAY",items:{type:"OBJECT",required:["pillar","code"],properties:{pillar:{type:"STRING"},code:{type:"STRING"}}}}}};
    const generationConfig={temperature:0,maxOutputTokens:1024,responseMimeType:"application/json",responseSchema};
    const response=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{
     method:"POST",signal:AbortSignal.timeout(12000),headers:{"Content-Type":"application/json","x-goog-api-key":key},
     body:JSON.stringify({contents:[{parts:[{text:"Use somente estas notas de um diagnóstico. Escolha um código dentre as opções de cada pilar solicitado. Retorne somente escolhas em JSON. Dados: "+JSON.stringify(data)}]}],generationConfig})
    });
    if(!response.ok)throw new Error("provider_unavailable");
    const dataResponse=await response.json();
    const selected=dataResponse?.candidates?.[0]?.content?.parts?.filter((p:{thought?:boolean})=>!p.thought).map((p:{text?:string})=>p.text||"").join("");
    if(!selected||selected.length>4096)throw new Error("provider_output_invalid");
    return JSON.parse(selected);
   }
  });
  return json(result.status===200?{actions:result.actions}:{error:fail[result.status]||fail[503]},result.status);
 }catch{return json({error:fail[503]},503);}
});