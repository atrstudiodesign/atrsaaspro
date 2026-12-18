import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { Invalid, authContextAllowed, canSeed, blank, validate } from "./model.mjs";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type, apikey, x-client-info","Access-Control-Allow-Methods":"GET, POST, OPTIONS"};
const json=(body:unknown,status=200,extra={})=>new Response(JSON.stringify(body),{status, headers:{...cors,...extra,"Content-Type":"application/json; charset=utf-8","Cache-Control":"private, no-store"}});
const authOpts={persistSession:false,autoRefreshToken:false};
const maxBody=245760;
async function parse(req:Request){
 if(Number(req.headers.get("content-length")??0)>maxBody)throw new Invalid("Lote muito grande.");
 const reader=req.body?.getReader();if(!reader)throw new Invalid("Corpo da requisição ausente.");
 const decoder=new TextDecoder("utf-8",{fatal:true});let s="",size=0;
 try{
  for(;;){const step=await reader.read();if(step.done)break;size+=step.value.byteLength;if(size>maxBody){await reader.cancel();throw new Invalid("Lote muito grande.");}s+=decoder.decode(step.value,{stream:true});}
  return JSON.parse(s+decoder.decode());
 }catch(error){if(error instanceof Invalid)throw error;throw new Invalid("JSON inválido.");}
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(req.method!=="GET"&&req.method!=="POST")return json({error:"Método não permitido."},405,{Allow:"GET, POST, OPTIONS"});
 const auth=req.headers.get("authorization")||"";
 if(!/^Bearer [^\s]+$/.test(auth))return json({error:"Sessão necessária."},401);
 try{
  const pilot=Deno.env.get("PROSPECTING_PILOT_TENANT_ID");
  if(!pilot)return json({error:"O painel de prospecção não está habilitado."},503);
  const url=Deno.env.get("SUPABASE_URL"),anon=Deno.env.get("SUPABASE_ANON_KEY"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!anon||!key)return json({error:"O painel de prospecção ainda não foi configurado."},503);
  const userClient=createClient(url,anon,{auth:authOpts,global:{headers:{Authorization:auth}}});
  const admin=createClient(url,key,{auth:authOpts});
  const {data:userData,error:userError}=await userClient.auth.getUser();
  if(userError||!userData?.user)return json({error:"Sessão inválida ou expirada."},401);
  const uid=userData.user.id;
  const {data:allowedRate,error:rateError}=await admin.rpc("api_rate_allow",{p_bucket_key:"prospecting:"+uid,p_max_hits:90,p_window_seconds:60});
  if(rateError)return json({error:"Proteção do painel indisponível."},503);
  if(allowedRate!==true)return json({error:"Aguarde antes de tentar novamente."},429,{"Retry-After":"60"});
  const {data:tid,error:tenantError}=await userClient.rpc("current_tenant_id");
  if(tenantError||typeof tid!=="string"||tid!==pilot)return json({error:"Empresa ativa não autorizada."},403);
  const [m,p]=await Promise.all([
   admin.from("tenant_memberships").select("role,is_active").eq("tenant_id",tid).eq("user_id",uid).maybeSingle(),
   admin.from("profiles").select("is_super_admin").eq("id",uid).maybeSingle()
  ]);
  if(m.error||p.error||!p.data)return json({error:"Empresa ativa não autorizada."},403);
  let superRegistered=false;
  if(p.data.is_super_admin===true){
   const s=await admin.from("super_admins").select("user_id").eq("user_id",uid).maybeSingle();
   if(s.error)return json({error:"Empresa ativa não autorizada."},403);
   superRegistered=!!s.data;
   if(!superRegistered)return json({error:"Empresa ativa não autorizada."},403);
  }
  if(!authContextAllowed(m.data,superRegistered))return json({error:"Empresa ativa não autorizada."},403);
  const {data:permission,error:permError}=await userClient.rpc("tenant_has_permission",{target_tenant:tid,permission_key:req.method==="GET"?"crm.read":"crm.write"});
  if(permError||permission!==true)return json({error:"Você não tem permissão para esta operação."},403);
  if(req.method==="GET"){
   const {data,error}=await admin.rpc("prospecting_snapshot_v1",{p_tenant:tid});
   if(error)throw error;
   return json({records:{...blank(),...(data??{})}});
  }
  const payload=await parse(req);
  if(payload?.action==="seed"&&!canSeed(m.data,superRegistered))return json({error:"A importação inicial é reservada ao dono ou Super Admin."},403);
  if(payload?.action==="sync"&&Deno.env.get("PROSPECTING_SYNC_ENABLED")!=="true")return json({error:"A atualização externa não está habilitada."},403);
  const input=await validate(payload);
  const {data,error}=await admin.rpc("prospecting_apply_v1",{p_tenant:tid,p_actor:uid,p_action:input.action,p_rows:input.rows,p_tag:input.tag});
  if(error)throw error;
  return json(data);
 }catch(e){
  if(e instanceof Invalid)return json({error:e.message},400);
  const code=(e as {code?:string})?.code;
  if(code==="42501")return json({error:"Você não tem permissão para esta operação."},403);
  if(code==="23505")return json({error:"Já existe um registro para esse item no painel."},409);
  if(code==="54000")return json({error:"O painel atingiu o limite de registros."},409);
  if(code==="22023"||code==="23514")return json({error:"Dados inválidos para esta operação."},400);
  if(code==="42P01"||code==="PGRST202")return json({error:"As tabelas do painel de prospecção ainda não estão disponíveis."},503);
  console.error("prospecting-api failed",code||"internal");
  return json({error:"Não foi possível concluir a operação no painel."},500);
 }
});
