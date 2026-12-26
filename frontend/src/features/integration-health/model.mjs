import { collectionHealth, freshness } from "../google-actions/sync-health.mjs";

const invalidStatus=new Set(["error","failed","revoked","expired","disconnected","not_connected","not_configured"]);
const provider = (row,configured) => !row ? "unknown" : invalidStatus.has(row.status) ? (["not_connected","not_configured","disconnected"].includes(row.status)?"warn":"bad") : configured ? "configured" : "warn";
export function integrationStates(values, now=Date.now()) {
  const {health,integrations,tenant,billing,release,google}=values;
  const data=health?.body;
  const result={
    supabase:data?.database==="ok"&&data?.status==="ok"?"ok":data?.database==="unavailable"?"bad":"unknown",
    tenant:tenant?.id?"ok":"unknown",
    billing:billing&&typeof billing==="object"&&("subscription" in billing||"billing" in billing||"plans" in billing)?"ok":"unknown",
    whatsapp:provider(integrations?.whatsapp,!!(integrations?.whatsapp?.access_token_configured&&integrations.whatsapp.verify_token_configured&&integrations.whatsapp.app_secret_configured)),
    asaas:provider(integrations?.asaas,integrations?.asaas?.api_key_configured===true&&integrations?.asaas?.webhook_token_configured===true),
    email:provider(integrations?.email,integrations?.email?.api_key_configured===true&&!!integrations?.email?.config?.from),
    meta:provider(integrations?.meta_ads,integrations?.meta_ads?.credentials_configured===true),
    mercado_pago:provider(integrations?.tenant_integrations?.find(r=>r.provider==="mercado_pago"),integrations?.tenant_integrations?.find(r=>r.provider==="mercado_pago")?.credentials_configured===true),
    vercel:release?.deployment?.provider==="vercel"&&release.deployment.environment==="production"&&release.deployment.sha?"ok":"unknown",
    git:["ok","pending","bad"].includes(release?.git?.state)?release.git.state:"unknown",
  };
  result.google=Object.fromEntries(["analytics","search_console","ads","business_profile"].map(key=>[key,googleHealth(key,google?.sources?.[key],now).state]));
  return result;
}

export function googleHealth(key,source,now=Date.now()){
 if(!source)return {state:"unknown",detail:"Diagnóstico indisponível."};
 const check=collectionHealth(key,source,now),c=source.last_collection,a=source.last_attempt;
 // Reuse the existing source-scoped evidence and freshness policy, not another metric store.
 const hasRecentError=["error","oauth_error"].includes(a?.status)&&(!c?.synced_at||Date.parse(a.completed_at)>=Date.parse(c.synced_at));
 let state;
 if(key==="business_profile") state=source.authorized&&source.configured?"configured":"warn";
 else if(!source.configured||!source.ready) state="warn";
 else if(hasRecentError||c?.status==="error")state="bad";
 else if(!c||c.status!=="ok")state="configured";
 else if(freshness(c.synced_at,now)==="stale")state="stale";
 else if(freshness(c.synced_at,now)!=="fresh")state="unknown";
 else if(c.daily_count===0)state="empty";
 else if(!Number.isInteger(c.daily_count)||c.daily_count<0||key==="ads"&&!c.currency)state="unknown";
 else if(check.state==="ok")state="ok";
 else if(check.state==="info")state="partial";
 else state="warn";
 const detail=state==="unknown"&&c?.status==="ok"&&(!Number.isInteger(c.daily_count)||c.daily_count<0)?"Número de linhas diárias não confirmado.":check.label;
 return {state,detail,stamp:hasRecentError?a?.completed_at:c?.synced_at,periodStart:c?.period_start,periodEnd:c?.period_end,reportedThrough:c?.reported_through};
}
export function stampBrazil(value){
 const time=typeof value==="string"||value instanceof Date?new Date(value):null;
 return time&&Number.isFinite(time.getTime())?time.toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo"}):null;
}
export function requestFailure(error){
 const status=error?.response?.status??error?.status;
 return status===401||status===403?"blocked":status===429?"limited":"bad";
}
export function barSamples(results) { return results.filter(r=>Number.isFinite(r.elapsed)&&r.elapsed>=0); }

export function scopedHealth(results,tenantId){
 const current=Object.fromEntries((results||[]).map(x=>[x.id,x.value]));
 if(!tenantId||current.tenant?.id!==tenantId)return {health:current.health,release:current.release};
 return current;
}
