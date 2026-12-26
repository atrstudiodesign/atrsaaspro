const day=86_400_000;
const iso=date=>new Date(date).toISOString().slice(0,10);
export const TARGET={tenant_id:"d400a7f3-caa7-49f8-821d-0ead9302612b",analytics:"516065546",search_console:"sc-domain:atrstudio.com.br",ads:"8753812413"};
const isoDate=x=>typeof x==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&Number.isFinite(Date.parse(x))&&iso(Date.parse(x))===x;
export function periodFor(runDate) {
 if(!isoDate(runDate))throw Error("invalid_run_date");
 const d=Date.parse(runDate+"T00:00:00Z");
 return {start:iso(d-30*day),end:iso(d-day)};
}
export function validClaim(c,now=Date.now()){
 if(!c||Object.entries(TARGET).some(([k,v])=>c[k]!==v)||!isoDate(c.run_date)||!c.id||!c.revision||!c.claimed_at)return false;
 const run=Date.parse(c.run_date+"T00:00:00Z"),today=Date.parse(iso(now)+"T00:00:00Z");
 return run>=today-day&&run<=today&&Math.abs(now-Date.parse(c.claimed_at))<120000;
}
function n(x){const v=Number(x);if(x===null||x===""||x===undefined||!Number.isFinite(v)||v<0)throw Error("invalid_metric");return v;}
const inPeriod=(date,period)=>isoDate(date)&&date>=period.start&&date<=period.end;
const uniqueDaily=rows=>{if(new Set(rows.map(r=>r.date)).size!==rows.length)throw Error("duplicate_date");return rows.sort((a,b)=>a.date.localeCompare(b.date));};
const ga4Iso=x=>typeof x==="string"&&/^\d{8}$/.test(x)?x.slice(0,4)+"-"+x.slice(4,6)+"-"+x.slice(6):"";
const meta=(period,daily,last)=>({requested_period_start:period.start,requested_period_end:period.end,latest_day_with_rows:last||null,days_with_rows:daily.length});
export function readGa4(rows,totals,period,id){
 if(!Array.isArray(rows?.rows)&&rows?.rowCount!==0)throw Error("invalid_report");
 const daily=uniqueDaily((rows.rows||[]).map(row=>{
  const date=row.dimensionValues?.[0]?.value, values=row.metricValues;
  if(!inPeriod(ga4Iso(date),period)||!Array.isArray(values)||values.length!==4)throw Error("invalid_row");
  return {date,users:n(values[0]?.value),sessions:n(values[1]?.value),views:n(values[2]?.value),conversions:n(values[3]?.value)};
 }));
 // A separate unsegmented report gives distinct active users across the whole range, not a daily sum.
 const aggregate=totals?.rows?.[0]?.metricValues;
 if(!Array.isArray(aggregate)||aggregate.length!==4) {
  if(totals?.rowCount!==0||daily.length)throw Error("invalid_aggregate");
  return {status:"ok",property:id,daily,users:0,sessions:0,views:0,conversions:0,...meta(period,daily,null)};
 }
 return {status:"ok",property:id,daily,users:n(aggregate[0].value),sessions:n(aggregate[1].value),views:n(aggregate[2].value),conversions:n(aggregate[3].value),...meta(period,daily,ga4Iso(daily.at(-1)?.date))};
}
export function readGsc(response,period,id){
 if(!response||typeof response!=="object"||Array.isArray(response)||response.error||("rows" in response&&!Array.isArray(response.rows)))throw Error("invalid_report");
 const daily=uniqueDaily((response.rows||[]).map(row=>{
  const date=row.keys?.[0];if(!inPeriod(date,period))throw Error("invalid_date");
  return {date,clicks:n(row.clicks),impressions:n(row.impressions),ctr:n(row.ctr),position:n(row.position)};
 }));
 const clicks=daily.reduce((sum,r)=>sum+r.clicks,0),impressions=daily.reduce((sum,r)=>sum+r.impressions,0);
 return {status:"ok",property:id,daily,clicks,impressions,ctr:impressions?clicks/impressions:0,data_state:"final",...meta(period,daily,daily.at(-1)?.date)};
}
export async function runWorker(deps){
 const claim=await deps.claim();
 if(!claim)return {status:"idle"};
 if(!validClaim(claim,deps.now()))return {status:"configuration_changed"};
 const period=periodFor(claim.run_date);
 let access;try{access=await deps.refresh(claim);}catch{}
 const names=["analytics","search_console","ads"];
 const results=Object.fromEntries(await Promise.all(names.map(async name=>{
  if(!access)return [name,{status:"error",reason:"oauth_unavailable"}];
  try{
   const result=await deps.collect(name,claim[name],period,access);
   if(result?.status!=="ok"||result?.[name==="ads"?"customer_id":"property"]!==claim[name])throw Error("invalid_result");
   return [name,result];
  }catch{return [name,{status:"error",reason:"provider_unavailable"}];}
 })));
 const committed=await deps.finish(claim,results);
 return {status:!committed?"configuration_changed":names.every(name=>results[name].status==="ok")?"success":"partial"};
}
