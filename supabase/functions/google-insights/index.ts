import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
import {businessProvider,locationPattern,businessMetricsUrl,readBusinessMetrics,businessApiFailure} from "./business-profile.mjs";
import {collectAds,discoverAds,validAdsId} from "./google-ads.mjs";
import {collectionStamp,dailyRunStatus} from "./collection-status.mjs";
import {agencyAccessError,enforceAgencyAccess} from "../_shared/agency-access.ts";
import {agencyStatusTenant} from "../_shared/agency-pilot-rollout.mjs";
import {googleTargets,marketingSnapshot,monthBounds} from "./agency-marketing.mjs";
const base=Deno.env.get("SUPABASE_URL")||"",key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
const db=createClient(base,key,{auth:{persistSession:false,autoRefreshToken:false}});
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,PUT,POST,OPTIONS"};
const json=(x:unknown,status=200)=>new Response(JSON.stringify(x),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
async function secret(name:string){const {data,error}=await db.rpc("read_integration_secret",{secret_name:name});if(error)throw error;return String(data||"");}
const safeId=(v:unknown)=>String(v||"").trim();
async function googleGet(url:string,access:string,options:RequestInit={}){
 const r=await fetch(url,{...options,headers:{Authorization:"Bearer "+access,...options.headers}});
 const data=await r.json().catch(()=>({}));
 if(!r.ok)throw new Error(String(data?.error?.message||data?.error_description||"Google API retornou erro").slice(0,250));
 return data;
}
const businessInfo="https://mybusinessbusinessinformation.googleapis.com/v1/";
const businessAccount="https://mybusinessaccountmanagement.googleapis.com/v1/";
async function businessConnection(tenant:string){
 const {data,error}=await db.from("tenant_integrations").select("status,config,secret_refs,updated_at").eq("tenant_id",tenant).eq("provider",businessProvider).maybeSingle();
 if(error)throw error;
 return data;
}
// A user-selected location is connection configuration. Google response data is not persisted.
function getBusinessLocation(connection:any){
 const location=String(connection?.config?.location_id||"");
 return connection?.status==="connected"&&locationPattern.test(location)?location:"";
}
type BusinessStage="accounts"|"locations"|"metrics";
class BusinessApiError extends Error {
 constructor(readonly details:ReturnType<typeof businessApiFailure>){super(details.message);}
}
async function businessGet(url:string,access:string,stage:BusinessStage){
 try{
  const response=await fetch(url,{headers:{Authorization:"Bearer "+access},signal:AbortSignal.timeout(20000)});
  const data=await response.json().catch(()=>null);
  if(!response.ok||!data)throw new BusinessApiError(businessApiFailure(stage,response.status,data));
  return data;
 }catch(error){
  if(error instanceof BusinessApiError)throw error;
  throw new BusinessApiError(businessApiFailure(stage,0,null));
 }
}
async function loadBusinessMetrics(id:string,access:string){
 const end=new Date(Date.now()-86400000).toISOString().slice(0,10),start=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
 const result=await businessGet(businessMetricsUrl(id,start,end),access,"metrics");
 return {source:"business_profile",property_id:id,period_start:start,period_end:end,metrics:{status:"ok",...readBusinessMetrics(result,start,end)},synced_at:new Date().toISOString()};
}
async function listGooglePages(url:string,key:string,access:string,limit:number,stage:BusinessStage){
 const list:any[]=[];let next="";
 for(let page=0;page<limit;page++){
  const result=await businessGet(url+(next?"&pageToken="+encodeURIComponent(next):""),access,stage);
  if(Array.isArray(result[key]))list.push(...result[key]);
  next=String(result.nextPageToken||"");
  if(!next)break;
 }
 return {list,truncated:Boolean(next)};
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(!["GET","PUT","POST"].includes(req.method))return json({error:"Método não permitido"},405);
 try{
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");
  const {data:ud,error:ue}=await db.auth.getUser(token);
  if(ue||!ud.user)return json({error:"Faça login para consultar dados do Google."},401);
  const usr=createClient(base,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:tenant,error:te}=await usr.rpc("current_tenant_id");
  if(te||!tenant)return json({error:"Empresa não identificada."},403);
  const {data:member}=await db.from("tenant_memberships").select("role").eq("tenant_id",tenant).eq("user_id",ud.user.id).eq("is_active",true).maybeSingle();
  const {data:profile}=await db.from("profiles").select("is_super_admin").eq("id",ud.user.id).maybeSingle();
  if((!member||member.role==="client")&&!profile?.is_super_admin)return json({error:"Acesso não autorizado."},403);
  const q=new URL(req.url).searchParams;
  const mode=q.get("mode");
  const canManage=profile?.is_super_admin===true||["owner","admin"].includes(member?.role||"");
  if(mode==="agency-marketing"){
   if(req.method!=="GET")return json({error:"Método não permitido."},405);
   const bounds=monthBounds(q.get("month"));
   if(!bounds||q.getAll("month").length!==1||q.getAll("mode").length!==1||[...q.keys()].some(x=>x!=="mode"&&x!=="month"))return json({error:"Informe somente o mês de referência."},400);
   const scope=await enforceAgencyAccess({token,actorId:ud.user.id,expectedTenant:agencyStatusTenant(Deno.env.get("AGENCY_ACCESS_MODE"))||tenant,permission:"crm.read",scope:"status"});
   if(scope.status!==200)return json({error:agencyAccessError(scope.status)},scope.status);
   if(scope.tenantId!==tenant)return json({error:"Empresa não confirmada."},403);
   const {data:financeAllowed,error:financeError}=await usr.rpc("tenant_has_permission",{target_tenant:scope.tenantId,permission_key:"finance.read"});
   if(financeError||financeAllowed!==true)return json({error:"Consulta requer acesso ao financeiro."},403);
   const selected=async()=>{
    const [target,connection]=await Promise.all([
     db.from("google_sync_targets").select("ga4_property,ads_customer_id").eq("tenant_id",scope.tenantId).maybeSingle(),
     db.from("tenant_integrations").select("status,updated_at").eq("tenant_id",scope.tenantId).eq("provider","google").maybeSingle(),
    ]);
    if(target.error||connection.error)return null;
    return {connected:connection.data?.status==="connected",updatedAt:connection.data?.updated_at,targets:googleTargets(target.data)};
   };
   const initial=await selected();
   if(!initial)return json({error:"Não foi possível confirmar a configuração Google."},503);
   const envelope={tenant_id:scope.tenantId,month:q.get("month"),connected:initial.connected};
   if(!initial.connected)return json({...envelope,sources:{analytics:{status:"not_connected"},ads:{status:"not_connected"}}});
   const sourceResult=async(source:"analytics"|"ads")=>{
    const id=initial.targets[source];
    if(!id)return {status:"needs_configuration"};
    const property=source==="analytics"?[id,"properties/"+id]:[id];
    const r=await db.from("google_insight_snapshots").select("period_start,period_end,synced_at,metrics")
     .eq("tenant_id",scope.tenantId).eq("source",source).in("property_id",property)
     .lte("period_start",bounds.end).gte("period_end",bounds.start)
     .order("period_end",{ascending:false}).order("synced_at",{ascending:false}).limit(1).maybeSingle();
    if(r.error)return {status:"unavailable"};
    const metric=marketingSnapshot(source,r.data,bounds);
    return metric?{status:"ok",metric}:{status:"no_data"};
   };
   const [analytics,ads]=await Promise.all([sourceResult("analytics"),sourceResult("ads")]);
   const latest=await selected();
   if(!latest||JSON.stringify(initial)!==JSON.stringify(latest))return json({error:"A integração mudou. Consulte novamente."},409);
   return json({...envelope,sources:{analytics,ads}});
  }
  if(mode?.startsWith("business-")){
   const connected=await businessConnection(tenant);
   const authorized=connected?.status==="connected"&&Boolean(connected.secret_refs?.refresh_token);
   const locationId=getBusinessLocation(connected);
   if(req.method==="GET"&&mode==="business-status")return json({authorized,can_manage:canManage,location:locationId?{id:locationId,label:"Ficha vinculada · "+locationId.split("/").pop()}:null});
   const live=req.method==="GET"&&mode==="business-metrics";
   if(live&&(!authorized||!locationId))return json({snapshot:null});
   if(!live&&!canManage)return json({error:"Somente administradores podem gerenciar o Perfil da Empresa."},403);
   const discover=req.method==="GET"&&mode==="business-discover",sync=req.method==="POST"&&mode==="business-sync";
   if(!discover&&!sync&&!live)return json({error:"Método ou ação não permitida."},405);
   if(!authorized)return json({error:"Autorize o Perfil da Empresa com a conta Google que gerencia sua ficha."},409);
   const {data:platform}=await db.from("platform_integrations").select("config,secret_refs").eq("provider","google_oauth").maybeSingle();
   const clientId=safeId(platform?.config?.client_id);
   const refresh=await secret(connected!.secret_refs.refresh_token);
   const clientSecret=platform?.secret_refs?.client_secret?await secret(platform.secret_refs.client_secret):"";
   if(!clientId||!clientSecret||!refresh)return json({error:"Credenciais ausentes. Autorize novamente o Perfil da Empresa."},409);
   const tokenResponse=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refresh,grant_type:"refresh_token"})});
   const tokens=await tokenResponse.json().catch(()=>({}));
   if(!tokenResponse.ok||!tokens.access_token)return json({error:"O Google não renovou a autorização. Reconecte o Perfil da Empresa."},409);
   const access=String(tokens.access_token);
   try{
    if(live){
     const snapshot=await loadBusinessMetrics(locationId,access);
     const latest=await businessConnection(tenant);
     if(latest?.updated_at!==connected?.updated_at||getBusinessLocation(latest)!==locationId)return json({snapshot:null});
     return json({snapshot});
    }
    if(discover){
     const accounts=await listGooglePages(businessAccount+"accounts?pageSize=20","accounts",access,2,"accounts");
     const properties=new Map<string,{id:string,label:string}>();
     let truncated=accounts.truncated||accounts.list.length>20;
     let permissionError:BusinessApiError|undefined;
     for (const account of accounts.list.slice(0,20)){
      if(!/^accounts\/[0-9]{1,30}$/.test(account?.name||""))continue;
      let result;
      try{result=await listGooglePages(businessInfo+account.name+"/locations?readMask=name,title,storeCode&pageSize=100","locations",access,2,"locations");}
      catch(error){
       if(!(error instanceof BusinessApiError)||error.details.code!=="permission_denied")throw error;
       permissionError=error;
       continue;
      }
      truncated ||= result.truncated;
      for(const item of result.list){
       if(locationPattern.test(item?.name||"")&&item.title)properties.set(item.name,{id:item.name,label:item.title+(item.storeCode?" · "+item.storeCode:"")});
      }
     }
     if(!properties.size&&permissionError)throw permissionError;
     return json({properties:[...properties.values()],truncated});
    }
    const {location_id}=await req.json().catch(()=>({}));
    const id=safeId(location_id);
    if(!locationPattern.test(id))return json({error:"Selecione uma ficha da lista autorizada pelo Google."},400);
    const info=await businessGet(businessInfo+id+"?readMask=name,title,storeCode",access,"locations");
    if(info.name!==id||!info.title)return json({error:"O Google não confirmou a ficha escolhida."},409);
    const snapshot=await loadBusinessMetrics(id,access);
    const location={id,label:String(info.title)+(info.storeCode?" · "+info.storeCode:"")};
    if(id!==locationId){
     const {data:updated,error}=await db.from("tenant_integrations").update({config:{location_id:id},updated_at:snapshot.synced_at}).eq("tenant_id",tenant).eq("provider",businessProvider).eq("status","connected").eq("updated_at",connected!.updated_at).select("id").maybeSingle();
     if(error)throw error;
     if(!updated)return json({error:"A conexão mudou durante a consulta. Recarregue e tente novamente."},409);
    }else{
     const latest=await businessConnection(tenant);
     if(latest?.updated_at!==connected?.updated_at)return json({error:"A conexão mudou durante a consulta. Recarregue e tente novamente."},409);
    }
    return json({location,synced_at:snapshot.synced_at,days_with_data:snapshot.metrics.daily.length});
   }catch(error){
    if(error instanceof BusinessApiError)return json({error:error.message,code:error.details.code,stage:error.details.stage},502);
    return json({error:"Não foi possível concluir a operação do Perfil da Empresa. Nenhuma ficha nova foi confirmada."},502);
   }
  }
  if(req.method==="GET"&&q.get("mode")==="diagnostics"){
   const [targetResult,connectionResult,runResult,business,worker]=await Promise.all([
    db.from("google_sync_targets").select("enabled,gsc_property,ga4_property,ads_customer_id,last_sync_at,last_error").eq("tenant_id",tenant).maybeSingle(),
    db.from("tenant_integrations").select("status,secret_refs,updated_at").eq("tenant_id",tenant).eq("provider","google").maybeSingle(),
    db.from("google_sync_runs").select("run_date,status,message,completed_at").eq("tenant_id",tenant).order("run_date",{ascending:false}).limit(1).maybeSingle(),
    businessConnection(tenant),db.rpc("atr_google_worker_active",{p_tenant:tenant})
   ]);
   if(targetResult.error||connectionResult.error||runResult.error)return json({error:"Não foi possível confirmar o estado da integração."},503);
   const target=targetResult.data,connected=connectionResult.data,lastRun=runResult.data;
   const automatic=worker.error===null&&worker.data===true;
   const businessLocation=getBusinessLocation(business);
   const gsc=Boolean(target?.gsc_property),ga4=Boolean(target?.ga4_property),ads=Boolean(target?.ads_customer_id);
   const oauth=connected?.status==="connected"&&Boolean(connected?.secret_refs?.refresh_token);
   const sourceStamp=async(source:string,property:string)=>{
    if(!property)return null;
    const {data,error}=await db.from("google_insight_snapshots").select("source,property_id,period_start,period_end,synced_at,metrics").eq("tenant_id",tenant).eq("source",source).eq("property_id",property).order("synced_at",{ascending:false}).limit(1).maybeSingle();
    return error?{status:"error"}:collectionStamp(source,property,data);
   };
   const [gs,ga,ad]=await Promise.all([sourceStamp("search_console",target?.gsc_property||""),sourceStamp("analytics",target?.ga4_property||""),sourceStamp("ads",target?.ads_customer_id||"")]);
   const [current,latestTarget,latestConnection]=await Promise.all([usr.rpc("current_tenant_id"),db.from("google_sync_targets").select("enabled,gsc_property,ga4_property,ads_customer_id").eq("tenant_id",tenant).maybeSingle(),db.from("tenant_integrations").select("status,updated_at").eq("tenant_id",tenant).eq("provider","google").maybeSingle()]);
   if(current.error||current.data!==tenant||latestTarget.error||latestConnection.error||["enabled","gsc_property","ga4_property","ads_customer_id"].some(k=>(latestTarget.data as any)?.[k]!==(target as any)?.[k])||latestConnection.data?.status!==connected?.status||latestConnection.data?.updated_at!==connected?.updated_at)return json({error:"A conexão ou empresa mudou; consulte novamente."},409);
   return json({connected:connected?.status==="connected",offline_authorized:oauth,enabled:target?.enabled===true,
    sources:{business_profile:{authorized:business?.status==="connected"&&Boolean(business.secret_refs?.refresh_token),configured:Boolean(businessLocation),location_id:businessLocation||null},search_console:{configured:gsc,ready:oauth&&gsc,property_id:target?.gsc_property||null,last_collection:gs,last_attempt:dailyRunStatus("search_console",lastRun)},analytics:{configured:ga4,ready:oauth&&ga4,property_id:target?.ga4_property||null,last_collection:ga,last_attempt:dailyRunStatus("analytics",lastRun)},ads:{configured:ads,ready:oauth&&ads,property_id:target?.ads_customer_id||null,last_collection:ad,last_attempt:dailyRunStatus("ads",lastRun)}},
    last_sync_at:target?.last_sync_at||null,last_error:target?.last_error||null,last_run:lastRun||null,
    automatic_collection_active:automatic,message:automatic?"Executor diário privado agendado para 03h20 e 03h35 (Brasília); confira o resultado e a data da última coleta.":"A fila diária existe, mas não há executor habilitado para esta empresa e propriedades."});
  }
  if(req.method==="GET"&&q.get("mode")==="runs"){
   const {data,error}=await db.from("google_sync_runs").select("run_date,status,message,created_at,completed_at").eq("tenant_id",tenant).order("run_date",{ascending:false}).limit(14);
   if(error)throw error;return json({runs:data||[]});
  }
  if(req.method==="POST"&&q.get("mode")==="run"){
   if((!member||!["owner","admin"].includes(member.role))&&!profile?.is_super_admin)return json({error:"Somente administradores podem iniciar sincronizações."},403);
   const {data:target,error:targetError}=await db.from("google_sync_targets").select("*").eq("tenant_id",tenant).maybeSingle();
   if(targetError)throw targetError;
   if(!target?.enabled)return json({error:"Habilite e salve as propriedades antes de executar a fila."},400);
   const runDate=new Date().toISOString().slice(0,10);
   const {data:existing}=await db.from("google_sync_runs").select("id,status,created_at").eq("tenant_id",tenant).eq("run_date",runDate).maybeSingle();
   if(existing?.status==="success")return json({status:"success",message:"Sincronização de hoje já concluída."});
   if(existing?.status==="running"&&Date.now()-new Date(existing.created_at).getTime()<15*60*1000)return json({error:"Sincronização em andamento."},409);
   if(existing){
    const {data:locked,error:lockError}=await db.from("google_sync_runs").update({status:"running",message:null,created_at:new Date().toISOString(),completed_at:null}).eq("id",existing.id).eq("status",existing.status).select("id").maybeSingle();
    if(lockError)throw lockError;if(!locked)return json({error:"Outra execução assumiu esta fila."},409);
   }else{
    const {error:insertError}=await db.from("google_sync_runs").insert({tenant_id:tenant,run_date:runDate,status:"running"});
    if(insertError)return json({error:"Fila já assumida por outra execução."},409);
   }
   try{
    const params=new URLSearchParams({gsc_property:target.gsc_property||"",ga4_property:target.ga4_property||"",ads_customer_id:target.ads_customer_id||""});
    const response=await fetch(base+"/functions/v1/google-insights?"+params,{headers:{Authorization:"Bearer "+token,apikey:anon}});
    const result=await response.json();
    const expected=[target.gsc_property?"search_console":null,target.ga4_property?"analytics":null,target.ads_customer_id?"ads":null].filter(Boolean) as string[];
    const actual=result.sources||{};
    const failed=expected.filter((name)=>actual[name]?.status!=="ok");
    const errors=failed.map((name)=>name+": "+String(actual[name]?.message||"Nenhuma métrica recebida")).join("; ");
    const status=response.ok&&expected.length>0&&!failed.length&&result.history_saved===true?"success":"failed";
    const message=status==="success"?"Métricas configuradas coletadas e histórico salvo":errors||result.message||(!result.history_saved?"A coleta não foi gravada no histórico.":"Não foi possível obter métricas.");
    await Promise.all([
      db.from("google_sync_runs").update({status,message,completed_at:new Date().toISOString()}).eq("tenant_id",tenant).eq("run_date",runDate),
      db.from("google_sync_targets").update({last_sync_at:status==="success"?new Date().toISOString():target.last_sync_at,last_error:status==="failed"?message:null}).eq("tenant_id",tenant)
    ]);
    return json({status,message,history_saved:result.history_saved===true,results:result.sources||{}},status==="failed"?502:200);
   }catch(e){
    const message=String((e as Error).message||"Falha inesperada").slice(0,400);
    await db.from("google_sync_runs").update({status:"failed",message,completed_at:new Date().toISOString()}).eq("tenant_id",tenant).eq("run_date",runDate);
    return json({status:"failed",message},502);
   }
  }
  if(req.method==="PUT"&&q.get("mode")==="targets"){
   if((!member||!["owner","admin"].includes(member.role))&&!profile?.is_super_admin)return json({error:"Somente administradores podem configurar sincronização."},403);
   const b=await req.json().catch(()=>({}));
   const target={tenant_id:tenant,gsc_property:safeId(b.gsc_property).slice(0,300),ga4_property:safeId(b.ga4_property).slice(0,40),ads_customer_id:safeId(b.ads_customer_id).replace(/-/g,"").slice(0,20),enabled:b.enabled===true};
   if(target.ga4_property&&!/^\d+$/.test(target.ga4_property))return json({error:"O ID da propriedade GA4 precisa ser numérico."},400);
   if(target.ads_customer_id&&!/^\d+$/.test(target.ads_customer_id))return json({error:"ID do Google Ads inválido."},400);
   if(target.enabled&&!target.gsc_property&&!target.ga4_property&&!target.ads_customer_id)return json({error:"Informe uma propriedade Google para ativar a sincronização."},400);
   const {data,error}=await db.from("google_sync_targets").upsert(target,{onConflict:"tenant_id"}).select("*").single();
   if(error)throw error;return json({target:data});
  }
  if(req.method==="GET"&&q.get("mode")==="targets"){
   const {data,error}=await db.from("google_sync_targets").select("*").eq("tenant_id",tenant).maybeSingle();
   if(error)throw error;return json({target:data||null});
  }
  if(mode?.startsWith("ads-")&&!canManage)return json({error:"Somente administradores podem gerenciar o Google Ads."},403);
  if(req.method!=="GET"&&!(mode==="ads-link"&&req.method==="POST"))return json({error:"Método não permitido"},405);

  if(q.get("mode")==="history"){
   const {data:history,error:he}=await db.from("google_insight_snapshots").select("source,property_id,period_start,period_end,metrics,synced_at").eq("tenant_id",tenant).order("synced_at",{ascending:false}).limit(30);
   if(he)throw he;
   return json({history:history||[]});
  }
  const {data:integ,error:ie}=await db.from("tenant_integrations").select("status,config,secret_refs,updated_at").eq("tenant_id",tenant).eq("provider","google").maybeSingle();
  if(ie)throw ie;
  if(integ?.status!=="connected")return json({connected:false,message:"Conecte sua Conta Google antes de consultar as métricas."});
  const {data:platform}=await db.from("platform_integrations").select("config,secret_refs").eq("provider","google_oauth").maybeSingle();
  const refreshRef=integ.secret_refs?.refresh_token;
  if(!refreshRef)return json({connected:true,requires_reconnect:true,message:"Reconecte sua conta Google para autorizar a sincronização offline."});
  const refresh=await secret(refreshRef),clientId=safeId(platform?.config?.client_id),clientSecret=platform?.secret_refs?.client_secret?await secret(platform.secret_refs.client_secret):"";
  if(!clientId||!clientSecret||!refresh)return json({connected:true,requires_reconnect:true,message:"Credenciais ausentes. Reconecte a Conta Google."});
  const tr=await fetch("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,refresh_token:refresh,grant_type:"refresh_token"})});
  const tk=await tr.json().catch(()=>({}));
  if(!tr.ok||!tk.access_token)return json({connected:true,requires_reconnect:true,message:"A autorização Google expirou ou foi revogada. Reconecte sua conta."},409);
  const access=String(tk.access_token);
  if(mode==="ads-discover"&&req.method==="GET"){
   try{
    const ids=await discoverAds(access);
    return json({connected:true,properties:ids.map(id=>({id,label:id.slice(0,3)+"-"+id.slice(3,6)+"-"+id.slice(6)}))});
   }catch(e){return json({error:(e as Error).message},502);}
  }
  if(mode==="ads-link"&&req.method==="POST"){
   if(!canManage)return json({error:"Somente administradores podem vincular uma conta."},403);
   const b=await req.json().catch(()=>({}));
   const id=safeId(b.customer_id).replace(/-/g,"");
   if(!validAdsId(id))return json({error:"Selecione uma conta Google Ads válida."},400);
   try{
    const ids=await discoverAds(access);
    if(!ids.includes(id))return json({error:"A conta escolhida não foi confirmada na lista do Google para este login."},403);
    const end=new Date(Date.now()-86400000).toISOString().slice(0,10),start=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
    const metric=await collectAds(access,id,start,end);
    const {data:current,error:currentError}=await db.from("tenant_integrations").select("status,updated_at").eq("tenant_id",tenant).eq("provider","google").maybeSingle();
    if(currentError||current?.status!=="connected"||current.updated_at!==integ.updated_at)return json({error:"A Conta Google mudou. Abra novamente a conexão e tente de novo."},409);
    const now=new Date().toISOString();
    const {error:historyError}=await db.from("google_insight_snapshots").upsert({tenant_id:tenant,source:"ads",property_id:id,period_start:start,period_end:end,metrics:metric,synced_at:now},{onConflict:"tenant_id,source,property_id,period_start,period_end"});
    if(historyError)return json({error:"O Google respondeu, mas o SaaS não confirmou o salvamento. A conta não foi vinculada."},502);
    const {error:targetError}=await db.from("google_sync_targets").upsert({tenant_id:tenant,ads_customer_id:id},{onConflict:"tenant_id"});
    if(targetError)return json({error:"O SaaS não conseguiu vincular a conta à empresa ativa."},502);
    return json({customer_id:id,days_with_data:metric.daily.length,synced_at:now});
   }catch(e){return json({error:(e as Error).message},502);}
  }
  if(q.get("mode")==="discover"){
   const sources:Record<string,unknown>={};
   try{
    const list=await googleGet("https://www.googleapis.com/webmasters/v3/sites",access);
    sources.search_console={status:"ok",properties:(list.siteEntry||[]).filter((x:any)=>x.permissionLevel!=="siteUnverifiedUser").map((x:any)=>({id:String(x.siteUrl||""),label:String(x.siteUrl||""),permission:x.permissionLevel}))};
   }catch(e){sources.search_console={status:"error",message:(e as Error).message};}
   try{
    const properties:any[]=[];let page="";
    for(let i=0;i<5;i++){
     const url="https://analyticsadmin.googleapis.com/v1beta/accountSummaries?pageSize=200"+(page?"&pageToken="+encodeURIComponent(page):"");
     const result=await googleGet(url,access);
     for(const account of result.accountSummaries||[])for(const p of account.propertySummaries||[])properties.push({id:String(p.property||"").split("/").pop()||"",label:String(p.displayName||p.property||""),account:String(account.displayName||"")});
     page=String(result.nextPageToken||"");if(!page)break;
    }
    sources.analytics={status:"ok",properties};
   }catch(e){sources.analytics={status:"error",message:(e as Error).message};}
   return json({connected:true,sources});
  }
  const property=safeId(q.get("gsc_property")),ga4=safeId(q.get("ga4_property")),adsId=safeId(q.get("ads_customer_id")).replace(/-/g,"");
  const end=new Date(Date.now()-86400000).toISOString().slice(0,10),start=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
  const results:Record<string,unknown>={connected:true,period:{start,end},synced_at:new Date().toISOString(),sources:{}};
  const sources=results.sources as Record<string,unknown>;
  if(property){
   try{
    const rows=await googleGet("https://searchconsole.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(property)+"/searchAnalytics/query",access,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({startDate:start,endDate:end,dimensions:["date"],rowLimit:40})});
    const daily=(rows.rows||[]).map((x:any)=>({date:x.keys?.[0],clicks:x.clicks||0,impressions:x.impressions||0,ctr:x.ctr||0,position:x.position||0}));
    const clicks=daily.reduce((n:number,x:any)=>n+x.clicks,0),impressions=daily.reduce((n:number,x:any)=>n+x.impressions,0);
    sources.search_console={status:"ok",property,clicks,impressions,ctr:impressions?clicks/impressions:0,daily};
   }catch(e){sources.search_console={status:"error",message:(e as Error).message};}
  }else sources.search_console={status:"needs_property",message:"Informe a propriedade Search Console."};
  if(ga4){
   try{
    if(!/^\d+$/.test(ga4))throw new Error("Informe o ID numérico da propriedade GA4.");
    const rows=await googleGet("https://analyticsdata.googleapis.com/v1beta/properties/"+ga4+":runReport",access,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({dateRanges:[{startDate:start,endDate:end}],metrics:[{name:"activeUsers"},{name:"sessions"},{name:"screenPageViews"},{name:"keyEvents"}],dimensions:[{name:"date"}],limit:100})});
    const daily=(rows.rows||[]).map((x:any)=>({date:x.dimensionValues?.[0]?.value,users:Number(x.metricValues?.[0]?.value||0),sessions:Number(x.metricValues?.[1]?.value||0),views:Number(x.metricValues?.[2]?.value||0),conversions:Number(x.metricValues?.[3]?.value||0)}));
    sources.analytics={status:"ok",property:ga4,daily,users:daily.reduce((n:number,x:any)=>n+x.users,0),sessions:daily.reduce((n:number,x:any)=>n+x.sessions,0),views:daily.reduce((n:number,x:any)=>n+x.views,0),conversions:daily.reduce((n:number,x:any)=>n+x.conversions,0)};
   }catch(e){sources.analytics={status:"error",message:(e as Error).message};}
  }else sources.analytics={status:"needs_property",message:"Informe o ID numérico da propriedade GA4."};
  if(adsId){
   try{sources.ads=await collectAds(access,adsId,start,end);}
   catch(e){sources.ads={status:"error",message:(e as Error).message};}
  }else sources.ads={status:"needs_configuration",message:"Vincule uma conta Google Ads autorizada."};
  const records=Object.entries(sources).filter(([,value])=>(value as any)?.status==="ok").map(([source,value])=>({
   tenant_id:tenant,source,property_id:String((value as any).property||(value as any).customer_id||""),period_start:start,period_end:end,metrics:value,synced_at:results.synced_at as string
  })).filter(r=>r.property_id);
  if(records.length){
   const {error:saveError}=await db.from("google_insight_snapshots").upsert(records,{onConflict:"tenant_id,source,property_id,period_start,period_end"});
   if(saveError){console.error("google-insights snapshot",saveError.message);results.history_saved=false;}
   else results.history_saved=true;
  }
  return json(results);
 }catch(e){console.error("google-insights",e);return json({error:"Não foi possível consultar as APIs Google. Verifique a autorização e as configurações."},500);}
});
