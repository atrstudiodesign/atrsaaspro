import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,PUT,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const supabaseUrl=Deno.env.get("SUPABASE_URL")||"",anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"",serviceRoleKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(supabaseUrl,serviceRoleKey,{auth:{persistSession:false,autoRefreshToken:false}});
const pathOf=(req:Request)=>{const url=new URL(req.url);return url.searchParams.get("path")||url.pathname.replace(/^\/integration-settings/,"")||"/"};

type Actor={id:string;email:string;tenant_id:string;can_manage:boolean;is_super_admin:boolean};
async function actor(req:Request):Promise<Actor|null>{
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return null;
 const service=admin();const {data:u,error}=await service.auth.getUser(token);if(error||!u.user)return null;
 const client=createClient(supabaseUrl,anonKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
 const [{data:tid,error:te},{data:p}]=await Promise.all([client.rpc("current_tenant_id"),service.from("profiles").select("id,is_super_admin").eq("id",u.user.id).single()]);
 if(te||!tid||!p)return null;const {data:manage}=await client.rpc("can_manage_tenant",{target_tenant:tid});
 return{id:p.id,email:String(u.user.email||""),tenant_id:String(tid),can_manage:manage===true,is_super_admin:Boolean(p.is_super_admin)};
}
async function storeSecret(name:string,value:string){const {error}=await admin().rpc("store_integration_secret",{secret_name:name,secret_value:value});if(error)throw error;}
const safeAsaas=(row:any)=>({provider:"asaas",status:row?.status||"not_configured",environment:row?.config?.environment||"sandbox",base_url:row?.config?.base_url||"https://api-sandbox.asaas.com/v3",api_key_configured:Boolean(row?.secret_refs?.api_key),webhook_token_configured:Boolean(row?.secret_refs?.webhook_token),updated_at:row?.updated_at||null});
const safeWhatsapp=(row:any)=>({provider:"whatsapp",status:row?.status||"disconnected",phone_number_id:row?.phone_number_id||"",business_account_id:row?.business_account_id||"",display_phone:row?.display_phone||"",graph_version:row?.settings?.graph_version||"v26.0",access_token_configured:Boolean(row?.token_secret_ref),verify_token_configured:Boolean(row?.webhook_verify_secret_ref),app_secret_configured:Boolean(row?.app_secret_ref),updated_at:row?.updated_at||row?.created_at||null});
const safePlatform=(provider:string,row:any)=>({provider,status:row?.status||"not_configured",config:row?.config||{},credentials_configured:Boolean(Object.keys(row?.secret_refs||{}).length),secret_flags:Object.fromEntries(Object.keys(row?.secret_refs||{}).map((key)=>[key,true])),updated_at:row?.updated_at||null});
const safeEmail=(row:any)=>({provider:"email",status:row?.status||"not_configured",config:{host:row?.config?.host||"smtp.resend.com",port:Number(row?.config?.port||465),secure:row?.config?.secure!==false,username:row?.config?.username||"resend",from:row?.config?.from||""},api_key_configured:Boolean(row?.secret_refs?.api_key),updated_at:row?.updated_at||null});

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});if(!["GET","POST","PUT"].includes(req.method))return json({error:"Método não permitido."},405);
 try{
  const current=await actor(req);if(!current)return json({error:"Sessão expirada."},401);const service=admin(),path=pathOf(req);
  if(req.method==="GET"&&(path==="/"||path==="")){
   const [waResult,platformResult,tenantIntegrations]=await Promise.all([
    service.from("whatsapp_accounts").select("status,phone_number_id,business_account_id,display_phone,token_secret_ref,webhook_verify_secret_ref,app_secret_ref,settings,created_at").eq("tenant_id",current.tenant_id).maybeSingle(),
    current.is_super_admin?service.from("platform_integrations").select("provider,status,config,secret_refs,updated_at").in("provider",["asaas","google_oauth","mercado_pago","meta_ads","email"]):Promise.resolve({data:[],error:null} as any),
    service.from("tenant_integrations").select("provider,status,config,secret_refs,updated_at").eq("tenant_id",current.tenant_id)
   ]);
   if(waResult.error)throw waResult.error;if(platformResult.error)throw platformResult.error;if(tenantIntegrations.error)throw tenantIntegrations.error;
   const p=Object.fromEntries((platformResult.data||[]).map((row:any)=>[row.provider,row]));
   const tenant=(tenantIntegrations.data||[]).map((row:any)=>safePlatform(row.provider,row));
   return json({asaas:current.is_super_admin?safeAsaas(p.asaas):null,whatsapp:safeWhatsapp(waResult.data),google:current.is_super_admin?safePlatform("google_oauth",p.google_oauth):null,mercado_pago:current.is_super_admin?safePlatform("mercado_pago",p.mercado_pago):null,meta_ads:current.is_super_admin?safePlatform("meta_ads",p.meta_ads):null,email:current.is_super_admin?safeEmail(p.email):null,tenant_integrations:tenant,is_super_admin:current.is_super_admin});
  }
  if((req.method==="PUT"||req.method==="POST")&&path.startsWith("/email-platform")){
   if(!current.is_super_admin)return json({error:"Configuração de e-mail exclusiva do Super Admin."},403);
   const {data:existing,error:existingError}=await service.from("platform_integrations").select("config,secret_refs").eq("provider","email").maybeSingle();if(existingError)throw existingError;
   const refs={...(existing?.secret_refs||{})} as Record<string,string>,config={...(existing?.config||{})} as Record<string,unknown>;
   if(req.method==="PUT"){
    const b=await req.json().catch(()=>({}));
    const host=String(b?.host||"smtp.resend.com").trim().toLowerCase();
    const port=Number(b?.port||465),username=String(b?.username||"resend").trim(),from=String(b?.from||"").trim();
    const apiKey=String(b?.api_key||"").trim();
    if(host!=="smtp.resend.com")return json({error:"Para esta integração, o host SMTP deve ser smtp.resend.com."},400);
    if(![465,587].includes(port))return json({error:"A porta SMTP deve ser 465 (TLS) ou 587 (STARTTLS)."},400);
    if(username!=="resend")return json({error:"O usuário SMTP do Resend deve ser resend."},400);
    if(!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(from))return json({error:"Informe um endereço remetente válido. Use um domínio verificado no Resend para produção."},400);
    if(apiKey&&!apiKey.startsWith("re_"))return json({error:"A API Key do Resend deve começar com re_."},400);
    if(apiKey){const ref="platform_resend_api_key";await storeSecret(ref,apiKey);refs.api_key=ref;}
    config.host=host;config.port=port;config.secure=port===465;config.username=username;config.from=from;
    const configured=Boolean(refs.api_key&&config.from);
    const {data,error}=await service.from("platform_integrations").upsert({provider:"email",status:configured?"configured":"not_configured",config,secret_refs:refs,updated_at:new Date().toISOString()},{onConflict:"provider"}).select("provider,status,config,secret_refs,updated_at").single();if(error)throw error;
    const {error:auditError}=await service.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"platform.integration.email.configure",entity_type:"platform_integration",entity_id:"email",metadata:{host,port,secure:port===465,username,from,api_key_configured:Boolean(refs.api_key)}});
    if(auditError)throw auditError;
    return json({email:safeEmail(data)});
   }
   if(path==="/email-platform/test"){
    const {data:row,error}=await service.from("platform_integrations").select("config,secret_refs,status").eq("provider","email").maybeSingle();if(error)throw error;
    const ref=row?.secret_refs?.api_key;if(!ref||!row?.config?.from)return json({error:"Configure a API Key e o remetente antes de enviar o teste."},409);
    const {data:secret,error:secretError}=await service.rpc("read_integration_secret",{secret_name:ref});if(secretError)throw secretError;
    const apiKey=typeof secret==="string"?secret:String(secret?.secret_value||"");
    if(!apiKey)return json({error:"A API Key não foi encontrada no Vault."},409);
    const to=current.email;if(!to)return json({error:"O usuário Super Admin autenticado não possui e-mail cadastrado."},400);
    const response=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":`Bearer ${apiKey}`,"Content-Type":"application/json"},body:JSON.stringify({from:String(row.config.from),to:[to],subject:"Teste de configuração de e-mail — ATR SaaS Pro",html:"<p>O envio transacional do ATR SaaS Pro foi validado.</p><p>Este é um e-mail de teste solicitado pelo Super Admin.</p>"})});
    const result=await response.json().catch(()=>({}));
    if(!response.ok){await service.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"platform.integration.email.test_failed",entity_type:"platform_integration",entity_id:"email",metadata:{http_status:response.status,provider_error:String(result?.message||result?.name||"Resend error").slice(0,240)}});return json({error:`Resend recusou o envio (HTTP ${response.status}): ${String(result?.message||result?.name||"erro do provedor").slice(0,240)}`},502);}
    const {error:auditError}=await service.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"platform.integration.email.test_sent",entity_type:"platform_integration",entity_id:"email",metadata:{to,provider_id:result?.id||null}});
    if(auditError)throw auditError;
    return json({ok:true,to,provider_id:result?.id||null,message:"Solicitação aceita pelo Resend. Confirme o recebimento na caixa de entrada."});
   }
  }
  if(req.method==="PUT"&&path==="/asaas"){
   if(!current.is_super_admin)return json({error:"A integração ASAAS da plataforma é exclusiva do Super Admin."},403);
   const b=await req.json().catch(()=>({})),environment=b?.environment==="production"?"production":"sandbox",baseUrl=environment==="production"?"https://api.asaas.com/v3":"https://api-sandbox.asaas.com/v3";
   const {data:existing,error:existingError}=await service.from("platform_integrations").select("secret_refs").eq("provider","asaas").maybeSingle();if(existingError)throw existingError;
   const refs={...(existing?.secret_refs||{})} as Record<string,string>,apiKey=String(b?.api_key||"").trim(),webhookToken=String(b?.webhook_token||"").trim();
   if(apiKey){await storeSecret("platform_asaas_api_key",apiKey);refs.api_key="platform_asaas_api_key";}if(webhookToken){await storeSecret("platform_asaas_webhook_token",webhookToken);refs.webhook_token="platform_asaas_webhook_token";}
   const {data,error}=await service.from("platform_integrations").upsert({provider:"asaas",status:refs.api_key?"configured":"not_configured",config:{environment,base_url:baseUrl},secret_refs:refs,updated_at:new Date().toISOString()},{onConflict:"provider"}).select("provider,status,config,secret_refs,updated_at").single();if(error)throw error;
   await service.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"platform.integration.asaas.configure",entity_type:"platform_integration",entity_id:"asaas",metadata:{environment,api_key_configured:Boolean(refs.api_key),webhook_token_configured:Boolean(refs.webhook_token)}});
   return json({asaas:safeAsaas(data)});
  }
  if(req.method==="PUT"&&["/google-platform","/mercado-pago","/meta-platform"].includes(path)){
   if(!current.is_super_admin)return json({error:"Integração de plataforma exclusiva do Super Admin."},403);
   const b=await req.json().catch(()=>({}));
   const provider=path==="/google-platform"?"google_oauth":path==="/mercado-pago"?"mercado_pago":"meta_ads";
   const {data:existing,error:existingError}=await service.from("platform_integrations").select("config,secret_refs").eq("provider",provider).maybeSingle();if(existingError)throw existingError;
   const refs={...(existing?.secret_refs||{})} as Record<string,string>,config={...(existing?.config||{})} as Record<string,unknown>;
   if(provider==="google_oauth"){
    const clientId=String(b?.client_id||config.client_id||"").trim(),secret=String(b?.client_secret||"").trim();
    if(!/^[0-9]+-[a-zA-Z0-9_-]+\.apps\.googleusercontent\.com$/.test(clientId))return json({error:"Client ID do Google inválido. Cole o ID completo terminado em .apps.googleusercontent.com."},400);
    if(clientId)config.client_id=clientId;if(b?.project_id!==undefined)config.project_id=String(b.project_id||"");if(b?.redirect_uri!==undefined)config.redirect_uri=String(b.redirect_uri||"");
    if(secret){const ref="platform_google_oauth_client_secret";await storeSecret(ref,secret);refs.client_secret=ref;}
    const developerToken=String(b?.developer_token||"").trim();if(developerToken){const ref="platform_google_ads_developer_token";await storeSecret(ref,developerToken);refs.developer_token=ref;}
   }else if(provider==="mercado_pago"){
    if(b?.public_key!==undefined)config.public_key=String(b.public_key||"");const access=String(b?.access_token||"").trim(),hook=String(b?.webhook_secret||"").trim();
    if(access){const ref="platform_mercado_pago_access_token";await storeSecret(ref,access);refs.access_token=ref;}
    if(hook){const ref="platform_mercado_pago_webhook_secret";await storeSecret(ref,hook);refs.webhook_secret=ref;}
   }else{
    if(b?.app_id!==undefined)config.app_id=String(b.app_id||"").trim();
    if(b?.configuration_id!==undefined)config.configuration_id=String(b.configuration_id||"").trim();
    if(b?.graph_version!==undefined){const version=String(b.graph_version||"v26.0").trim();config.graph_version=/^v\\d+\\.\\d+$/.test(version)?version:"v26.0";}
    const appSecret=String(b?.app_secret||"").trim(),token=String(b?.access_token||"").trim(),verifyToken=String(b?.verify_token||"").trim();
    if(appSecret){const ref="platform_meta_app_secret";await storeSecret(ref,appSecret);refs.app_secret=ref;}
    if(token){const ref="platform_meta_access_token";await storeSecret(ref,token);refs.access_token=ref;}
    if(verifyToken){const ref="platform_meta_webhook_verify_token";await storeSecret(ref,verifyToken);refs.verify_token=ref;}
   }
   const configured=provider==="google_oauth"?Boolean(config.client_id&&refs.client_secret):provider==="mercado_pago"?Boolean(refs.access_token&&refs.webhook_secret):Boolean(config.app_id&&refs.app_secret);
   const {data,error}=await service.from("platform_integrations").upsert({provider,status:configured?"configured":"not_configured",config,secret_refs:refs,updated_at:new Date().toISOString()},{onConflict:"provider"}).select("provider,status,config,secret_refs,updated_at").single();if(error)throw error;
   await service.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:`platform.integration.${provider}.configure`,entity_type:"platform_integration",entity_id:provider,metadata:{configured}});
   return json({integration:safePlatform(provider,data)});
  }
  if(req.method==="PUT"&&path==="/mercado-pago-tenant"){
   if(!current.can_manage)return json({error:"Somente administradores da empresa podem configurar o Mercado Pago."},403);
   const b=await req.json().catch(()=>({}));const {data:existing,error:existingError}=await service.from("tenant_integrations").select("config,secret_refs").eq("tenant_id",current.tenant_id).eq("provider","mercado_pago").maybeSingle();if(existingError)throw existingError;
   const refs={...(existing?.secret_refs||{})} as Record<string,string>,config={...(existing?.config||{})} as Record<string,unknown>;
   if(b?.public_key!==undefined)config.public_key=String(b.public_key||"");
   const access=String(b?.access_token||"").trim(),hook=String(b?.webhook_secret||"").trim();
   if(access){const ref=`tenant_mp_access_${current.tenant_id}`;await storeSecret(ref,access);refs.access_token=ref;}
   if(hook){const ref=`tenant_mp_webhook_${current.tenant_id}`;await storeSecret(ref,hook);refs.webhook_secret=ref;}
   const configured=Boolean(refs.access_token&&refs.webhook_secret);
   const {data,error}=await service.from("tenant_integrations").upsert({tenant_id:current.tenant_id,provider:"mercado_pago",status:configured?"configured":"not_configured",config,secret_refs:refs,updated_at:new Date().toISOString()},{onConflict:"tenant_id,provider"}).select("provider,status,config,secret_refs,updated_at").single();if(error)throw error;
   await service.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"integration.mercado_pago.configure",entity_type:"integration",entity_id:"mercado_pago",metadata:{configured,public_key_configured:Boolean(config.public_key)}});
   return json({mercado_pago:safePlatform("mercado_pago",data)});
  }
  if(req.method==="PUT"&&path==="/whatsapp"){
   if(!current.can_manage)return json({error:"Somente administradores da empresa podem configurar o WhatsApp."},403);
   const b=await req.json().catch(()=>({}));const {data:existing,error:existingError}=await service.from("whatsapp_accounts").select("id,phone_number_id,token_secret_ref,webhook_verify_secret_ref,app_secret_ref").eq("tenant_id",current.tenant_id).maybeSingle();if(existingError)throw existingError;
   const phone=String(b?.phone_number_id||existing?.phone_number_id||"").trim();if(!phone)return json({error:"Informe o Phone Number ID para preparar a integração."},400);
   const tokenRef=existing?.token_secret_ref||`wa_access_${current.tenant_id}_${phone}`,verifyRef=existing?.webhook_verify_secret_ref||`wa_verify_${current.tenant_id}_${phone}`,appRef=existing?.app_secret_ref||`wa_app_${current.tenant_id}_${phone}`;
   const access=String(b?.access_token||"").trim(),verify=String(b?.verify_token||"").trim(),app=String(b?.app_secret||"").trim();if(access)await storeSecret(tokenRef,access);if(verify)await storeSecret(verifyRef,verify);if(app)await storeSecret(appRef,app);
   const hasAccess=Boolean(existing?.token_secret_ref||access),hasVerify=Boolean(existing?.webhook_verify_secret_ref||verify),hasApp=Boolean(existing?.app_secret_ref||app),status=hasAccess&&hasVerify&&hasApp?"configured":"disconnected";
   const payload={tenant_id:current.tenant_id,provider:"meta_cloud",phone_number_id:phone,business_account_id:String(b?.business_account_id||""),display_phone:String(b?.display_phone||""),token_secret_ref:hasAccess?tokenRef:"",webhook_verify_secret_ref:hasVerify?verifyRef:"",app_secret_ref:hasApp?appRef:null,status,settings:{graph_version:String(b?.graph_version||"v26.0")}};
   let result:any;if(existing?.id){const {data,error}=await service.from("whatsapp_accounts").update(payload).eq("id",existing.id).select("status,phone_number_id,business_account_id,display_phone,token_secret_ref,webhook_verify_secret_ref,app_secret_ref,settings,created_at").single();if(error)throw error;result=data;}else{const {data,error}=await service.from("whatsapp_accounts").insert(payload).select("status,phone_number_id,business_account_id,display_phone,token_secret_ref,webhook_verify_secret_ref,app_secret_ref,settings,created_at").single();if(error)throw error;result=data;}
   await service.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"integration.whatsapp.configure",entity_type:"integration",entity_id:"whatsapp",metadata:{phone_number_id:phone,credentials_complete:hasAccess&&hasVerify&&hasApp}});
   return json({whatsapp:safeWhatsapp(result)});
  }
  return json({error:"Rota não encontrada."},404);
 }catch(error){console.error("integration-settings",error);return json({error:(error as Error)?.message||"Não foi possível salvar a integração."},500);}
});
