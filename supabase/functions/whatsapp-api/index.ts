import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const supaUrl=Deno.env.get("SUPABASE_URL")||"";
const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(supaUrl,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const graphVersion=Deno.env.get("META_GRAPH_VERSION")||"v26.0";
const pathOf=(req:Request)=>{const u=new URL(req.url);return u.searchParams.get("path")||u.pathname.replace(/^\/whatsapp-api/,"")||"/"};
const digits=(value:any)=>String(value||"").replace(/\D/g,"");
const fire=async(tenantId:string,event:string,entityType:string,entityId:string|null,input:any)=>{try{await fetch(`${supaUrl}/functions/v1/workflow-api/dispatch`,{method:"POST",headers:{Authorization:`Bearer ${serviceKey}`,"Content-Type":"application/json"},body:JSON.stringify({tenant_id:tenantId,event,entity_type:entityType,entity_id:entityId,input:{...(input||{}),entity_type:entityType,entity_id:entityId,event}})});}catch(_){}};

type Actor={id:string;tenant_id:string;is_super_admin:boolean;role:string;can_manage:boolean;can_read:boolean;can_write:boolean};
async function actor(req:Request):Promise<Actor|null>{
 const auth=req.headers.get("Authorization")||"";const token=auth.startsWith("Bearer ")?auth.slice(7):"";if(!token)return null;
 const a=admin();const {data:u,error:userError}=await a.auth.getUser(token);if(userError||!u.user)return null;
 const {data:p}=await a.from("profiles").select("id,is_super_admin,role").eq("id",u.user.id).single();if(!p)return null;
 const client=createClient(supaUrl,anonKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:tenantId,error:tenantError}=await client.rpc("current_tenant_id");if(tenantError||!tenantId)return null;
 const {data:membership}=await a.from("tenant_memberships").select("role,is_active").eq("tenant_id",tenantId).eq("user_id",p.id).eq("is_active",true).maybeSingle();
 const activeRole=membership?.role||p.role;
 const [{data:canRead},{data:canWrite},{data:canManage}]=await Promise.all([
   client.rpc("tenant_has_permission",{target_tenant:tenantId,permission_key:"whatsapp.read"}),
   client.rpc("tenant_has_permission",{target_tenant:tenantId,permission_key:"whatsapp.write"}),
   client.rpc("can_manage_tenant",{target_tenant:tenantId}),
 ]);
 return {id:p.id,tenant_id:tenantId,is_super_admin:Boolean(p.is_super_admin),role:activeRole,can_manage:canManage===true,can_read:canRead===true,can_write:canWrite===true};
}
async function secret(name:string){const {data,error}=await admin().rpc("read_integration_secret",{secret_name:name});if(error)throw error;return data as string;}
async function testProvider(phoneNumberId:string,accessToken:string){
 const response=await fetch(`https://graph.facebook.com/${graphVersion}/${encodeURIComponent(phoneNumberId)}`,{headers:{Authorization:`Bearer ${accessToken}`}});
 const result=await response.json().catch(()=>({}));
 if(!response.ok)throw new Error(result?.error?.message||"A Meta recusou o Access Token ou Phone Number ID.");
 return {id:result?.id||phoneNumberId};
}
async function matchClient(tenantId:string,waId:string){
 const a=admin();const normalized=digits(waId);if(!normalized)return null;
 const {data}=await a.from("clients").select("id,name,phone,whatsapp").eq("tenant_id",tenantId);
 return (data||[]).find((client:any)=>[client.whatsapp,client.phone].some((value)=>{const n=digits(value);return n&&(n===normalized||n.endsWith(normalized)||normalized.endsWith(n));}))||null;
}
const hex=(buffer:ArrayBuffer)=>Array.from(new Uint8Array(buffer)).map(b=>b.toString(16).padStart(2,"0")).join("");
const safeEqual=(a:string,b:string)=>{if(a.length!==b.length)return false;let diff=0;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0;};
async function validSignature(raw:string,provided:string|null,secretValue:string){
 if(!provided||!provided.startsWith("sha256="))return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secretValue),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 const digest=await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(raw));
 return safeEqual(`sha256=${hex(digest)}`,provided);
}

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const u=new URL(req.url);const path=pathOf(req);const a=admin();
 try{
  if(req.method==="GET"&&(path==="/webhook"||u.pathname.endsWith("/webhook"))){
   const mode=u.searchParams.get("hub.mode"),token=u.searchParams.get("hub.verify_token"),challenge=u.searchParams.get("hub.challenge")||"";
   if(mode!=="subscribe"||!token)return new Response("Forbidden",{status:403});
   const {data:accounts}=await a.from("whatsapp_accounts").select("webhook_verify_secret_ref").in("status",["connected","connecting"]);
   for(const acc of accounts||[]){if(acc.webhook_verify_secret_ref&&await secret(acc.webhook_verify_secret_ref)===token)return new Response(challenge,{status:200});}
   return new Response("Forbidden",{status:403});
  }

  if(req.method==="POST"&&(path==="/webhook"||u.pathname.endsWith("/webhook"))){
   const raw=await req.text();let payload:any;try{payload=JSON.parse(raw);}catch{return json({error:"Payload inválido."},400);}
   const entry=payload?.entry?.[0];const change=entry?.changes?.[0];const value=change?.value;const phoneId=value?.metadata?.phone_number_id;
   if(!phoneId)return json({ok:true});
   const {data:account}=await a.from("whatsapp_accounts").select("*").eq("phone_number_id",phoneId).maybeSingle();if(!account)return json({ok:true});
   if(account.app_secret_ref){const appSecret=await secret(account.app_secret_ref);const signature=req.headers.get("x-hub-signature-256");if(!(await validSignature(raw,signature,appSecret)))return json({error:"Assinatura do webhook inválida."},401);}
   for(const msg of value?.messages||[]){
    const {data:existing}=await a.from("whatsapp_messages").select("id").eq("provider_message_id",msg.id).maybeSingle();if(existing)continue;
    const from=msg.from;const contact=(value?.contacts||[]).find((c:any)=>c.wa_id===from);const matchedClient=await matchClient(account.tenant_id,from);const name=matchedClient?.name||contact?.profile?.name||from;
    let {data:conv}=await a.from("whatsapp_conversations").select("*").eq("tenant_id",account.tenant_id).eq("wa_contact_id",from).maybeSingle();
    const isNewConversation=!conv;
    if(!conv){const created=await a.from("whatsapp_conversations").insert({tenant_id:account.tenant_id,account_id:account.id,client_id:matchedClient?.id||null,wa_contact_id:from,contact_name:name,last_message_at:new Date().toISOString(),unread_count:1,status:"open"}).select().single();conv=created.data;}
    else await a.from("whatsapp_conversations").update({client_id:conv.client_id||matchedClient?.id||null,contact_name:name,last_message_at:new Date().toISOString(),unread_count:(conv.unread_count||0)+1,status:"open"}).eq("id",conv.id);
    const body=msg.text?.body||msg.button?.text||msg.interactive?.button_reply?.title||msg.interactive?.list_reply?.title||"";
    const {data:stored,error:storeError}=await a.from("whatsapp_messages").insert({tenant_id:account.tenant_id,conversation_id:conv.id,provider_message_id:msg.id,direction:"inbound",message_type:msg.type||"text",body,payload:msg,status:"received"}).select("id").single();if(storeError)throw storeError;
    const input={conversation_id:conv.id,client_id:conv.client_id||matchedClient?.id||null,client_whatsapp:from,client_name:name,wa_contact_id:from,contact_name:name,body,message_type:msg.type||"text",provider_message_id:msg.id};
    if(isNewConversation)await fire(account.tenant_id,"whatsapp.conversation_started","whatsapp_conversation",conv.id,input);
    await fire(account.tenant_id,"whatsapp.message_received","whatsapp_message",stored.id,input);
   }
   for(const st of value?.statuses||[]){await a.from("whatsapp_messages").update({status:st.status,payload:st}).eq("provider_message_id",st.id);}
   return json({ok:true});
  }

  const user=await actor(req);if(!user)return json({error:"Sessão expirada."},401);
  if(path==="/status"&&req.method==="GET"){
   if(!user.can_read)return json({error:"Você não tem permissão para acessar o WhatsApp."},403);
   const {data,error}=await a.from("whatsapp_accounts").select("id,tenant_id,provider,phone_number_id,business_account_id,display_phone,status,settings,app_secret_ref,created_at").eq("tenant_id",user.tenant_id).maybeSingle();if(error)throw error;
   return json(data?{...data,app_secret_configured:Boolean(data.app_secret_ref)}:{status:"disconnected",app_secret_configured:false});
  }
  if(path==="/test"&&req.method==="POST"){
   if(!user.can_manage)return json({error:"Somente administradores podem testar a conexão."},403);
   const {data:account}=await a.from("whatsapp_accounts").select("*").eq("tenant_id",user.tenant_id).maybeSingle();if(!account?.token_secret_ref||!account?.phone_number_id)return json({error:"WhatsApp ainda não configurado."},400);
   const access=await secret(account.token_secret_ref);try{const provider=await testProvider(account.phone_number_id,access);await a.from("whatsapp_accounts").update({status:"connected"}).eq("id",account.id).eq("tenant_id",user.tenant_id);return json({ok:true,status:"connected",provider});}catch(error){await a.from("whatsapp_accounts").update({status:"error"}).eq("id",account.id).eq("tenant_id",user.tenant_id);throw error;}
  }
  if(path==="/conversations"&&req.method==="GET"){
   if(!user.can_read)return json({error:"Você não tem permissão para acessar as conversas."},403);
   const {data,error}=await a.from("whatsapp_conversations").select("*").eq("tenant_id",user.tenant_id).order("last_message_at",{ascending:false});if(error)throw error;return json(data||[]);
  }
  if(path.startsWith("/messages/")&&req.method==="GET"){
   if(!user.can_read)return json({error:"Você não tem permissão para acessar as mensagens."},403);
   const id=path.split("/")[2];const {data:conv}=await a.from("whatsapp_conversations").select("id,tenant_id").eq("id",id).eq("tenant_id",user.tenant_id).single();if(!conv)return json({error:"Conversa não encontrada."},404);
   const {data,error}=await a.from("whatsapp_messages").select("*").eq("tenant_id",user.tenant_id).eq("conversation_id",id).order("created_at");if(error)throw error;if(user.can_write)await a.from("whatsapp_conversations").update({unread_count:0}).eq("id",id).eq("tenant_id",user.tenant_id);return json(data||[]);
  }
  if(path==="/configure"&&req.method==="POST"){
   if(!user.can_manage)return json({error:"Somente administradores da empresa podem configurar o WhatsApp."},403);
   const b=await req.json();if(!b.phone_number_id||!b.access_token||!b.verify_token||!b.app_secret)return json({error:"Informe Phone Number ID, Access Token, Verify Token e Meta App Secret."},400);
   await testProvider(String(b.phone_number_id),String(b.access_token));
   const tenantId=user.tenant_id;const tokenRef=`wa_access_${tenantId}_${b.phone_number_id}`;const verifyRef=`wa_verify_${tenantId}_${b.phone_number_id}`;const appRef=`wa_app_${tenantId}_${b.phone_number_id}`;
   for(const [ref,value] of [[tokenRef,b.access_token],[verifyRef,b.verify_token],[appRef,b.app_secret]]){const r=await a.rpc("store_integration_secret",{secret_name:ref,secret_value:value});if(r.error)throw r.error;}
   const {data,error}=await a.from("whatsapp_accounts").upsert({tenant_id:tenantId,provider:"meta_cloud",phone_number_id:b.phone_number_id,business_account_id:b.business_account_id||"",display_phone:b.display_phone||"",token_secret_ref:tokenRef,webhook_verify_secret_ref:verifyRef,app_secret_ref:appRef,status:"connected",settings:b.settings||{}},{onConflict:"tenant_id,phone_number_id"}).select("id,tenant_id,phone_number_id,business_account_id,display_phone,status").single();if(error)throw error;return json({...data,app_secret_configured:true,provider_verified:true});
  }
  if(path==="/send"&&req.method==="POST"){
   if(!user.can_write)return json({error:"Você não tem permissão para enviar mensagens."},403);
   const b=await req.json();if(!b.to||!b.body)return json({error:"Informe destinatário e mensagem."},400);
   const {data:account}=await a.from("whatsapp_accounts").select("*").eq("tenant_id",user.tenant_id).eq("status","connected").maybeSingle();if(!account)return json({error:"WhatsApp não conectado ou com teste pendente."},400);
   const access=await secret(account.token_secret_ref);const response=await fetch(`https://graph.facebook.com/${graphVersion}/${account.phone_number_id}/messages`,{method:"POST",headers:{Authorization:`Bearer ${access}`,"Content-Type":"application/json"},body:JSON.stringify({messaging_product:"whatsapp",to:digits(b.to),type:"text",text:{body:b.body,preview_url:false}})});
   const result=await response.json();if(!response.ok)return json({error:result?.error?.message||"Falha no envio pelo WhatsApp.",provider:result},400);
   const waId=digits(b.to);let {data:conv}=await a.from("whatsapp_conversations").select("*").eq("tenant_id",user.tenant_id).eq("wa_contact_id",waId).maybeSingle();
   if(!conv){const matchedClient=b.client_id?null:await matchClient(user.tenant_id,waId);const c=await a.from("whatsapp_conversations").insert({tenant_id:user.tenant_id,account_id:account.id,client_id:b.client_id||matchedClient?.id||null,wa_contact_id:waId,contact_name:b.contact_name||matchedClient?.name||waId,last_message_at:new Date().toISOString(),status:"open"}).select().single();conv=c.data;}
   const providerId=result?.messages?.[0]?.id||null;const {data:stored,error:storeError}=await a.from("whatsapp_messages").insert({tenant_id:user.tenant_id,conversation_id:conv.id,provider_message_id:providerId,direction:"outbound",message_type:"text",body:b.body,payload:result,status:"sent"}).select("id").single();if(storeError)throw storeError;await a.from("whatsapp_conversations").update({last_message_at:new Date().toISOString()}).eq("id",conv.id).eq("tenant_id",user.tenant_id);
   await fire(user.tenant_id,"whatsapp.message_sent","whatsapp_message",stored.id,{conversation_id:conv.id,client_id:b.client_id||conv.client_id||null,client_whatsapp:waId,client_name:b.contact_name||conv.contact_name||waId,body:b.body,provider_message_id:providerId,actor_id:user.id});
   return json({ok:true,message_id:providerId,conversation_id:conv.id});
  }
  return json({error:"Rota não encontrada."},404);
 }catch(e){return json({error:(e as Error).message||"Erro interno."},500);}
});