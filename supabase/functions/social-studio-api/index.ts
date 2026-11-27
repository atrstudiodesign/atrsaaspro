import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const base=Deno.env.get("SUPABASE_URL")||"";
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
const allowedOrigin=Deno.env.get("SOCIAL_STUDIO_ORIGIN")||"https://saas.atrstudio.com.br";
const cors={"Access-Control-Allow-Origin":allowedOrigin,"Access-Control-Allow-Headers":"authorization, apikey, content-type, x-client-info","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS","Vary":"Origin"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const admin=()=>createClient(base,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const fields=["client_name","instagram_url","briefing","knowledge_base","drive_url","competitor_notes","meeting_notes"] as const;
const outputKeys=["planning","reels","captions","creative","cards"] as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
function parse(input:any){
 if(!input||typeof input!=="object"||Array.isArray(input))throw new Error("Dados inválidos.");
 const payload:Record<string,unknown>={};
 for(const field of fields) if(Object.prototype.hasOwnProperty.call(input,field)){
  if(typeof input[field]!=="string")throw new Error("Campo inválido: "+field);
  payload[field]=input[field].trim().slice(0,field==="client_name"?140:15000);
 }
 if(Object.prototype.hasOwnProperty.call(input,"deliverables")){
  const out=input.deliverables;
  if(!out||typeof out!=="object"||Array.isArray(out)||Object.keys(out).some(k=>!outputKeys.includes(k as any)))throw new Error("Entregáveis inválidos.");
  const clean:Record<string,string>={};
  for(const key of outputKeys)if(Object.prototype.hasOwnProperty.call(out,key)){
   if(typeof out[key]!=="string")throw new Error("Formato de entregável inválido.");
   clean[key]=out[key].slice(0,30000);
  }
  payload.deliverables=clean;
 }
 if(payload.client_name!==undefined&&String(payload.client_name).length<2)throw new Error("Nome do cliente obrigatório.");
 for(const field of ["instagram_url","drive_url"]){const url=payload[field];if(typeof url==="string"&&url){try{const parsed=new URL(url);if(!["https:","http:"].includes(parsed.protocol))throw Error();}catch{throw new Error("URL inválida: "+field);}}}
 return payload;
}
Deno.serve(async req=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(!["GET","POST","PUT","DELETE"].includes(req.method))return json({error:"Método não permitido."},405);
 try{
  if(!base||!serviceKey||!anonKey)return json({error:"Integração não configurada."},503);
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"");
  if(!token)return json({error:"Autenticação obrigatória."},401);
  const service=admin();
  const {data:auth,error:authError}=await service.auth.getUser(token);
  if(authError||!auth.user)return json({error:"Sessão inválida."},401);
  const {data:profile,error:profileError}=await service.from("profiles").select("id,tenant_id,active_tenant_id,is_super_admin,email").eq("id",auth.user.id).maybeSingle();
  if(profileError||!profile||profile.is_super_admin!==true||String(profile.email||"").toLowerCase()!=="tramposshop@gmail.com"||String(auth.user.email||"").toLowerCase()!=="tramposshop@gmail.com")return json({error:"Acesso exclusivo do Super Admin ATR."},403);
  if(!profile.tenant_id||String(profile.active_tenant_id||profile.tenant_id)!==String(profile.tenant_id))return json({error:"Ative a empresa principal ATR para gerir o Social Studio."},403);
  const tenant=profile.tenant_id;
  const url=new URL(req.url),id=url.searchParams.get("id");
  if(id&&!uuid.test(id))return json({error:"Identificador inválido."},400);
  if(req.method==="GET"){
   const {data,error}=await service.from("atr_social_workspaces").select("*").eq("tenant_id",tenant).order("updated_at",{ascending:false}).limit(200);
   if(error)throw error;return json({items:data||[]});
  }
  if(req.method==="POST"){
   const body=parse(await req.json().catch(()=>null));
   if(!body.client_name)return json({error:"Nome do cliente obrigatório."},400);
   const {data,error}=await service.from("atr_social_workspaces").insert({...body,tenant_id:tenant,created_by:auth.user.id}).select("*").single();
   if(error)throw error;return json({item:data},201);
  }
  if(!id)return json({error:"Identificador obrigatório."},400);
  if(req.method==="PUT"){
   const body=parse(await req.json().catch(()=>null));if(!Object.keys(body).length)return json({error:"Nenhum campo enviado."},400);
   const {data,error}=await service.from("atr_social_workspaces").update({...body,updated_at:new Date().toISOString()}).eq("id",id).eq("tenant_id",tenant).select("*").maybeSingle();
   if(error)throw error;if(!data)return json({error:"Registro não encontrado."},404);return json({item:data});
  }
  const {data,error}=await service.from("atr_social_workspaces").delete().eq("id",id).eq("tenant_id",tenant).select("id").maybeSingle();
  if(error)throw error;if(!data)return json({error:"Registro não encontrado."},404);return json({deleted:true});
 }catch(e){console.error("social-studio-api",e instanceof Error?e.message:"unexpected");return json({error:e instanceof Error&&/inválid|obrigat|Formato|URL/.test(e.message)?e.message:"Não foi possível concluir a operação."},400);}
});
