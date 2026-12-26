export const providers = [
  { id: "ads", name: "Google Ads", caption: "Campanhas, anúncios e orçamentos", link: "/app/campanhas", action: "Acessar Google Ads", tone: "#40e79d", stats: [["cost", "Investimento"], ["conversions", "Conversões"]] },
  { id: "business_profile", name: "Perfil da Empresa", caption: "Pesquisa Google e Maps", link: "/app/conta-google", action: "Gerenciar conexão", tone: "#f1e743", stats: [["search_views", "Impressões na Pesquisa"], ["maps_views", "Impressões no Maps"], ["website_clicks", "Cliques no site"], ["call_clicks", "Cliques em ligar"], ["directions", "Pedidos de rota"]] },
  { id: "search_console", name: "Search Console", caption: "SEO, cliques e indexação", link: "/app/seo", action: "Ver desempenho", tone: "#009dff", stats: [["clicks", "Cliques"], ["impressions", "Impressões"]] },
  { id: "analytics", name: "Analytics 4", caption: "Visitantes, eventos e conversões", link: "/app/conta-google", action: "Acessar GA4", tone: "#75ed68", stats: [["sessions", "Sessões"], ["views", "Visualizações"]] },
];
const DAY_MS = 86400000;
export const localDate = d => new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"}).format(d);
export const periodDays = (days, now = new Date()) => {
  const today = Date.parse(localDate(now)+"T00:00:00Z");
  return {start:new Date(today-days*DAY_MS).toISOString().slice(0,10),end:new Date(today-DAY_MS).toISOString().slice(0,10)};
};
export const inPeriod = (value, period) => {
  const date = String(value ?? "").slice(0,10);
  return /^\d{4}-\d{2}-\d{2}$/.test(date) && date >= period.start && date <= period.end;
};
export const dailyDate = value => /^\d{8}$/.test(value ?? "") ? String(value).replace(/^(\d{4})(\d\d)(\d\d)$/,"$1-$2-$3") : value;
export const validDay = value => {
  const day=dailyDate(value);
  return typeof day==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T00:00:00Z"))&&new Date(day+"T00:00:00Z").toISOString().slice(0,10)===day ? day : null;
};
// Chart dates are ascending, canonical, and unique; inconsistent duplicates are not summed.
export function orderedDaily(rows, period) {
  const byDay=new Map(), conflicted=new Set();
  for(const row of Array.isArray(rows)?rows:[]){
    const day=validDay(row?.date);
    if(!day||period&&!inPeriod(day,period)||conflicted.has(day))continue;
    const normalized={...row,date:day};
    if(byDay.has(day)){
      const previous=byDay.get(day);
      const keys=new Set([...Object.keys(previous),...Object.keys(normalized)]);
      if([...keys].some(key=>previous[key]!==normalized[key])){byDay.delete(day);conflicted.add(day);}
    } else byDay.set(day,normalized);
  }
  return [...byDay.values()].sort((a,b)=>a.date.localeCompare(b.date));
}
export const dayLabel = value => validDay(value)?.split("-").reverse().join("/") || "—";
export const periodLabel = period => validDay(period?.start)&&validDay(period?.end)&&period.start<=period.end ? dayLabel(period.start)+" a "+dayLabel(period.end) : "Não confirmado";
export const collectedLabel = value=>value&&Number.isFinite(Date.parse(value)) ? new Date(value).toLocaleString("pt-BR",{timeZone:"America/Sao_Paulo",dateStyle:"short",timeStyle:"short"})+" (Brasília)" : "Não confirmada";
export function snapshotCoverage(record, period){
  if(!record||!validDay(record.period_start)||!validDay(record.period_end))return null;
  const start=record.period_start>period.start?record.period_start:period.start;
  const end=record.period_end<period.end?record.period_end:period.end;
  return start<=end?{start,end}:null;
}
export const fullPeriod = (actual,requested) => Boolean(actual&&requested&&actual.start===requested.start&&actual.end===requested.end);
export const ATR_TENANT="d400a7f3-caa7-49f8-821d-0ead9302612b";
export const acquisitionAssets=[
  ["studio","ATR Studio"],["saas","ATR SaaS Pro"],["adega","Adega Pro"],["bella","Bella PDV Pro"],["os","ATR OS"],["client","Cliente"],["google","Conta Google vinculada"]
];
export const ownAcquisitionContext = user => (user?.tenant_id||user?.tenant?.id)===ATR_TENANT&&["owner","admin"].includes(user?.role)&&(user?.is_super_admin===true||user?.effective_permissions?.["crm.read"]===true);
export const acquisitionScope = (tenant,selected,canReadClients) => tenant!==ATR_TENANT ? "google" :
  acquisitionAssets.some(([key])=>key===selected)&&(selected!=="client"||canReadClients) ? selected : "studio";
export const hostScopedSearch = (search,requested) => {
  const coverage=requested&&search?.daily_from&&search?.daily_through?snapshotCoverage({period_start:search.daily_from,period_end:search.daily_through},requested):null;
  const daily=coverage?orderedDaily(search?.daily,coverage):[];
  const sum=key=>daily.length&&daily.every(row=>Number.isFinite(row[key])&&row[key]>=0)?daily.reduce((n,row)=>n+row[key],0):null;
  return {daily,coverage,clicks:sum("clicks"),impressions:sum("impressions")};
};
export function findSnapshot(history, id, period, propertyId) {
  if (!propertyId) return null;
  const eligible = history.filter(s => s.source === id && String(s.property_id) === String(propertyId) && s.metrics?.status === "ok" && validDay(s.period_start)&&validDay(s.period_end)&&s.period_start<=s.period_end)
    .sort((a,b)=>(Date.parse(b.synced_at)||0)-(Date.parse(a.synced_at)||0));
  if (id === "business_profile") return eligible.find(s=>s.period_start<=period.end&&s.period_end>=period.start)??null;
  return eligible.find(s => s.period_start === period.start && s.period_end === period.end) ??
    eligible.find(s => s.period_start <= period.start && s.period_end >= period.end && Array.isArray(s.metrics.daily)) ??
    (["analytics","search_console"].includes(id) ? eligible.filter(s => s.period_start <= period.start &&
      s.period_end >= period.start && s.period_end < period.end && Array.isArray(s.metrics.daily) &&
      s.metrics.daily.some(row=>inPeriod(dailyDate(row.date),{start:period.start,end:s.period_end})))
      .sort((a,b)=>b.period_end.localeCompare(a.period_end))[0] : null) ?? null;
}
export function snapshotMetrics(record, period) {
  if (!record) return null;
  if (record.source==="ads"&&Array.isArray(record.metrics?.daily)&&record.metrics.daily.length===0)return {daily:[]};
  if (record.period_start === period.start && record.period_end === period.end) {
    const result={...record.metrics,...(Array.isArray(record.metrics.daily)?{daily:orderedDaily(record.metrics.daily,period)}:{})};
    if(record.source==="ads"&&!(typeof result.currency==="string"&&/^[A-Z]{3}$/.test(result.currency)))delete result.cost;
    return result;
  }
  const covered = {start:record.period_start > period.start ? record.period_start : period.start,
    end:record.period_end < period.end ? record.period_end : period.end};
  const daily = orderedDaily(record.metrics.daily,covered);
  const sums = {};
  const hasRows = daily.length > 0;
  for (const key of ["clicks","impressions","sessions","views","conversions","cost"]) {
    if (hasRows && daily.every(row=>typeof row[key] === "number" && Number.isFinite(row[key]))) sums[key]=daily.reduce((n,row)=>n+row[key],0);
  }
  if (record.source === "business_profile") {
    for (const key of ["search_views","maps_views","website_clicks","call_clicks","directions"]) {
      const reported = daily.filter(row => typeof row[key] === "number" && Number.isFinite(row[key]));
      if (reported.length) sums[key] = reported.reduce((sum,row) => sum + row[key], 0);
    }
  }
  if(record.source==="ads"&&!(typeof record.metrics.currency==="string"&&/^[A-Z]{3}$/.test(record.metrics.currency)))delete sums.cost;
  return {...sums,...(record.source==="ads"&&record.metrics.currency?{currency:record.metrics.currency}:{}),daily};
}
export const amount = (x, currency) => typeof x !== "number" || !Number.isFinite(x) ? "—" :
  currency && /^[A-Z]{3}$/.test(currency) ? new Intl.NumberFormat("pt-BR",{style:"currency",currency,maximumFractionDigits:0}).format(x) :
  new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1}).format(x);

export function meanDailyActiveUsers(daily) {
 const byDate=new Map(orderedDaily(daily).filter(row=>typeof row.users==="number"&&Number.isFinite(row.users)&&row.users>=0).map(row=>[row.date,row.users]));
 return byDate.size?{mean:[...byDate.values()].reduce((sum,n)=>sum+n,0)/byDate.size,days:byDate.size}:{mean:null,days:0};
}

export const productDomains={saas:"https://saas.atrstudio.com.br/",adega:"https://adegapro.vercel.app/",bella:"https://bellapdvpro.vercel.app/"};
const internalHosts=new Set([...Object.values(productDomains),"https://atrstudio.com.br/","https://os.atrstudio.com.br/"].map(v=>new URL(v).hostname));
const clientHostAllowed=value=>{try{const host=new URL(value).hostname;return !internalHosts.has(host)&&!internalHosts.has(host.replace(/^www\./,""));}catch{return false;}};
export function assetSites(rows,tenant,asset,clientId){
  if(tenant!==ATR_TENANT||!Array.isArray(rows))return [];
  return rows.filter(site=>site?.tenant_id===tenant&&(asset==="client"&&clientId?site.client_id===clientId&&clientHostAllowed(site.domain):
      Object.hasOwn(productDomains,asset)&&site.domain===productDomains[asset]&&!site.client_id));
}
export function verifiedSiteReport(site,kind){
  const value=site?.google_data?.sources?.[kind];
  const property=kind==="analytics"?site?.ga4_property:kind==="search_console"?site?.gsc_property:null;
  let host="";
  try{host=new URL(site?.domain).hostname;}catch{return null;}
  const period=value?.period??site?.google_data?.period;
  if(site?.status!=="active"||value?.status!=="ok"||!property||String(value.property)!==String(property)||value.host!==host||
      site.google_data?.host!==host||!validDay(period?.start)||!validDay(period?.end)||period.start>period.end)return null;
  return {value,period,property,host,collectedAt:site.google_data.checked_at};
}

/** Chart-only dates; an omitted or conflicted observation stays a null gap, never a measured zero. */
export function chartDaily(rows,period,fields) {
 const valid=period&&validDay(period.start)&&validDay(period.end)&&period.start<=period.end;
 if(!valid||!Array.isArray(fields)||!fields.length)return [];
 const start=Date.parse(period.start+"T00:00:00Z"),end=Date.parse(period.end+"T00:00:00Z");
 if(!Number.isFinite(start)||!Number.isFinite(end)||end-start>99*DAY_MS)return [];
 const source=new Map(orderedDaily(rows,period).map(row=>[row.date,row]));
 return Array.from({length:Math.round((end-start)/DAY_MS)+1},(_,i)=>{
  const date=new Date(start+i*DAY_MS).toISOString().slice(0,10),row=source.get(date);
  return {date,...Object.fromEntries(fields.map(key=>[key,typeof row?.[key]==="number"&&Number.isFinite(row[key])&&row[key]>=0?row[key]:null]))};
 });
}
