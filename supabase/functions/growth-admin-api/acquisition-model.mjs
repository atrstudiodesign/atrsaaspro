export const ATR_TENANT = "d400a7f3-caa7-49f8-821d-0ead9302612b";
export const ATR_SITE = "https://atrstudio.com.br/";
export const ATR_GSC = "sc-domain:atrstudio.com.br";
export const ATR_GA4 = "516065546";
export const ATR_EVENTS = ["generate_lead", "lead_saved", "whatsapp_open"];
export const OS_SITE = "https://os.atrstudio.com.br/";
export const OS_GA4 = "554686218";
export const OS_HOST = "os.atrstudio.com.br";
export const OS_STREAM = "15792839477";
export const OS_START = "2026-12-25";
export const OS_EVENTS = ["page_view","whatsapp_open","trial_cta_click","begin_signup","sign_up","generate_lead"];
export const centralOs = (tenant,site) => tenant === ATR_TENANT &&
  site?.tenant_id === ATR_TENANT && site?.domain === OS_SITE && site?.status === "active" &&
  site?.gsc_property === ATR_GSC && String(site?.ga4_property || "") === OS_GA4;

export const centralSite = (tenant,site) => tenant === ATR_TENANT &&
  site?.domain === ATR_SITE && site?.status === "active" &&
  site?.gsc_property === ATR_GSC && String(site?.ga4_property || "") === ATR_GA4;

const finite = v => typeof v === "number" && Number.isFinite(v) && v >= 0 ? v : null;
const date = value => typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
const iso = value => typeof value === "string" && Number.isFinite(Date.parse(value)) ? value : null;
const daysBefore = (day,n) => new Date(Date.parse(day+"T00:00:00Z")-n*86400000).toISOString().slice(0,10);
const aggregate = (rows,field) => rows.length && rows.every(r=>finite(r[field])!==null) ? rows.reduce((a,r)=>a+r[field],0) : null;

export function parseEventReport(report, allowed=ATR_EVENTS) {
  if (!Array.isArray(report?.rows) || report?.metadata?.subjectToThresholding === true ||
      report?.metadata?.dataLossFromOtherRow === true) return null;
  const events = {};
  for (const row of report.rows) {
    const name = row?.dimensionValues?.[0]?.value;
    const raw = row?.metricValues?.[0]?.value;
    if (!allowed.includes(name) || !/^\d+$/.test(String(raw ?? "")) || name in events) return null;
    const value = Number(raw);
    if (!Number.isSafeInteger(value)) return null;
    events[name] = value;
  }
  // Missing events are not confirmed counts; GA4 can omit suppressed rows.
  return Object.fromEntries(allowed.map(name=>[name,events[name] ?? null]));
}

/** @param {{site:any,monitor?:any,run?:any,observations?:any[],crmCount?:number|null,bridge?:any,receiptCount?:number|null,reviewCount?:number|null,now?:number}} input */
export function buildAcquisitionSummary({site,monitor,run,observations=[],crmCount,bridge,receiptCount,reviewCount,now=Date.now()}) {
  if(!centralSite(site?.tenant_id,site)) return null;
  const validMonitor = monitor?.property===ATR_GSC && monitor?.site_domain===ATR_SITE;
  const channels = validMonitor ? monitor.channels || {} : {};
  const collectedAt = validMonitor ? iso(monitor.collected_at) : null;
  const old = collectedAt===null || Date.parse(collectedAt)>now || now-Date.parse(collectedAt)>36*3600000;
  const web = channels.web;
  // These rows are from the monitor's exact-host Search Console query, not the domain-wide snapshot.
  const rawDaily = web?.status==="ok" && Array.isArray(web.daily) ? web.daily.filter(r=>date(r?.date)) : [];
  const through = rawDaily.length ? rawDaily.map(r=>r.date).sort().at(-1) : null;
  const rows = through ? rawDaily.filter(r=>r.date>=daysBefore(through,29)&&r.date<=through) : [];
  const allUnique = rawDaily.length===new Set(rawDaily.map(r=>r.date)).size;
  const safeDaily = allUnique ? rawDaily.filter(r=>finite(r.clicks)!==null&&finite(r.impressions)!==null)
    .map(r=>({date:r.date,clicks:r.clicks,impressions:r.impressions})).sort((a,b)=>a.date.localeCompare(b.date)).slice(-100) : [];
  const webDays = new Set(rows.map(r=>r.date)).size;
  const consistent=rows.length===webDays;
  const autoAnalytics = channels.analytics?.status==="ok" && channels.analytics.property===ATR_GA4 && channels.analytics.host==="atrstudio.com.br" ? channels.analytics : null;
  const manual = site.google_data?.sources?.analytics;
  const manualAnalytics = manual?.status==="ok" && manual.property===ATR_GA4 && manual.host==="atrstudio.com.br" ? manual : null;
  const analytics = autoAnalytics || manualAnalytics;
  const ix=channels.indexation?.status==="ok" && channels.indexation.url===ATR_SITE?channels.indexation:
    site.google_data?.sources?.indexation?.status==="ok"&&site.google_data.sources.indexation.url===ATR_SITE?site.google_data.sources.indexation:null;
  const indexAt=ix===channels.indexation?collectedAt:iso(site.google_data?.checked_at);
  const lastRun=iso(run?.created_at);
  const eventSource=channels.events;
  const events=eventSource?.status==="ok"&&eventSource.property===ATR_GA4&&eventSource.host==="atrstudio.com.br"
    ? Object.fromEntries(ATR_EVENTS.map(key=>[key,finite(eventSource.counts?.[key])])) : null;
  return {
    tenant_id:ATR_TENANT,site:ATR_SITE,
    search:{clicks:consistent?aggregate(rows,"clicks"):null,impressions:consistent?aggregate(rows,"impressions"):null,days:webDays,through:through||null,from:through?daysBefore(through,29):null,daily:safeDaily,daily_from:safeDaily[0]?.date??null,daily_through:safeDaily.at(-1)?.date??null,collected_at:collectedAt,stale:old},
    analytics:{sessions:finite(analytics?.sessions),views:finite(analytics?.views),users:finite(analytics?.users),from:date(analytics?.period?.start),through:date(analytics?.period?.end),collected_at:autoAnalytics?collectedAt:manualAnalytics?iso(site.google_data?.checked_at):null,automatic:Boolean(autoAnalytics),status:channels.analytics?.status||"pending",events,events_from:events?date(eventSource.period?.start):null,events_through:events?date(eventSource.period?.end):null,events_collected_at:events?collectedAt:null},
    indexation:{verdict:ix&&["PASS","FAIL","NEUTRAL","VERDICT_UNSPECIFIED"].includes(ix.verdict)?ix.verdict:null,checked_at:indexAt,last_crawl:iso(ix?.last_crawl)},
    audit:{scheduled:site.monitor_config?.scheduled===true,last_run:lastRun,status:["complete","partial","failed","running"].includes(run?.status)?run.status:null,checked_pages:observations.length,alerts:observations.filter(o=>Array.isArray(o.alerts)&&o.alerts.length>0).length},
    crm:{site_records:finite(crmCount),bridge_status:!bridge?.enabled?"not_verified":bridge.last_error?"error":!iso(bridge.last_success_at)?"waiting":now-Date.parse(bridge.last_success_at)>20*60000?"stale":"active",
      last_success:iso(bridge?.last_success_at),received_events:finite(receiptCount),review:finite(reviewCount)}
  };
}

/** Only return confirmed aggregate counts from the exact ATR OS property and hostname. */
export function buildOsSummary(site,monitor,now=Date.now()){
 if(!centralOs(site?.tenant_id,site))return null;
 const valid=monitor?.property===ATR_GSC&&monitor?.site_domain===OS_SITE;
 const channels=valid?monitor.channels||{}:{};
 const checked=valid?iso(monitor.collected_at):null;
 const fresh=checked!==null&&Date.parse(checked)<=now&&now-Date.parse(checked)<=2*3600000;
 const v=channels.events, period=v?.period;
 const scoped=v?.property===OS_GA4&&v?.host===OS_HOST&&date(period?.start)&&date(period?.end)&&period.start>=OS_START&&period.end>=period.start;
 const events=scoped&&v.status==="ok"?Object.fromEntries(OS_EVENTS.map(key=>[key,finite(v.counts?.[key])])):null;
 return {site:OS_SITE,property:OS_GA4,scheduled:site.monitor_config?.scheduled===true,
   collected_at:checked,stale:!fresh,status:scoped&&v.status==="ok"?"ok":v?.status==="error"?"error":v?.status==="needs_connection"?"needs_connection":"pending",
   events,from:scoped?period.start:null,through:scoped?period.end:null};
}

export function buildOsRealtime(site,result){
 if(!centralOs(site?.tenant_id,site))return null;
 const v=result?.sources?.events,checked=iso(result?.checked_at);
 const valid=v?.property===OS_GA4&&v?.stream===OS_STREAM&&v?.window_minutes===30&&checked!==null;
 const events=valid&&v.status==="ok"?Object.fromEntries(OS_EVENTS.map(key=>[key,finite(v.counts?.[key])])):null;
 return {site:OS_SITE,property:OS_GA4,window_minutes:30,collected_at:checked,
  status:valid&&v.status==="ok"?"ok":v?.status==="error"?"error":v?.status==="needs_connection"?"needs_connection":"pending",events};
}

export const PRODUCT_DOMAINS={saas:"https://saas.atrstudio.com.br/",adega:"https://adegapro.vercel.app/",bella:"https://bellapdvpro.vercel.app/"};
const INTERNAL_HOSTS=new Set([ATR_SITE,OS_SITE,...Object.values(PRODUCT_DOMAINS)].map(v=>new URL(v).hostname));
const clientHostAllowed=value=>{try{const host=new URL(value).hostname;return !INTERNAL_HOSTS.has(host)&&!INTERNAL_HOSTS.has(host.replace(/^www\./,""));}catch{return false;}};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const canReadAssetContext=(actor,crmPermission)=>actor?.tenant_id===ATR_TENANT&&["owner","admin"].includes(actor.role)&&crmPermission===true;
export function assetSiteScope(asset,clientId=""){
 if(asset==="client"&&UUID.test(clientId))return {asset,client_id:clientId};
 if(Object.hasOwn(PRODUCT_DOMAINS,asset)&&!clientId)return {asset,domain:PRODUCT_DOMAINS[asset]};
 return null;
}
export function buildScopedAssetSites(tenant,scope,rows){
 if(tenant!==ATR_TENANT||!scope)return [];
 return (Array.isArray(rows)?rows:[]).filter(site=>site?.tenant_id===tenant&&(scope.asset==="client"?
   site.client_id===scope.client_id&&clientHostAllowed(site.domain):site.domain===scope.domain&&!site.client_id)).map(site=>{
   let host;try{host=new URL(site.domain).hostname;}catch{return null;}
   const data=site.google_data||{},sources={};
   if(site.status==="active"&&data.host===host){
     for(const [kind,property,keys] of [
       ["analytics",site.ga4_property,["users","sessions","views"]],
       ["search_console",site.gsc_property,["clicks","impressions"]]
     ]){
       const source=data.sources?.[kind],period=source?.period??data.period;
       if(source?.status!=="ok"||!property||String(source.property)!==String(property)||source.host!==host||
         !date(period?.start)||!date(period?.end)||period.start>period.end)continue;
       sources[kind]={status:"ok",property:String(property),host,period:{start:period.start,end:period.end},...Object.fromEntries(keys.map(key=>[key,finite(source[key])]))};
     }
   }
   return {id:site.id,tenant_id:tenant,client_id:site.client_id??null,domain:site.domain,status:site.status,ga4_property:site.ga4_property||null,gsc_property:site.gsc_property||null,
     google_data:{host,checked_at:iso(data.checked_at),sources}};
 }).filter(Boolean);
}
