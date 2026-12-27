import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { monitorConfig, monitorOverview, runMonitor, sendMonitorUpdate, syncMetrics } from "./seo-monitor.ts";
import { technicalAudit, googleAudit, editableSite } from "./seo.ts";
import { ATR_TENANT, ATR_SITE, ATR_GSC, centralSite, centralOs, OS_SITE, buildOsRealtime, buildOsSummary, buildAcquisitionSummary, canReadAssetContext, assetSiteScope, buildScopedAssetSites } from "./acquisition-model.mjs";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const cleanEmail=(v:unknown)=>String(v||"").trim().toLowerCase();
const num=(v:unknown)=>Number(v||0);
const nowIso=()=>new Date().toISOString();

type Actor={id:string;tenant_id:string;is_super_admin:boolean;can_manage:boolean;role:string;token:string};
async function actor(req:Request):Promise<Actor|null>{
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return null;
 const svc=admin();const {data:u,error}=await svc.auth.getUser(token);if(error||!u.user)return null;
 const user=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
 const [{data:tid,error:tidErr},{data:p,error:pErr}]=await Promise.all([
   user.rpc("current_tenant_id"),
   svc.from("profiles").select("id,is_super_admin,role").eq("id",u.user.id).single()
 ]);
 if(tidErr||pErr||!tid||!p)return null;
 const [{data:membership},{data:manage}]=await Promise.all([
   svc.from("tenant_memberships").select("role,is_active").eq("tenant_id",tid).eq("user_id",u.user.id).eq("is_active",true).maybeSingle(),
   user.rpc("can_manage_tenant",{target_tenant:tid})
 ]);
 const role=membership?.role||p.role||"member";if(role==="client"||(!membership&&!p.is_super_admin))return null;
 return{id:u.user.id,tenant_id:String(tid),is_super_admin:Boolean(p.is_super_admin),can_manage:manage===true||Boolean(p.is_super_admin),role,token};
}
async function audit(a:Actor,action:string,entity_type:string,entity_id:string="",metadata:Record<string,unknown>={}){
 await admin().from("audit_logs").insert({tenant_id:a.tenant_id,actor_id:a.id,action,entity_type,entity_id,metadata});
}
function pathOf(req:Request){const u=new URL(req.url);return u.searchParams.get("path")||"/";}
function bodyFields(body:any,keys:string[]){const out:Record<string,unknown>={};for(const k of keys)if(Object.prototype.hasOwnProperty.call(body||{},k))out[k]=body[k];return out;}

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
   if(pathOf(req)==="/seo-monitor-worker"&&req.method==="POST"){
     const candidate=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");
     if(!/^[a-f0-9-]{72}$/.test(candidate))return json({error:"Credencial inválida."},401);
     const svc=admin();
     const auth=await svc.rpc("seo_monitor_worker_authorized",{candidate});
     if(auth.error||auth.data!==true)return json({error:"Credencial inválida."},401);
     // Read-only scoped diagnostics for the existing authenticated monitor worker.
     // No caller-supplied tenant, property, URL, stream, or visitor identifiers.
     const diagnostic=new URL(req.url).searchParams.get("diagnostic");
     if(diagnostic!==null){
       if(diagnostic!=="realtime-studio")return json({error:"Diagnóstico inválido."},400);
       const gate=await svc.rpc("api_rate_allow",{p_bucket_key:"acquisition-live:worker-diagnostic",p_max_hits:2,p_window_seconds:60});
       if(gate.error||gate.data!==true)return json({error:"Aguarde antes de atualizar."},gate.error?503:429);
       const {data:site,error}=await svc.from("seo_sites").select("id,tenant_id,domain,status,gsc_property,ga4_property,monitor_config").eq("tenant_id",ATR_TENANT).eq("domain",ATR_SITE).is("client_id",null).maybeSingle();
       if(error||!site||!centralSite(ATR_TENANT,site))return json({status:"needs_connection"},409);
       const result=await googleAudit(svc,ATR_TENANT,site,"live-visitors");
       const live=(result as any)?.sources?.live;
       return new Response(JSON.stringify({status:live?.status||"error",reason:typeof live?.reason==="string"?live.reason:null,active_users:live?.status==="ok"?live.active_users:null,country_count:live?.status==="ok"?live.countries.length:null,city_count:live?.status==="ok"?live.cities.length:null,collected_at:result.checked_at}),{headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
     }
     const {data,error}=await svc.rpc("seo_monitor_due_sites");
     if(error)throw error;
     const hour=new Date().getUTCHours();
     const results=await Promise.allSettled((data||[]).map(async(site:any)=>{
       const result=await runMonitor(svc,site,hour!==6);
       if(result&&site.gsc_property&&(hour===6||centralOs(site.tenant_id,site)))await syncMetrics(svc,site);
       if(result&&result.collected)await sendMonitorUpdate(svc,site,hour===6);
       return result;
     }));
     return json({attempted:results.length,failed:results.filter(result=>result.status==="rejected"||result.value?.status==="failed").length});
   }
   const a=await actor(req);if(!a)return json({error:"Sessão inválida ou acesso não autorizado."},401);
   const svc=admin(),raw=pathOf(req),parts=raw.split("/").filter(Boolean),root=parts[0]||"",id=parts[1]||"";

   if(req.method==="GET"&&((["acquisition-summary","acquisition-os-realtime"].includes(root)&&parts.length===1)||root==="acquisition-asset-sites"||root==="acquisition-live")){
     if(a.tenant_id!==ATR_TENANT||!["owner","admin"].includes(a.role))return json({error:"Painel indisponível para esta empresa."},403);
     const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+a.token}},auth:{persistSession:false,autoRefreshToken:false}});
     const permission=await user.rpc("tenant_has_permission",{target_tenant:a.tenant_id,permission_key:"crm.read"});
     if(permission.error||permission.data!==true)return json({error:"Acesso ao CRM obrigatório."},403);
     const rate=await svc.rpc("api_rate_allow",{p_bucket_key:"acquisition:"+a.tenant_id+":"+a.id,p_max_hits:20,p_window_seconds:60});
     if(rate.error||rate.data!==true)return json({error:"Aguarde antes de atualizar."},rate.error?503:429);
     if(root==="acquisition-live"){
       if(parts.length!==2||!canReadAssetContext(a,permission.data))return json({error:"Escopo não autorizado."},403);
       const domain=id==="studio"?ATR_SITE:id==="os"?OS_SITE:assetSiteScope(id)?.domain;
       if(!domain)return json({error:"Ativo inválido."},400);
       const response=(status:string,extra:Record<string,unknown>={})=>new Response(JSON.stringify({tenant_id:a.tenant_id,asset:id,site:domain,status,window_minutes:30,...extra}),{headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
       const {data:site,error}=await svc.from("seo_sites").select("id,tenant_id,domain,status,gsc_property,ga4_property,monitor_config").eq("tenant_id",a.tenant_id).eq("domain",domain).is("client_id",null).maybeSingle();
       if(error)return response("error");
       if(!site||site.status!=="active"||!site.ga4_property||(id==="studio"&&!centralSite(a.tenant_id,site))||(id==="os"&&!centralOs(a.tenant_id,site)))return response("needs_connection");
       const limit=await svc.rpc("api_rate_allow",{p_bucket_key:"acquisition-live:"+a.tenant_id,p_max_hits:6,p_window_seconds:60});
       if(limit.error||limit.data!==true)return json({error:"Limite temporário de consultas."},limit.error?503:429);
       const perAsset=await svc.rpc("api_rate_allow",{p_bucket_key:"acquisition-live:"+a.tenant_id+":"+id,p_max_hits:2,p_window_seconds:60});
       if(perAsset.error||perAsset.data!==true)return json({error:"Aguarde antes de atualizar."},perAsset.error?503:429);
       const result=await googleAudit(svc,a.tenant_id,site,"live-visitors");
       const current=await user.rpc("current_tenant_id");
       const recheck=await svc.from("seo_sites").select("id,ga4_property,status").eq("tenant_id",a.tenant_id).eq("id",site.id).eq("domain",domain).is("client_id",null).maybeSingle();
       if(current.error||current.data!==a.tenant_id||recheck.error||!recheck.data||recheck.data.ga4_property!==site.ga4_property||recheck.data.status!=="active")return json({error:"Escopo alterado durante a consulta."},409);
       const live=(result as any)?.sources?.live;
       if(live?.status!=="ok"){const reason=typeof live?.reason==="string"&&/^(stream_admin_http_\d{3}|no_verified_stream|ga4_permission|ga4_quota|ga4_report_failed|unconfirmed_aggregates)$/.test(live.reason)?live.reason:"source_unavailable";console.warn("ATR_LIVE_STATUS "+JSON.stringify({asset:id,status:live?.status||"error",reason}));return response(live?.status==="needs_connection"?"needs_connection":live?.status==="pending"?"pending":"error",{reason});} console.info("ATR_LIVE_STATUS "+JSON.stringify({asset:id,status:"ok"}));
       return response("ok",{property:live.property,stream:live.stream,collected_at:result.checked_at,active_users:live.active_users,countries:live.countries,cities:live.cities});
     }
     if(root==="acquisition-asset-sites"){
       if(!canReadAssetContext(a,permission.data)||parts.length<2||parts.length>3)return json({error:"Escopo não autorizado."},403);
       const scope=assetSiteScope(id,parts[2]||"");
       if(!scope)return json({error:"Ativo inválido."},400);
       let q=svc.from("seo_sites").select("id,tenant_id,client_id,domain,status,gsc_property,ga4_property,google_data").eq("tenant_id",a.tenant_id);
       if(scope.asset==="client"){
         const allowed=await user.rpc("tenant_has_permission",{target_tenant:a.tenant_id,permission_key:"clients.read"});
         if(allowed.error||allowed.data!==true)return json({error:"Acesso aos clientes obrigatório."},403);
         const client=await user.from("clients").select("id").eq("tenant_id",a.tenant_id).eq("id",scope.client_id!).maybeSingle();
         if(client.error||!client.data)return json({error:"Cliente indisponível neste escopo."},404);
         q=q.eq("client_id",scope.client_id!);
       }else q=q.eq("domain",scope.domain!).is("client_id",null);
       const {data,error}=await q.order("domain",{ascending:true}).limit(50);
       if(error)return json({error:"Não foi possível confirmar os sites do ativo."},503);
       const current=await user.rpc("current_tenant_id");
       if(current.error||current.data!==a.tenant_id)return json({error:"Empresa ativa alterada."},409);
       return new Response(JSON.stringify({tenant_id:a.tenant_id,asset:scope.asset,client_id:scope.client_id??null,sites:buildScopedAssetSites(a.tenant_id,scope,data)}),{headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
     }
     if(root==="acquisition-os-realtime"){
       const rateOs=await svc.rpc("api_rate_allow",{p_bucket_key:"acquisition-os-realtime:"+a.tenant_id,p_max_hits:2,p_window_seconds:60});
       if(rateOs.error||rateOs.data!==true)return json({error:"Aguarde antes de atualizar."},rateOs.error?503:429);
       const {data:osSite,error:osError}=await svc.from("seo_sites").select("id,tenant_id,domain,status,gsc_property,ga4_property,monitor_config").eq("tenant_id",a.tenant_id).eq("domain",OS_SITE).maybeSingle();
       if(osError||!osSite||!centralOs(a.tenant_id,osSite))return json({error:"Propriedade ATR OS ainda não confirmada."},409);
       const report=await googleAudit(svc,a.tenant_id,osSite,"os-realtime");
       const current=await user.rpc("current_tenant_id");
       if(current.error||current.data!==a.tenant_id)return json({error:"Empresa ativa alterada."},409);
       return new Response(JSON.stringify(buildOsRealtime(osSite,report)),{headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
     }
     const {data:site,error:siteError}=await svc.from("seo_sites").select("id,tenant_id,domain,status,gsc_property,ga4_property,monitor_config,google_data").eq("tenant_id",a.tenant_id).eq("domain",ATR_SITE).maybeSingle();
     if(siteError||!site||!centralSite(a.tenant_id,site))return json({error:"Confirme as propriedades de SEO da ATR Studio."},409);
     const scope={site_id:site.id,tenant_id:a.tenant_id,site_domain:ATR_SITE};
     const [monitor,run,observations,crm,bridge,receipts,reviews]=await Promise.all([
       svc.from("seo_monitor_metrics").select("property,site_domain,collected_at,channels").match({...scope,property:ATR_GSC}).maybeSingle(),
       svc.from("seo_monitor_runs").select("status,created_at").match(scope).order("created_at",{ascending:false}).limit(1).maybeSingle(),
       svc.rpc("seo_monitor_latest_pages",{target_site:site.id,target_tenant:a.tenant_id,target_domain:ATR_SITE}).select("alerts,observed_at").eq("source","site").limit(240),
       user.from("leads").select("id",{count:"exact",head:true}).eq("tenant_id",a.tenant_id).ilike("source","site").gte("created_at",new Date(Date.now()-30*86400000).toISOString()),
       svc.from("atr_site_lead_sync_state").select("enabled,last_success_at,last_error").eq("tenant_id",a.tenant_id).maybeSingle(),
       svc.from("atr_site_lead_receipts").select("event_id",{count:"exact",head:true}).eq("tenant_id",a.tenant_id),
       svc.from("atr_site_lead_receipts").select("event_id",{count:"exact",head:true}).eq("tenant_id",a.tenant_id).eq("outcome","review")
     ]);
     if(monitor.error||run.error||observations.error||crm.error||bridge.error||receipts.error||reviews.error)return json({error:"Não foi possível confirmar todas as fontes. Tente novamente."},503);
     const {data:osSite,error:osError}=await svc.from("seo_sites").select("id,tenant_id,domain,status,gsc_property,ga4_property,monitor_config").eq("tenant_id",a.tenant_id).eq("domain",OS_SITE).maybeSingle();
     let os=null;
     if(!osError&&osSite&&centralOs(a.tenant_id,osSite)){
       const osMonitor=await svc.from("seo_monitor_metrics").select("property,site_domain,collected_at,channels").match({site_id:osSite.id,tenant_id:a.tenant_id,site_domain:OS_SITE,property:ATR_GSC}).maybeSingle();
       if(!osMonitor.error)os=buildOsSummary(osSite,osMonitor.data);
     }
     const current=await user.rpc("current_tenant_id");
     if(current.error||current.data!==a.tenant_id)return json({error:"Empresa ativa alterada."},409);
     const summary=buildAcquisitionSummary({site,monitor:monitor.data,run:run.data,observations:Array.isArray(observations.data)?observations.data:[],crmCount:crm.count,bridge:bridge.data,receiptCount:receipts.count,reviewCount:reviews.count});
     return new Response(JSON.stringify({...summary,atr_os:os}),{headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
   }

   if(root==="seo-sites"&&id==="portfolio"&&parts.length===2&&req.method==="GET"){
     const {data,error}=await svc.rpc("seo_monitor_portfolio",{target_tenant:a.tenant_id});
     if(error)throw error;
     return json(data||[]);
   }
   if(root==="seo-sites"&&id&&parts[2]==="monitor"){
     const action=parts[3]||"";
     if(parts.length>4)return json({error:"Rota não encontrada."},404);
     const found=await svc.from("seo_sites").select("*").eq("tenant_id",a.tenant_id).eq("id",id).maybeSingle();
     if(found.error)throw found.error;
     const site=found.data;
     if(!site)return json({error:"Site não encontrado."},404);
     if(req.method==="GET"&&!action)return json(await monitorOverview(svc,site));
     if(!a.can_manage)return json({error:"Somente administradores podem alterar o monitoramento."},403);
     if(req.method==="POST"&&["collect","search"].includes(action)){
       if(site.status!=="active")return json({error:"Ative o monitoramento para executar."},400);
       const result=action==="collect"?await runMonitor(svc,site):await syncMetrics(svc,site);
       return result?json(result):json({error:"Já existe uma coleta para este site nesta hora."},429);
     }
     const body=await req.json().catch(()=>({}));
     if(req.method==="PUT"&&!action){
       let config;
       try{config=monitorConfig(body,site.domain);}catch(e){return json({error:(e as Error).message},400);}
       const {data,error}=await svc.from("seo_sites").update({monitor_config:config,updated_at:nowIso()}).eq("tenant_id",a.tenant_id).eq("id",id).eq("updated_at",site.updated_at).select("id").maybeSingle();
       if(error)throw error;
       return data?json(config):json({error:"Cadastro alterado. Recarregue o site."},409);
     }
     if(req.method==="POST"&&action==="task"){
       const observation=await svc.from("seo_page_observations").select("id").eq("tenant_id",a.tenant_id).eq("site_id",id).eq("site_domain",site.domain).eq("id",String(body.observation_id||"")).maybeSingle();
       if(observation.error)throw observation.error;
       if(!observation.data)return json({error:"Evidência não encontrada."},404);
       const title=String(body.title||"").trim().slice(0,180);
       if(!title)return json({error:"Informe um título."},400);
       const result=await svc.from("seo_monitor_tasks").upsert({tenant_id:a.tenant_id,site_id:id,observation_id:observation.data.id,title,responsible:String(body.responsible||"").trim().slice(0,120)},{onConflict:"site_id,observation_id",ignoreDuplicates:true});
       if(result.error)throw result.error;
       return json({ok:true});
     }
     if(req.method==="PUT"&&action==="task"){
       const task=await svc.from("seo_monitor_tasks").select("id,seo_page_observations!inner(site_domain)").eq("tenant_id",a.tenant_id).eq("site_id",id).eq("id",String(body.id||"")).eq("seo_page_observations.site_domain",site.domain).maybeSingle();
       if(task.error)throw task.error;
       if(!task.data)return json({error:"Tarefa não encontrada."},404);
       const updated=await svc.from("seo_monitor_tasks").update({done:body.done===true}).eq("tenant_id",a.tenant_id).eq("site_id",id).eq("id",task.data.id);
       if(updated.error)throw updated.error;
       return json({ok:true});
     }
     return json({error:"Rota não encontrada."},404);
   }

   if(root==="seo-sites"){
     if(parts.length>3||(parts.length===3&&!["audit","google"].includes(parts[2])))return json({error:"Rota não encontrada."},404);
     if(req.method==="GET"){
       let q=svc.from("seo_sites").select("*,clients(name)").eq("tenant_id",a.tenant_id).order("updated_at",{ascending:false});
       if(id)q=q.eq("id",id);
       const {data,error}=await q;if(error)throw error;return json(id?(data?.[0]||null):(data||[]),id&&!data?.length?404:200);
     }
     if(!a.can_manage)return json({error:"Somente administradores podem alterar SEO."},403);
     if(req.method==="POST"&&id&&["audit","google"].includes(parts[2])&&parts.length===3){
       const {data:site,error:readError}=await svc.from("seo_sites").select("*").eq("tenant_id",a.tenant_id).eq("id",id).maybeSingle();
       if(readError)throw readError;if(!site)return json({error:"Site não encontrado."},404);
       if(site.status!=="active")return json({error:"Ative o monitoramento antes de executar."},400);
       const action=parts[2],field=action==="audit"?"technical_audit":"google_data";
       const last=site[field]?.checked_at;
       if(last&&Date.now()-new Date(last).getTime()<30000)return json({error:"Aguarde 30 segundos entre consultas deste site."},429);
       let result;
       try{result=action==="audit"?await technicalAudit(site.domain):await googleAudit(svc,a.tenant_id,site);}
       catch(e){result={status:"error",checked_at:nowIso(),message:(e as Error).message};}
       const payload:any={[field]:result,updated_at:nowIso()};
       if(action==="audit"&&"score" in result&&"issues" in result&&result.status==="complete")Object.assign(payload,{audit_score:result.score,issues:result.issues,last_audit_at:result.checked_at});
       // Compare timestamp so an edit or a newer run cannot be overwritten by this result.
       const {data,error}=await svc.from("seo_sites").update(payload).eq("tenant_id",a.tenant_id).eq("id",id).eq("updated_at",site.updated_at).select("*,clients(name)").maybeSingle();
       if(error)throw error;if(!data)return json({error:"O site foi alterado durante a consulta. Execute novamente."},409);
       await audit(a,"seo.site."+action,"seo_site",id,{status:"status" in result?result.status:"collected"});return json(data);
     }
     if((req.method==="POST"&&!id)||(req.method==="PUT"&&id&&parts.length===2)){
       const b=await req.json().catch(()=>({}));let payload:Record<string,unknown>;
       try{payload=editableSite(b);}catch(e){return json({error:(e as Error).message},400);}
       if(req.method==="POST"&&(!payload.name||!payload.domain))return json({error:"Nome e domínio são obrigatórios."},400);
       if(payload.client_id){
        const {data:client}=await svc.from("clients").select("id").eq("tenant_id",a.tenant_id).eq("id",payload.client_id).maybeSingle();
        if(!client)return json({error:"Cliente não pertence à empresa ativa."},400);
       }
       if(id){
        const {data:current}=await svc.from("seo_sites").select("domain,gsc_property,ga4_property").eq("tenant_id",a.tenant_id).eq("id",id).maybeSingle();
        if(!current)return json({error:"Site não encontrado."},404);
        if(payload.domain&&payload.domain!==current.domain){payload.technical_audit={};payload.google_data={};payload.monitor_config={};}
        else if(('gsc_property'in payload&&payload.gsc_property!==current.gsc_property)||('ga4_property'in payload&&payload.ga4_property!==current.ga4_property))payload.google_data={};
       }
       payload.updated_at=nowIso();
       const q=req.method==="POST"?svc.from("seo_sites").insert({...payload,tenant_id:a.tenant_id}):svc.from("seo_sites").update(payload).eq("tenant_id",a.tenant_id).eq("id",id);
       const {data,error}=await q.select("*").single();if(error)throw error;
       await audit(a,id?"seo.site.update":"seo.site.create","seo_site",data.id,{domain:data.domain});return json(data,id?200:201);
     }
     if(req.method==="DELETE"&&id){
       const {data,error}=await svc.from("seo_sites").delete().eq("tenant_id",a.tenant_id).eq("id",id).select("id,domain").maybeSingle();if(error)throw error;
       if(!data)return json({error:"Registro não encontrado."},404);await audit(a,"seo.site.delete","seo_site",id,{domain:data.domain});return json({ok:true});
     }
   }

   if(root==="traffic-summary"&&req.method==="GET"){
     const since=new Date(Date.now()-30*86400000).toISOString().slice(0,10);
     const [{data:accounts,error:aErr},{data:campaigns,error:cErr},{data:daily,error:dErr}]=await Promise.all([
       svc.from("marketing_ad_accounts").select("*").eq("tenant_id",a.tenant_id),
       svc.from("marketing_campaigns").select("*").eq("tenant_id",a.tenant_id),
       svc.from("marketing_daily_metrics").select("*").eq("tenant_id",a.tenant_id).gte("metric_date",since).order("metric_date",{ascending:true})
     ]);
     if(aErr||cErr||dErr)throw aErr||cErr||dErr;
     const rows=daily?.length?daily:(campaigns||[]).map((c:any)=>({campaign_id:c.id,metric_date:c.updated_at?.slice(0,10)||since,spend:c.total_spent,impressions:c.impressions,clicks:c.clicks,conversions:c.conversions,revenue:num(c.total_spent)*num(c.roas)}));
     const total=(key:string)=>(rows||[]).reduce((s:number,x:any)=>s+num(x[key]),0),spend=total("spend"),clicks=total("clicks"),impressions=total("impressions"),conversions=total("conversions"),revenue=total("revenue");
     const byPlatform=(accounts||[]).map((account:any)=>{const campaignIds=new Set((campaigns||[]).filter((c:any)=>c.ad_account_id===account.id).map((c:any)=>c.id));const related=(rows||[]).filter((x:any)=>campaignIds.has(x.campaign_id));return{platform:account.platform,account_id:account.id,account_name:account.account_name,spend:related.reduce((s:number,x:any)=>s+num(x.spend),0),clicks:related.reduce((s:number,x:any)=>s+num(x.clicks),0),conversions:related.reduce((s:number,x:any)=>s+num(x.conversions),0)}})
     return json({period_days:30,accounts:accounts||[],campaigns:campaigns||[],daily:rows||[],totals:{spend,impressions,clicks,conversions,revenue,ctr:impressions?clicks/impressions*100:0,cpc:clicks?spend/clicks:0,cpl:conversions?spend/conversions:0,roas:spend?revenue/spend:0},by_platform:byPlatform});
   }

   if(root==="authorized-emails"){
     if(!a.can_manage)return json({error:"Acesso administrativo obrigatório."},403);
     if(req.method==="GET"){
       const {data,error}=await svc.from("authorized_emails").select("*").eq("tenant_id",a.tenant_id).order("created_at",{ascending:false});if(error)throw error;return json(data||[]);
     }
     if(req.method==="POST"){
       const b=await req.json().catch(()=>({})),email=cleanEmail(b.email);if(!email||!email.includes("@"))return json({error:"Informe um e-mail válido."},400);
       const payload={tenant_id:a.tenant_id,email,role:String(b.role||"member"),status:String(b.status||"active"),notes:String(b.notes||""),created_by:a.id,updated_at:nowIso()};
       const {data,error}=await svc.from("authorized_emails").upsert(payload,{onConflict:"tenant_id,email"}).select("*").single();if(error)throw error;
       await audit(a,"security.authorized_email.upsert","authorized_email",data.id,{email,status:data.status});return json(data,201);
     }
     if(req.method==="PUT"&&id){
       const b=await req.json().catch(()=>({})),payload=bodyFields(b,["role","status","notes"]);payload.updated_at=nowIso();
       const {data,error}=await svc.from("authorized_emails").update(payload).eq("tenant_id",a.tenant_id).eq("id",id).select("*").single();if(error)throw error;
       await audit(a,"security.authorized_email.update","authorized_email",id,{status:data.status});return json(data);
     }
     if(req.method==="DELETE"&&id){
       const {data,error}=await svc.from("authorized_emails").delete().eq("tenant_id",a.tenant_id).eq("id",id).select("id,email").maybeSingle();if(error)throw error;
       if(!data)return json({error:"Registro não encontrado."},404);await audit(a,"security.authorized_email.delete","authorized_email",id,{email:data.email});return json({ok:true});
     }
   }

   if(root==="login-denied"){
     if(!a.can_manage)return json({error:"Acesso administrativo obrigatório."},403);
     if(req.method==="GET"){
       let q=svc.from("login_denied_events").select("*").eq("tenant_id",a.tenant_id).order("created_at",{ascending:false}).limit(200);
       const {data,error}=await q;if(error)throw error;return json(data||[]);
     }
     if(req.method==="DELETE"&&id){
       const {error}=await svc.from("login_denied_events").delete().eq("tenant_id",a.tenant_id).eq("id",id);if(error)throw error;await audit(a,"security.denied_login.delete","login_denied",id,{});return json({ok:true});
     }
   }

   if(root==="webhooks"){
     if(!a.can_manage)return json({error:"Acesso administrativo obrigatório."},403);
     if(req.method==="GET"){
       const {data,error}=await svc.from("webhook_events").select("*").eq("tenant_id",a.tenant_id).order("received_at",{ascending:false}).limit(250);if(error)throw error;return json(data||[]);
     }
     if(req.method==="POST"&&id&&parts[2]==="retry"){
       const {data:current,error:readError}=await svc.from("webhook_events").select("*").eq("tenant_id",a.tenant_id).eq("id",id).maybeSingle();if(readError)throw readError;if(!current)return json({error:"Evento não encontrado."},404);
       const {data,error}=await svc.from("webhook_events").update({status:"pending",attempts:num(current.attempts)+1,error:"",processed_at:null}).eq("id",id).select("*").single();if(error)throw error;
       await audit(a,"webhook.retry.queue","webhook_event",id,{provider:data.provider,attempts:data.attempts});return json(data);
     }
     if(req.method==="DELETE"&&id){
       const {error}=await svc.from("webhook_events").delete().eq("tenant_id",a.tenant_id).eq("id",id);if(error)throw error;await audit(a,"webhook.delete","webhook_event",id,{});return json({ok:true});
     }
   }

   if(root==="integration-status"&&req.method==="GET"){
     const [{data:tenantRows,error:tErr},{data:platformRows,error:pErr}]=await Promise.all([
       svc.from("tenant_integrations").select("provider,status,config,secret_refs,updated_at").eq("tenant_id",a.tenant_id),
       a.is_super_admin?svc.from("platform_integrations").select("provider,status,config,secret_refs,updated_at"):Promise.resolve({data:[],error:null} as any)
     ]);if(tErr||pErr)throw tErr||pErr;
     const safeTenant=(tenantRows||[]).map((x:any)=>({provider:x.provider,status:x.status,config:x.config||{},credentials_configured:Object.keys(x.secret_refs||{}).length>0,updated_at:x.updated_at}));
     const safePlatform=(platformRows||[]).map((x:any)=>({provider:x.provider,status:x.status,config:x.config||{},credentials_configured:Object.keys(x.secret_refs||{}).length>0,updated_at:x.updated_at}));
     return json({tenant:safeTenant,platform:safePlatform,is_super_admin:a.is_super_admin});
   }

   return json({error:"Rota não encontrada."},404);
 }catch(error){console.error("growth-admin-api",error);return json({error:(error as Error)?.message||"Erro interno."},500);}
});
