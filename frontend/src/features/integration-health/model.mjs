export function integrationStates(values) {
  const {health,integrations,tenant,billing,release,google}=values;
  const provider = (seen,configured) => seen ? configured ? "configured" : "warn" : "unknown";
  const data=health?.body;
  const result={
    supabase:data?.database==="ok"&&data?.status==="ok"?"ok":data?.database==="unavailable"?"bad":"unknown",
    tenant:tenant?.id?"ok":"unknown",
    billing:billing&&typeof billing==="object"&&("subscription" in billing||"billing" in billing||"plans" in billing)?"ok":"unknown",
    whatsapp:provider(!!integrations?.whatsapp,!!(integrations?.whatsapp?.access_token_configured&&integrations.whatsapp.verify_token_configured&&integrations.whatsapp.app_secret_configured)),
    asaas:provider(!!integrations?.asaas,integrations?.asaas?.api_key_configured===true),
    vercel:release?.deployment?.provider==="vercel"&&release.deployment.environment==="production"&&release.deployment.sha?"ok":"unknown",
    git:["ok","pending","bad"].includes(release?.git?.state)?release.git.state:"unknown",
  };
  result.google=Object.fromEntries(["analytics","search_console","ads","business_profile"].map(key=>{
    const source=google?.sources?.[key];
    const configured=key==="business_profile"?source?.authorized===true&&source?.configured===true:source?.ready===true;
    return [key,provider(!!source,configured)];
  }));
  return result;
}

export function barSamples(results) {
  return results.filter(r=>Number.isFinite(r.elapsed)&&r.elapsed>=0);
}
