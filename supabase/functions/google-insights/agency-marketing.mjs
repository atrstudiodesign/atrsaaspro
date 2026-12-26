const isoDate=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
export function monthBounds(month){
 if(typeof month!=="string"||!/^20\d\d-(0[1-9]|1[0-2])$/.test(month))return null;
 const [y,m]=month.split("-").map(Number);
 return {start:month+"-01",end:new Date(Date.UTC(y,m,0)).toISOString().slice(0,10)};
}
export function googleTargets(row){
 const ga=String(row?.ga4_property??"").trim().replace(/^properties\//,"");
 const ads=String(row?.ads_customer_id??"").trim().replace(/-/g,"");
 return {analytics:/^\d{1,20}$/.test(ga)?ga:"",ads:/^\d{10}$/.test(ads)?ads:""};
}
const value=x=>typeof x==="number"&&Number.isFinite(x)&&x>=0?x:null;
export function marketingSnapshot(source,row,bounds){
 if(!["analytics","ads"].includes(source)||!bounds||!row||row.metrics?.status!=="ok")return null;
 const {period_start:start,period_end:end,synced_at:syncedAt}=row;
 if(!isoDate(start)||!isoDate(end)||start>end||start>bounds.end||end<bounds.start||typeof syncedAt!=="string"||!Number.isFinite(Date.parse(syncedAt)))return null;
 const payload=row.metrics;
 const metrics=source==="analytics"?{sessions:value(payload.sessions),views:value(payload.views),keyEvents:value(payload.conversions)}
  :{clicks:value(payload.clicks),impressions:value(payload.impressions),conversions:value(payload.conversions),cost:value(payload.cost),currency:typeof payload.currency==="string"&&/^[A-Z]{3}$/.test(payload.currency)?payload.currency:null};
 if(source==="ads"&&!metrics.currency)metrics.cost=null;
 if(Array.isArray(payload.daily)&&payload.daily.length===0&&source==="ads"){metrics.clicks=null;metrics.impressions=null;metrics.conversions=null;metrics.cost=null;}
 return {...metrics,start,end,syncedAt,completeMonth:start===bounds.start&&end===bounds.end};
}
