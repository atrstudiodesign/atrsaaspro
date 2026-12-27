// Aggregate GA4 Realtime only. Never expose user identifiers or infer missing counts.
const int = value => /^\d+$/.test(String(value ?? "")) && Number.isSafeInteger(Number(value)) ? Number(value) : null;
/** @param {any} payload @param {string} host @param {string|null} [expectedId] */
export function exactWebStream(payload, host, expectedId=null) {
 if (!Array.isArray(payload?.dataStreams) || payload.nextPageToken) return null;
 const matches=payload.dataStreams.filter(s=>{
  try { const u=new URL(s.webStreamData.defaultUri); return s.type==="WEB_DATA_STREAM" && u.protocol==="https:" && u.hostname===host && !u.username && !u.password; } catch { return false; }
 });
 if(matches.length!==1)return null;
 const id=String(matches[0].name||"").match(/\/dataStreams\/(\d+)$/)?.[1];
 return id && (!expectedId||id===expectedId) ? id : null;
}
export function parseRealtime(report, dimensions) {
 if (report?.metadata?.subjectToThresholding||report?.metadata?.dataLossFromOtherRow||
  report?.metricHeaders?.length!==1||report.metricHeaders[0]?.name!=="activeUsers"||
  JSON.stringify((report.dimensionHeaders||[]).map(h=>h.name))!==JSON.stringify(dimensions)) return null;
 const rows=report.rows??[];
 if(!Array.isArray(rows) || (report.rowCount!=null&&int(report.rowCount)!==rows.length))return null;
 const seen=new Set();
 const result=[];
 for(const r of rows){
  const n=int(r.metricValues?.[0]?.value), values=r.dimensionValues?.map(x=>x.value)??[];
  if(n===null||values.length!==dimensions.length||values.some(x=>typeof x!=="string"||x.length>160)||r.metricValues?.length!==1)return null;
  const key=JSON.stringify(values);if(seen.has(key))return null;seen.add(key);result.push({values,users:n});
 }
 return result;
}
export function buildLiveVisitorReport(totalReport,countryReport,cityReport){
 const t=parseRealtime(totalReport,[]),c=parseRealtime(countryReport,["countryId","country"]),l=parseRealtime(cityReport,["countryId","country","city"]);
 if(!t||t.length>1||!c||!l)return null;
 const countries=c.filter(r=>r.users>0).map(r=>({code:/^[A-Z]{2}$/.test(r.values[0])?r.values[0]:null,country:r.values[1],users:r.users})).sort((a,b)=>b.users-a.users);
 const cities=l.filter(r=>r.users>0).map(r=>({code:/^[A-Z]{2}$/.test(r.values[0])?r.values[0]:null,country:r.values[1],city:r.values[2],users:r.users})).sort((a,b)=>b.users-a.users);
 return {active_users:t[0]?.users??0,countries,cities};
}
export function liveRequest(stream, dimensions){
 return {dimensions:dimensions.map(name=>({name})),metrics:[{name:"activeUsers"}],minuteRanges:[{startMinutesAgo:29,endMinutesAgo:0}],dimensionFilter:{filter:{fieldName:"streamId",stringFilter:{matchType:"EXACT",value:stream}}},limit:1000};
}
