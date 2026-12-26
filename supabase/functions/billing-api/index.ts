import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { ATR_TENANT, ATR_OWNER, financeOwner, financeIdentity, subscriptionIdentity, providerState, ledgerPatch, summarizeReconciliation } from "./reconciliation.mjs";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type, asaas-access-token","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const base=Deno.env.get("SUPABASE_URL")||"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"",appUrl=(Deno.env.get("APP_URL")||"https://saas.atrstudio.com.br").replace(/\/+$/,"");
const admin=()=>createClient(base,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const pathOf=(req:Request)=>{const u=new URL(req.url);return u.searchParams.get("path")||u.pathname.replace(/^\/billing-api/,"")||"/"};
async function secret(name:string){const {data,error}=await admin().rpc("read_integration_secret",{secret_name:name});if(error)throw error;return data as string;}

type Actor={id:string;tenant_id:string;is_super_admin:boolean;can_read:boolean;can_write:boolean};
async function actor(req:Request):Promise<Actor|null>{const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return null;const a=admin();const {data:u,error}=await a.auth.getUser(token);if(error||!u.user)return null;const {data:p}=await a.from("profiles").select("id,is_super_admin").eq("id",u.user.id).single();if(!p)return null;const client=createClient(base,anonKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});const {data:tid,error:te}=await client.rpc("current_tenant_id");if(te||!tid)return null;const [{data:r},{data:w}]=await Promise.all([client.rpc("tenant_has_permission",{target_tenant:tid,permission_key:"billing.read"}),client.rpc("tenant_has_permission",{target_tenant:tid,permission_key:"billing.write"})]);return{id:p.id,tenant_id:String(tid),is_super_admin:Boolean(p.is_super_admin),can_read:r===true,can_write:w===true};}

async function asaasConfig(){const a=admin();const {data,error}=await a.from("platform_integrations").select("status,config,secret_refs").eq("provider","asaas").maybeSingle();if(error)throw error;const apiRef=data?.secret_refs?.api_key||"",hookRef=data?.secret_refs?.webhook_token||"";return{configured:Boolean(apiRef),environment:data?.config?.environment||"sandbox",baseUrl:data?.config?.base_url||(data?.config?.environment==="production"?"https://api.asaas.com/v3":"https://api-sandbox.asaas.com/v3"),apiKey:apiRef?await secret(apiRef):"",webhookToken:hookRef?await secret(hookRef):""};}
async function asaasRequest(path:string,init:RequestInit={}){const cfg=await asaasConfig();if(!cfg.apiKey)throw new Error("ASAAS ainda não configurado pelo Super Admin.");const response=await fetch(`${cfg.baseUrl}${path}`,{...init,headers:{"Content-Type":"application/json","User-Agent":"ATR-SAAS/1.0",access_token:cfg.apiKey,...(init.headers||{})}});const result=await response.json().catch(()=>({}));if(!response.ok){const detail=result?.errors?.map((item:any)=>item?.description).filter(Boolean).join(" ")||result?.error||"O ASAAS recusou a solicitação.";throw new Error(detail);}return result;}
const refFor=(tenantId:string,planId:string)=>`atrsaas|${tenantId}|${planId}`;
const parseRef=(value:any)=>{const [prefix,tenant_id,plan_id]=String(value||"").split("|");return prefix==="atrsaas"&&tenant_id&&plan_id?{tenant_id,plan_id}:null;};
const nextDue=()=>{const d=new Date();d.setUTCDate(d.getUTCDate()+1);return d.toISOString().slice(0,10);};
const asIso=(value:any)=>value?new Date(`${String(value).slice(0,10)}T00:00:00.000Z`).toISOString():null;
const subscriptionStatus=(value:any)=>String(value||"").toUpperCase()==="ACTIVE"?"active":["INACTIVE","DELETED"].includes(String(value||"").toUpperCase())?"cancelled":"past_due";
function providerEventAt(event:any){const raw=String(event?.dateCreated||"").trim();if(!raw)return new Date();const normalized=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)?raw.replace(" ","T")+"Z":raw;const parsed=new Date(normalized);return Number.isNaN(parsed.getTime())?new Date():parsed;}
function isFresh(last:any,eventAt:Date){if(!last)return true;const previous=new Date(last);return Number.isNaN(previous.getTime())||eventAt.getTime()>=previous.getTime();}

const FINANCE_COLUMNS="id,tenant_id,kind,amount,status,client_id,project_id,schedule_id,asaas_payment_id,asaas_status,asaas_synced_at,clients!finance_client_id_fkey(tenant_id),projects!finance_project_id_fkey(tenant_id,client_id),finance_schedules!finance_schedule_id_fkey(tenant_id,client_id)";
const SUBSCRIPTION_COLUMNS="id,tenant_id,provider,provider_subscription_id,provider_customer_id,plan_id,last_provider_event_at";
const spToday=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date());
const validProviderTime=(event:any)=>{const raw=String(event?.dateCreated||"").trim(),value=/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.test(raw)?raw.replace(" ","T")+"Z":raw;return !!raw&&Number.isFinite(Date.parse(value));};
const checkedRows=(r:any)=>{if(r.error)throw r.error;if(r.count!==undefined&&r.count!==null&&r.count!==r.data?.length)throw Error("Volume excede a prévia; nenhuma contagem parcial é exibida.");return r.data||[];};
async function financeReconciliationPreview(user:Actor,req:Request){
 if(!user.is_super_admin||user.id!==ATR_OWNER||user.tenant_id!==ATR_TENANT||!user.can_read)return json({error:"Essa revisão é exclusiva do proprietário da ATR Studio."},403);
 const a=admin(),token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");
 const own=createClient(base,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const permission=await own.rpc("tenant_has_permission",{target_tenant:user.tenant_id,permission_key:"finance.read"});
 if(permission.error||permission.data!==true)return json({error:"Sem permissão financeira."},403);
 const limit=await a.rpc("api_rate_allow",{p_bucket_key:"asaas-reconciliation:"+user.id,p_max_hits:6,p_window_seconds:60});
 if(limit.error||limit.data!==true)return json({error:"Tente mais tarde."},429);
 const [f,s,e,c,r,t]=await Promise.all([
  a.from("finance").select(FINANCE_COLUMNS,{count:"exact"}).limit(1000),
  a.from("subscriptions").select(SUBSCRIPTION_COLUMNS,{count:"exact"}).eq("provider","asaas").limit(1000),
  // Projection strips all personal billing fields and invoice URLs before they enter review memory.
  a.from("billing_events").select("id,provider,event_type,tenant_id,provider_created_at,processed_at,provider_event_date:payload->>dateCreated,payment_id:payload->payment->>id,payment_status:payload->payment->>status,payment_subscription:payload->payment->>subscription,payment_customer:payload->payment->>customer,payment_ref:payload->payment->>externalReference,payment_value:payload->payment->>value,payment_net:payload->payment->>netValue,billing_type:payload->payment->>billingType,deleted:payload->payment->>deleted,credit_date:payload->payment->>creditDate",{count:"exact"}).eq("provider","asaas").like("event_type","PAYMENT_%").limit(1000),
  a.from("platform_integrations").select("status,config").eq("provider","asaas").maybeSingle(),
  a.from("profiles").select("email,is_super_admin").eq("id",user.id).maybeSingle(),
  a.from("tenants").select("status").eq("id",user.tenant_id).maybeSingle()
 ]);
 if(c.error||r.error||t.error||t.data?.status!=="active"||!r.data?.is_super_admin||String(r.data.email||"").trim().toLowerCase()!=="tramposshop@gmail.com")return json({error:"Não foi possível confirmar a conta proprietária."},403);
 const current=await own.rpc("current_tenant_id");if(current.error||current.data!==user.tenant_id)return json({error:"Empresa ativa alterada."},409);
 const finance=checkedRows(f),subscriptions=checkedRows(s),events=checkedRows(e).map((x:any)=>({id:x.id,provider:x.provider,event_type:x.event_type,tenant_id:x.tenant_id,provider_created_at:validProviderTime({dateCreated:x.provider_event_date})?x.provider_created_at:null,processed_at:x.processed_at,payment:{id:x.payment_id,status:x.payment_status,subscription:x.payment_subscription,customer:x.payment_customer,externalReference:x.payment_ref,value:x.payment_value,netValue:x.payment_net,billingType:x.billing_type,deleted:x.deleted==="true",creditDate:x.credit_date}}));
 const preview=summarizeReconciliation({tenant:user.tenant_id,finance,subscriptions,events,today:spToday(),configured:c.data?.status==="configured"&&c.data?.config?.environment==="production"});
 return new Response(JSON.stringify({...preview,checked_at:new Date().toISOString()}),{headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store","Referrer-Policy":"no-referrer"}});
}
async function safeHostingSync(user:Actor,req:Request,link:boolean){
 if(!user.can_write&&!user.is_super_admin)return json({error:"Sem permissão de cobrança."},403);
 const b=await req.json().catch(()=>({})),financeId=String(b.finance_id||"");
 if(!/^[0-9a-f-]{36}$/i.test(financeId))return json({error:"Identificador inválido."},400);
 const a=admin(),token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");
 const own=createClient(base,anonKey,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const permission=await own.rpc("tenant_has_permission",{target_tenant:user.tenant_id,permission_key:"finance.write"});
 if(permission.error||permission.data!==true)return json({error:"Sem permissão financeira."},403);
 const rate=await a.rpc("api_rate_allow",{p_bucket_key:"asaas-verified-link:"+user.id,p_max_hits:8,p_window_seconds:60});
 if(rate.error||rate.data!==true)return json({error:"Tente mais tarde."},429);
 const f=await a.from("finance").select(FINANCE_COLUMNS).eq("id",financeId).eq("tenant_id",user.tenant_id).maybeSingle();
 if(f.error)throw f.error;
 const entry=f.data,paymentId=link?String(b.asaas_payment_id||"").trim():String(entry?.asaas_payment_id||"");
 if(!entry||entry.kind!=="receber")return json({error:"Conta a receber não encontrada."},404);
 if(!/^pay_[a-zA-Z0-9]+$/.test(paymentId))return json({error:"Vincule uma cobrança Asaas válida."},400);
 if(!financeOwner(entry)||entry.asaas_payment_id&&entry.asaas_payment_id!==paymentId)return json({error:"Cliente/projeto ou cobrança ainda sem vínculo inequívoco. Revise a relação antes de conciliar."},409);
 const existing=await a.from("finance").select("id").eq("asaas_payment_id",paymentId).limit(2);
 if(existing.error)throw existing.error;
 if((existing.data||[]).some((x:any)=>x.id!==entry.id))return json({error:"A cobrança já possui vínculo. Revise manualmente."},409);
 const remote=await asaasRequest("/payments/"+encodeURIComponent(paymentId)).catch(()=>null);
 if(!remote)return json({error:"Não foi possível comprovar esta cobrança no Asaas."},409);
 if(!financeIdentity(remote,entry,paymentId))return json({error:"Vínculo não comprovado no Asaas. É necessária referência externa exata do lançamento, do cliente e da empresa; valor igual não comprova identidade."},409);
 const current=await own.rpc("current_tenant_id");if(current.error||current.data!==user.tenant_id)return json({error:"Empresa ativa alterada."},409);
 const today=spToday(),state=providerState(remote,"MANUAL_SYNC",today),patch={...ledgerPatch(entry,remote,state,today),asaas_payment_id:paymentId,asaas_synced_at:new Date().toISOString()};
 // Do not change amount, client, project or invoice URL; optimistic checks prevent concurrent reassignment.
 let query=a.from("finance").update(patch).eq("id",entry.id).eq("tenant_id",entry.tenant_id).eq("client_id",entry.client_id).eq("amount",entry.amount);
 query=entry.project_id?query.eq("project_id",entry.project_id):query.is("project_id",null);
 query=entry.schedule_id?query.eq("schedule_id",entry.schedule_id):query.is("schedule_id",null);
 query=entry.asaas_payment_id?query.eq("asaas_payment_id",entry.asaas_payment_id):query.is("asaas_payment_id",null);
 query=entry.asaas_synced_at?query.eq("asaas_synced_at",entry.asaas_synced_at):query.is("asaas_synced_at",null);
 const {data,error}=await query.select("id,asaas_status,status,asaas_synced_at").maybeSingle();
 if(error||!data)return json({error:"Vínculo alterado durante a revisão; atualize a página."},409);
 return json(data);
}

async function handleWebhook(event:any){
 const a=admin(),eventId=String(event?.id||"").trim(),type=String(event?.event||"").trim();
 if(!eventId||!type)throw new Error("Webhook ASAAS sem id/event.");
 const {data:seen,error:seenError}=await a.from("billing_events").select("id").eq("id",eventId).maybeSingle();if(seenError)throw seenError;if(seen)return {duplicate:true};
 const eventAt=providerEventAt(event);let tenantId:string|null=null;
 if(type.startsWith("CHECKOUT_")){
  const checkout=event?.checkout||{},ref=parseRef(checkout?.externalReference);tenantId=ref?.tenant_id||null;
  if(ref){
   const {data:existing}=await a.from("subscriptions").select("status,last_provider_event_at").eq("tenant_id",ref.tenant_id).maybeSingle();
   if(isFresh(existing?.last_provider_event_at,eventAt)){
    const patch:any={provider:"asaas",provider_checkout_id:String(checkout?.id||""),plan_id:ref.plan_id,last_invoice_status:type.toLowerCase(),last_provider_event_at:eventAt.toISOString(),updated_at:new Date().toISOString()};
    if(type==="CHECKOUT_PAID")patch.status="active";
    await a.from("subscriptions").upsert({tenant_id:ref.tenant_id,...patch},{onConflict:"tenant_id"});
    if(type==="CHECKOUT_PAID")await a.from("tenants").update({status:"active"}).eq("id",ref.tenant_id);
   }
  }
 }else if(type.startsWith("SUBSCRIPTION_")){
  const sub=event?.subscription||{},ref=parseRef(sub?.externalReference);let existing:any=null;
  if(ref){const result=await a.from("subscriptions").select("tenant_id,plan_id,last_provider_event_at").eq("tenant_id",ref.tenant_id).maybeSingle();existing=result.data;}
  else if(sub?.id){const result=await a.from("subscriptions").select("tenant_id,plan_id,last_provider_event_at").eq("provider","asaas").eq("provider_subscription_id",String(sub.id)).maybeSingle();existing=result.data;}
  tenantId=ref?.tenant_id||existing?.tenant_id||null;const planId=ref?.plan_id||existing?.plan_id||null;
  if(tenantId&&isFresh(existing?.last_provider_event_at,eventAt)){
   const status=subscriptionStatus(sub?.status);
   await a.from("subscriptions").upsert({tenant_id:tenantId,plan_id:planId||undefined,provider:"asaas",provider_customer_id:String(sub?.customer||""),provider_subscription_id:String(sub?.id||""),status,current_period_end:asIso(sub?.nextDueDate),last_invoice_status:type.toLowerCase(),last_provider_event_at:eventAt.toISOString(),updated_at:new Date().toISOString()},{onConflict:"tenant_id"});
   await a.from("tenants").update({status}).eq("id",tenantId);
  }
 }else if(type.startsWith("PAYMENT_")){
  const payment=event?.payment||{},paymentId=String(payment?.id||"").trim(),subscriptionId=String(payment?.subscription||"").trim();
  if(/^pay_[a-zA-Z0-9]+$/.test(paymentId)&&validProviderTime(event)){
   const [f,s]=await Promise.all([
    a.from("finance").select(FINANCE_COLUMNS).eq("asaas_payment_id",paymentId).limit(2),
    subscriptionId?a.from("subscriptions").select(SUBSCRIPTION_COLUMNS).eq("provider","asaas").eq("provider_subscription_id",subscriptionId).limit(2):Promise.resolve({data:[],error:null})
   ]);
   const linkedFinance=checkedRows(f),linkedSubscriptions=checkedRows(s);
   const state=providerState(payment,type,spToday()),eventIso=eventAt.toISOString();
   if(linkedFinance.length===1&&linkedSubscriptions.length===0&&financeIdentity(payment,linkedFinance[0],paymentId)){
    const linked=linkedFinance[0];tenantId=linked.tenant_id;
    if(!linked.asaas_synced_at||Date.parse(linked.asaas_synced_at)<eventAt.getTime()){
     let q=a.from("finance").update({...ledgerPatch(linked,payment,state,spToday()),asaas_synced_at:eventIso}).eq("id",linked.id).eq("tenant_id",linked.tenant_id).eq("client_id",linked.client_id).eq("asaas_payment_id",paymentId).eq("amount",linked.amount).or("asaas_synced_at.is.null,asaas_synced_at.lt."+eventIso);
     q=linked.project_id?q.eq("project_id",linked.project_id):q.is("project_id",null);
     q=linked.schedule_id?q.eq("schedule_id",linked.schedule_id):q.is("schedule_id",null);
     const updated=await q.select("id").maybeSingle();if(updated.error)throw updated.error;
    }
   }else if(linkedFinance.length===0&&linkedSubscriptions.length===1&&subscriptionIdentity(payment,linkedSubscriptions[0])){
    const existing=linkedSubscriptions[0];tenantId=existing.tenant_id;
    if(!existing.last_provider_event_at||Date.parse(existing.last_provider_event_at)<eventAt.getTime()){
     // Entitlement is distinct from actual cash receipts; preserve payment status semantics for plan access.
     const paid=["PAYMENT_RECEIVED","PAYMENT_CONFIRMED"].includes(type)&&["RECEIVED","RECEIVED_AWAITING_CREDIT","CONFIRMED","RECEIVED_IN_CASH"].includes(state);
     const delinquent=["PAYMENT_OVERDUE","PAYMENT_CREDIT_CARD_CAPTURE_REFUSED","PAYMENT_REFUNDED","PAYMENT_CHARGEBACK_REQUESTED","PAYMENT_CHARGEBACK_DISPUTE"].includes(type);
     const patch:any={last_invoice_status:type.toLowerCase(),last_provider_event_at:eventIso,updated_at:new Date().toISOString()};
     if(paid)patch.status="active";else if(delinquent)patch.status="past_due";
     const update=await a.from("subscriptions").update(patch).eq("id",existing.id).eq("tenant_id",existing.tenant_id).eq("provider","asaas").eq("provider_subscription_id",subscriptionId).eq("provider_customer_id",existing.provider_customer_id).or("last_provider_event_at.is.null,last_provider_event_at.lt."+eventIso).select("id").maybeSingle();
     if(update.error)throw update.error;
     if(update.data&&(paid||delinquent)){const t=await a.from("tenants").update({status:paid?"active":"past_due"}).eq("id",existing.tenant_id);if(t.error)throw t.error;}
    }
   }
  }
 }
 const {error:eventError}=await a.from("billing_events").upsert({id:eventId,provider:"asaas",event_type:type,tenant_id:tenantId,payload:event,provider_created_at:eventAt.toISOString()},{onConflict:"id",ignoreDuplicates:true});if(eventError)throw eventError;
 return {duplicate:false};
}

Deno.serve(async(req)=>{if(req.method==="OPTIONS")return new Response("ok",{headers:cors});const path=pathOf(req),a=admin();try{
 if(path==="/webhook"&&req.method==="POST"){
  const cfg=await asaasConfig();if(!cfg.webhookToken)return json({error:"Webhook ASAAS ainda não configurado."},503);
  const provided=req.headers.get("asaas-access-token")||"";if(provided!==cfg.webhookToken)return json({error:"Token de webhook ASAAS inválido."},401);
  const event=await req.json().catch(()=>null);if(!event)return json({error:"Payload inválido."},400);
  if(!String(event?.id||"").trim()||!String(event?.event||"").trim())return json({error:"Payload ASAAS sem id/event."},400);
  const result=await handleWebhook(event);return json({received:true,duplicate:result.duplicate});
 }
 const user=await actor(req);if(!user)return json({error:"Sessão expirada."},401);

 if(path==="/reconciliation"&&req.method==="GET")return await financeReconciliationPreview(user,req);
 if(path==="/hosting/link-payment"&&req.method==="POST")return await safeHostingSync(user,req,true);
 if(path==="/hosting/sync-payment"&&req.method==="POST")return await safeHostingSync(user,req,false);
 if(path==="/status"&&req.method==="GET"){if(!user.can_read&&!user.is_super_admin)return json({error:"Sem permissão para cobrança."},403);const [{data:plans},{data:sub},cfg]=await Promise.all([a.from("subscription_plans").select("id,code,name,price_monthly,limits,features,active").eq("active",true).order("price_monthly"),a.from("subscriptions").select("*,subscription_plans(*)").eq("tenant_id",user.tenant_id).maybeSingle(),asaasConfig()]);return json({provider:"asaas",configured:cfg.configured,environment:cfg.environment,plans:plans||[],subscription:sub||null});}
 if(path==="/change-plan"&&req.method==="POST"){
  if(!user.can_write)return json({error:"Sem permissão para alterar o plano."},403);
  const b=await req.json().catch(()=>({}));const {data:plan}=await a.from("subscription_plans").select("*").eq("id",b.plan_id).eq("active",true).single();if(!plan)return json({error:"Plano não encontrado."},404);
  const {data:sub}=await a.from("subscriptions").select("provider_subscription_id,status,plan_id").eq("tenant_id",user.tenant_id).maybeSingle();if(!sub?.provider_subscription_id)return json({error:"Assinatura remota não encontrada. Inicie um novo checkout."},409);
  if(sub.plan_id===plan.id&&sub.status==="active")return json({ok:true,unchanged:true,status:"active"});
  const reactivating=["cancelled","suspended"].includes(String(sub.status||""));
  const payload:any={value:Number(plan.price_monthly),cycle:"MONTHLY",description:`Assinatura mensal do plano ${plan.name}`,externalReference:refFor(user.tenant_id,plan.id),updatePendingPayments:false};
  if(reactivating){payload.status="ACTIVE";payload.nextDueDate=nextDue();}
  const remote=await asaasRequest(`/subscriptions/${encodeURIComponent(sub.provider_subscription_id)}`,{method:"PUT",body:JSON.stringify(payload)});
  const status=subscriptionStatus(remote?.status),syncedAt=new Date().toISOString();
  await a.from("subscriptions").update({plan_id:plan.id,status,provider_customer_id:String(remote?.customer||""),current_period_end:asIso(remote?.nextDueDate),last_invoice_status:"subscription_updated",last_provider_event_at:syncedAt,updated_at:syncedAt}).eq("tenant_id",user.tenant_id);
  await a.from("tenants").update({status}).eq("id",user.tenant_id);
  await a.from("audit_logs").insert({tenant_id:user.tenant_id,actor_id:user.id,action:"billing.subscription.change_plan",entity_type:"subscription",entity_id:String(sub.provider_subscription_id),metadata:{provider:"asaas",previous_plan_id:sub.plan_id,plan_id:plan.id,status}});
  return json({ok:true,changed:true,status,plan_id:plan.id});
 }
 if(path==="/cancel"&&req.method==="POST"){
  if(!user.can_write)return json({error:"Sem permissão para cancelar a assinatura."},403);
  const {data:sub}=await a.from("subscriptions").select("provider_subscription_id,status").eq("tenant_id",user.tenant_id).maybeSingle();if(!sub?.provider_subscription_id)return json({error:"Assinatura remota não encontrada."},404);
  if(sub.status==="cancelled")return json({ok:true,unchanged:true,status:"cancelled"});
  await asaasRequest(`/subscriptions/${encodeURIComponent(sub.provider_subscription_id)}`,{method:"PUT",body:JSON.stringify({status:"INACTIVE"})});
  const syncedAt=new Date().toISOString();
  await a.from("subscriptions").update({status:"cancelled",last_invoice_status:"subscription_inactive",last_provider_event_at:syncedAt,updated_at:syncedAt}).eq("tenant_id",user.tenant_id);
  await a.from("tenants").update({status:"cancelled"}).eq("id",user.tenant_id);
  await a.from("audit_logs").insert({tenant_id:user.tenant_id,actor_id:user.id,action:"billing.subscription.cancel",entity_type:"subscription",entity_id:String(sub.provider_subscription_id),metadata:{provider:"asaas"}});
  return json({ok:true,status:"cancelled"});
 }
 if(path==="/checkout"&&req.method==="POST"){
  if(!user.can_write)return json({error:"Sem permissão para contratar ou alterar o plano."},403);const cfg=await asaasConfig();if(!cfg.configured)return json({error:"ASAAS ainda não configurado pelo Super Admin."},400);
  const b=await req.json().catch(()=>({}));const {data:plan}=await a.from("subscription_plans").select("*").eq("id",b.plan_id).eq("active",true).single();if(!plan)return json({error:"Plano não encontrado."},404);
  const {data:current}=await a.from("subscriptions").select("provider_subscription_id").eq("tenant_id",user.tenant_id).maybeSingle();if(current?.provider_subscription_id)return json({error:"Já existe uma assinatura no ASAAS. Use a alteração de plano para evitar cobrança duplicada."},409);
  const {data:tenant}=await a.from("tenants").select("name,legal_name,tax_id,phone,email,address").eq("id",user.tenant_id).single();const externalReference=refFor(user.tenant_id,plan.id),callbackBase=`${appUrl}/app/planos`;
  const customerData:any={name:tenant?.legal_name||tenant?.name||"Cliente ATR SAAS"};if(tenant?.tax_id)customerData.cpfCnpj=String(tenant.tax_id).replace(/\D/g,"");if(tenant?.email)customerData.email=tenant.email;if(tenant?.phone)customerData.phone=String(tenant.phone).replace(/\D/g,"");const address=tenant?.address||{};const cleanAddress=(value:unknown)=>String(value??"").trim();customerData.postalCode=cleanAddress(address.zip).replace(/\D/g,"");customerData.address=cleanAddress(address.street);customerData.addressNumber=cleanAddress(address.number);customerData.province=cleanAddress(address.district);if(address.complement)customerData.complement=cleanAddress(address.complement);const missingAddress=[["postalCode","CEP"],["address","logradouro"],["addressNumber","número"],["province","bairro"]].filter(([key])=>!customerData[key]).map(([,label])=>label);if(missingAddress.length)return json({error:"Complete o endereço da empresa: "+missingAddress.join(", ")+".",code:"INCOMPLETE_BILLING_ADDRESS"},400);
  const payload={billingTypes:["CREDIT_CARD"],chargeTypes:["RECURRENT"],minutesToExpire:60,externalReference,callback:{successUrl:`${callbackBase}?checkout=success`,cancelUrl:`${callbackBase}?checkout=cancelled`,expiredUrl:`${callbackBase}?checkout=expired`},items:[{externalReference:plan.id,name:`ATR SAAS ${plan.name}`,description:`Assinatura mensal do plano ${plan.name}`,quantity:1,value:Number(plan.price_monthly)}],customerData,subscription:{cycle:"MONTHLY",nextDueDate:nextDue()}};
  const checkout=await asaasRequest("/checkouts",{method:"POST",body:JSON.stringify(payload)});const checkoutId=String(checkout?.id||"");if(!checkoutId)return json({error:"ASAAS não retornou o identificador do checkout."},502);
  const url=checkout?.link||(cfg.environment==="production"?`https://asaas.com/checkoutSession/show?id=${encodeURIComponent(checkoutId)}`:`https://sandbox.asaas.com/checkoutSession/show?id=${encodeURIComponent(checkoutId)}`);
  const {data:existing}=await a.from("subscriptions").select("status").eq("tenant_id",user.tenant_id).maybeSingle();await a.from("subscriptions").upsert({tenant_id:user.tenant_id,plan_id:plan.id,provider:"asaas",provider_checkout_id:checkoutId,status:existing?.status||"trial",last_invoice_status:"checkout_created",updated_at:new Date().toISOString()},{onConflict:"tenant_id"});
  await a.from("audit_logs").insert({tenant_id:user.tenant_id,actor_id:user.id,action:"billing.checkout.create",entity_type:"subscription",entity_id:checkoutId,metadata:{provider:"asaas",plan_id:plan.id,environment:cfg.environment}});return json({url,id:checkoutId,provider:"asaas"});
 }
 if(path==="/sync"&&req.method==="POST"){
  if(!user.can_write)return json({error:"Sem permissão para sincronizar cobrança."},403);const {data:sub}=await a.from("subscriptions").select("provider_subscription_id").eq("tenant_id",user.tenant_id).maybeSingle();if(!sub?.provider_subscription_id)return json({ok:true,synced:false});
  const remote=await asaasRequest(`/subscriptions/${encodeURIComponent(sub.provider_subscription_id)}`);const status=subscriptionStatus(remote?.status),syncedAt=new Date().toISOString();
  await a.from("subscriptions").update({status,provider_customer_id:String(remote?.customer||""),current_period_end:asIso(remote?.nextDueDate),last_provider_event_at:syncedAt,updated_at:syncedAt}).eq("tenant_id",user.tenant_id);await a.from("tenants").update({status}).eq("id",user.tenant_id);
  await a.from("audit_logs").insert({tenant_id:user.tenant_id,actor_id:user.id,action:"billing.subscription.sync",entity_type:"subscription",entity_id:String(sub.provider_subscription_id),metadata:{provider:"asaas",status}});
  return json({ok:true,synced:true,status});
 }
 return json({error:"Rota não encontrada."},404);
}catch(e){console.error("billing-api",e);return json({error:(e as Error).message||"Erro interno de cobrança."},500);}});
