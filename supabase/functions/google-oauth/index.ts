import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"GET,POST,DELETE,OPTIONS"};
const json=(body:unknown,status=200,headers:Record<string,string>={})=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json",...headers}});
const supabaseUrl=Deno.env.get("SUPABASE_URL")||"",anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const svc=()=>createClient(supabaseUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const frontend=Deno.env.get("FRONTEND_URL")||"https://saas.atrstudio.com.br";
const defaultRedirect=`${supabaseUrl}/functions/v1/google-oauth?path=callback`;
const businessProvider="google_business_profile",businessScope="https://www.googleapis.com/auth/business.manage";
const scopes=["openid","email","profile","https://www.googleapis.com/auth/adwords","https://www.googleapis.com/auth/analytics.readonly","https://www.googleapis.com/auth/webmasters.readonly"];

async function store(name:string,value:string){const {error}=await svc().rpc("store_integration_secret",{secret_name:name,secret_value:value});if(error)throw error;}
async function read(name:string){const {data,error}=await svc().rpc("read_integration_secret",{secret_name:name});if(error)throw error;return String(data||"");}
async function platformConfig(){
 const {data,error}=await svc().from("platform_integrations").select("status,config,secret_refs").eq("provider","google_oauth").maybeSingle();if(error)throw error;
 if(!data||data.status!=="configured"||!data.config?.client_id||!data.secret_refs?.client_secret)throw new Error("Google OAuth da plataforma ainda não está configurado.");
 const clientId=String(data.config.client_id).trim();
 if(!/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))throw new Error("Google OAuth: Client ID inválido. Configure um ID de cliente OAuth 2.0 do tipo Aplicativo da Web no Google Cloud, em vez de um identificador de teste.");
 return{clientId,clientSecret:await read(String(data.secret_refs.client_secret)),redirectUri:String(data.config.redirect_uri||defaultRedirect)};
}
async function canManage(tenant:string,user:string){
 const service=svc();
 const [{data:m},{data:p}]=await Promise.all([
  service.from("tenant_memberships").select("role").eq("tenant_id",tenant).eq("user_id",user).eq("is_active",true).maybeSingle(),
  service.from("profiles").select("is_super_admin").eq("id",user).maybeSingle()
 ]);
 return p?.is_super_admin===true||["owner","admin"].includes(m?.role||"");
}
async function currentActor(req:Request){
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return null;
 const service=svc();const {data:u,error}=await service.auth.getUser(token);if(error||!u.user)return null;
 const user=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:tid,error:tidErr}=await user.rpc("current_tenant_id");if(tidErr||!tid)return null;
 const {data:m}=await service.from("tenant_memberships").select("role,is_active").eq("tenant_id",tid).eq("user_id",u.user.id).eq("is_active",true).maybeSingle();
 const {data:p}=await service.from("profiles").select("is_super_admin").eq("id",u.user.id).single();
 if((!m||m.role==="client")&&!p?.is_super_admin)return null;
 return{id:u.user.id,tenant_id:String(tid),token};
}
const randomState=()=>Array.from(crypto.getRandomValues(new Uint8Array(24))).map(b=>b.toString(16).padStart(2,"0")).join("");

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const u=new URL(req.url),path=u.searchParams.get("path")||"/";
 try{
  if(req.method==="GET"&&path==="callback"){
   const state=u.searchParams.get("state")||"",code=u.searchParams.get("code")||"",oauthError=u.searchParams.get("error")||"";
   if(oauthError)return Response.redirect(`${frontend}/app/conta-google?google_error=${encodeURIComponent(oauthError)}`,302);
   if(!state||!code)return Response.redirect(`${frontend}/app/conta-google?google_error=callback_invalido`,302);
   const service=svc();const {data:row,error:stateErr}=await service.from("integration_oauth_states").select("*").in("provider",["google",businessProvider]).eq("state",state).maybeSingle();
   if(stateErr||!row||row.used_at||new Date(row.expires_at).getTime()<Date.now())return Response.redirect(`${frontend}/app/conta-google?google_error=state_expirado`,302);
   const isBusiness=row.provider===businessProvider;
   if(isBusiness){
    if(!await canManage(row.tenant_id,row.user_id))return Response.redirect(`${frontend}/app/conta-google?google_error=permissao_revogada#perfil-da-empresa`,302);
    const {data:claimed,error}=await service.from("integration_oauth_states").update({used_at:new Date().toISOString()}).eq("id",row.id).is("used_at",null).gt("expires_at",new Date().toISOString()).select("id").maybeSingle();
    if(error||!claimed)return Response.redirect(`${frontend}/app/conta-google?google_error=state_expirado#perfil-da-empresa`,302);
   }
   const cfg=await platformConfig();
   const tokenRes=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({code,client_id:cfg.clientId,client_secret:cfg.clientSecret,redirect_uri:cfg.redirectUri,grant_type:"authorization_code"})});
   const tokens=await tokenRes.json().catch(()=>({}));
   if(isBusiness){
    const returnUrl=`${frontend}/app/conta-google`;
    if(!tokenRes.ok||!tokens.access_token||!tokens.refresh_token||!String(tokens.scope||"").split(/\s+/).includes(businessScope))
     return Response.redirect(`${returnUrl}?google_error=perfil_sem_autorizacao_offline#perfil-da-empresa`,302);
    const {data:previous}=await service.from("tenant_integrations").select("secret_refs").eq("tenant_id",row.tenant_id).eq("provider",businessProvider).maybeSingle();
    const ref=`tenant_google_business_refresh_${row.tenant_id}_${row.id}`;
    await store(ref,String(tokens.refresh_token));
    const {error}=await service.from("tenant_integrations").upsert({tenant_id:row.tenant_id,provider:businessProvider,status:"connected",config:{},secret_refs:{refresh_token:ref},updated_at:new Date().toISOString()},{onConflict:"tenant_id,provider"});
    if(error){await store(ref,"");throw error;}
    const oldRef=previous?.secret_refs?.refresh_token;
    if(oldRef&&oldRef!==ref)await store(String(oldRef),"").catch(()=>{});
    if(previous?.secret_refs?.snapshot)await store(String(previous.secret_refs.snapshot),"").catch(()=>{});
    await service.from("audit_logs").insert({tenant_id:row.tenant_id,actor_id:row.user_id,action:"integration.google_business_profile.connect",entity_type:"integration",entity_id:businessProvider,metadata:{}});
    return Response.redirect(`${returnUrl}?business_connected=1#perfil-da-empresa`,302);
   }
   if(!tokenRes.ok||!tokens.access_token)throw new Error(tokens.error_description||tokens.error||"Falha ao obter token Google.");
   const userInfoRes=await fetch("https://www.googleapis.com/oauth2/v2/userinfo",{headers:{Authorization:`Bearer ${tokens.access_token}`}});
   const userInfo=await userInfoRes.json().catch(()=>({}));
   const accessRef=`tenant_google_access_${row.tenant_id}`,refreshRef=`tenant_google_refresh_${row.tenant_id}`;
   await store(accessRef,String(tokens.access_token));if(tokens.refresh_token)await store(refreshRef,String(tokens.refresh_token));
   const {data:existing}=await service.from("tenant_integrations").select("secret_refs").eq("tenant_id",row.tenant_id).eq("provider","google").maybeSingle();
   const secretRefs={...(existing?.secret_refs||{}),access_token:accessRef,...(tokens.refresh_token?{refresh_token:refreshRef}:{})};
   const config={email:String(userInfo.email||""),name:String(userInfo.name||""),scope:String(tokens.scope||scopes.join(" ")),expires_at:new Date(Date.now()+Number(tokens.expires_in||3600)*1000).toISOString()};
   const {error:upErr}=await service.from("tenant_integrations").upsert({tenant_id:row.tenant_id,provider:"google",status:"connected",config,secret_refs:secretRefs,updated_at:new Date().toISOString()},{onConflict:"tenant_id,provider"});if(upErr)throw upErr;
   await service.from("integration_oauth_states").update({used_at:new Date().toISOString()}).eq("id",row.id);
   await service.from("audit_logs").insert({tenant_id:row.tenant_id,actor_id:row.user_id,action:"integration.google.connect",entity_type:"integration",entity_id:"google",metadata:{email:config.email,scopes:config.scope}});
   return Response.redirect(`${frontend}${row.redirect_to||"/app/conta-google"}?google_connected=1`,302);
  }

  const actor=await currentActor(req);if(!actor)return json({error:"Sessão inválida."},401);const service=svc();
  if(req.method==="GET"&&(path==="/"||path==="status")){
   const {data,error}=await service.from("tenant_integrations").select("status,config,secret_refs,updated_at").eq("tenant_id",actor.tenant_id).eq("provider","google").maybeSingle();if(error)throw error;
   let platformReady=true;try{await platformConfig()}catch(_){platformReady=false}
   return json({platform_ready:platformReady,status:data?.status||"not_connected",email:data?.config?.email||"",name:data?.config?.name||"",scope:data?.config?.scope||"",expires_at:data?.config?.expires_at||null,refresh_token_configured:Boolean(data?.secret_refs?.refresh_token),updated_at:data?.updated_at||null});
  }
  if(req.method==="POST"&&path==="business-start"){
   if(!await canManage(actor.tenant_id,actor.id))return json({error:"Somente administradores podem conectar o Perfil da Empresa."},403);
   const cfg=await platformConfig(),state=randomState();
   const {error}=await service.from("integration_oauth_states").insert({tenant_id:actor.tenant_id,user_id:actor.id,provider:businessProvider,state,redirect_to:"/app/conta-google",expires_at:new Date(Date.now()+10*60*1000).toISOString()});
   if(error)throw error;
   const authUrl=new URL("https://accounts.google.com/o/oauth2/v2/auth");
   authUrl.search=new URLSearchParams({client_id:cfg.clientId,redirect_uri:cfg.redirectUri,response_type:"code",scope:businessScope,access_type:"offline",prompt:"consent select_account",state}).toString();
   return json({authorization_url:authUrl.toString()});
  }
  if(req.method==="POST"&&path==="start"){
   const cfg=await platformConfig(),state=randomState();const b=await req.json().catch(()=>({}));const redirectTo=String(b?.redirect_to||"/app/conta-google").startsWith("/app/")?String(b.redirect_to):"/app/conta-google";
   const {error}=await service.from("integration_oauth_states").insert({tenant_id:actor.tenant_id,user_id:actor.id,provider:"google",state,redirect_to:redirectTo,expires_at:new Date(Date.now()+10*60*1000).toISOString()});if(error)throw error;
   const authUrl=new URL("https://accounts.google.com/o/oauth2/v2/auth");authUrl.searchParams.set("client_id",cfg.clientId);authUrl.searchParams.set("redirect_uri",cfg.redirectUri);authUrl.searchParams.set("response_type","code");authUrl.searchParams.set("scope",scopes.join(" "));authUrl.searchParams.set("access_type","offline");authUrl.searchParams.set("prompt","consent");authUrl.searchParams.set("include_granted_scopes","true");authUrl.searchParams.set("state",state);
   return json({authorization_url:authUrl.toString()});
  }
  if(req.method==="DELETE"&&path==="business-disconnect"){
   if(!await canManage(actor.tenant_id,actor.id))return json({error:"Somente administradores podem desvincular o Perfil da Empresa."},403);
   const {data:current,error:readErr}=await service.from("tenant_integrations").select("secret_refs,updated_at").eq("tenant_id",actor.tenant_id).eq("provider",businessProvider).maybeSingle();
   if(readErr)throw readErr;
   if(!current)return json({ok:true});
   const {data:updated,error}=await service.from("tenant_integrations").update({status:"disconnected",config:{},secret_refs:{},updated_at:new Date().toISOString()}).eq("tenant_id",actor.tenant_id).eq("provider",businessProvider).eq("updated_at",current.updated_at).select("id").maybeSingle();
   if(error)throw error;
   if(!updated)return json({error:"A conexão mudou. Recarregue antes de desvincular."},409);
   if(current.secret_refs?.refresh_token)await store(String(current.secret_refs.refresh_token),"").catch(()=>{});
   if(current.secret_refs?.snapshot)await store(String(current.secret_refs.snapshot),"").catch(()=>{});
   await service.from("audit_logs").insert({tenant_id:actor.tenant_id,actor_id:actor.id,action:"integration.google_business_profile.disconnect",entity_type:"integration",entity_id:businessProvider,metadata:{}});
   return json({ok:true});
  }
  if(req.method==="DELETE"&&path==="disconnect"){
   const {data:current,error:readErr}=await service.from("tenant_integrations").select("secret_refs").eq("tenant_id",actor.tenant_id).eq("provider","google").maybeSingle();if(readErr)throw readErr;
   for(const ref of Object.values(current?.secret_refs||{})){if(ref)await store(String(ref),"");}
   const {error}=await service.from("tenant_integrations").upsert({tenant_id:actor.tenant_id,provider:"google",status:"disconnected",config:{},secret_refs:{},updated_at:new Date().toISOString()},{onConflict:"tenant_id,provider"});if(error)throw error;
   await service.from("audit_logs").insert({tenant_id:actor.tenant_id,actor_id:actor.id,action:"integration.google.disconnect",entity_type:"integration",entity_id:"google",metadata:{}});
   return json({ok:true});
  }
  return json({error:"Rota não encontrada."},404);
 }catch(error){console.error("google-oauth",error);return json({error:(error as Error)?.message||"Falha na integração Google."},500);}
});