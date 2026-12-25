// Pure orchestration for a future private Edge/Cron adapter. Not registered as an endpoint.
const day = 86_400_000;
const validTenant = value => typeof value === "string" && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value);
const validCredential = value => typeof value === "string" && /^[a-zA-Z0-9_-]{43,128}$/.test(value);
const date = ms => new Date(ms).toISOString().slice(0,10);

export async function runGoogleMarketingWorker(request, settings, deps) {
  if (!request || request.method !== "POST" || request.search || request.hasBody) return {status:404};
  if (settings?.enabled !== true || !validTenant(settings.tenantId)) return {status:404};
  if (!validCredential(request.bearer)) return {status:401};
  try {
    if (await deps.authorizeDedicatedVaultCredential(request.bearer) !== true) return {status:401};
    const now = deps.now();
    const runDay = date(now);
    const period = {start:date(now-30*day),end:date(now-day)};
    // Adapter owns the unique per-tenant/day claim and a time-bounded lease.
    const claim = await deps.claim(settings.tenantId, runDay);
    if (!claim) return {status:204};
    if (claim.tenantId !== settings.tenantId || claim.runDay !== runDay || !claim.id) return {status:503};
    const ids = {analytics:claim.analyticsId,ads:claim.adsId};
    const requests = Object.entries(ids).filter(([name,value]) =>
      typeof value === "string" && (name === "analytics" ? /^\d{1,20}$/.test(value) : /^\d{10}$/.test(value)));
    const audit = {};
    const snapshots = {};
    if (requests.length) {
      let auth;
      try { auth = await deps.refreshExistingGoogleAuthorization(claim); }
      catch { auth = null; }
      await Promise.all(requests.map(async ([name, id]) => {
        if (!auth) { audit[name] = "oauth_unavailable"; return; }
        try {
          const result = await deps.collectReadOnly({name,id,period,auth});
          const property = result?.[name === "analytics" ? "property" : "customer_id"];
          if (result?.status !== "ok" || property !== id) { audit[name] = "invalid_result"; return; }
          audit[name] = "ok"; snapshots[name] = result;
        } catch { audit[name] = "provider_unavailable"; }
      }));
    }
    // Adapter must re-check claim, opt-in, entitlement, tenant, OAuth revision,
    // and saved target identifiers under database locks before committing.
    const committed = await deps.finish({claim,period,snapshots,audit});
    return {status:committed === true ? 204 : 409};
  } catch { return {status:503}; }
}
