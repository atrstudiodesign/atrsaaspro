const day=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value?value:null;
export function collectionStamp(source,property,row){
 if(!row||row.source!==source||String(row.property_id)!==String(property)||row.metrics?.status!=="ok")return null;
 if(!day(row.period_start)||!day(row.period_end)||row.period_start>row.period_end||typeof row.synced_at!=="string"||!Number.isFinite(Date.parse(row.synced_at)))return null;
 const dates=Array.isArray(row.metrics.daily)?[...new Set(row.metrics.daily.map(r=>day(String(r?.date??"").replace(/^(\d{4})(\d{2})(\d{2})$/,"$1-$2-$3"))).filter(d=>d&&d>=row.period_start&&d<=row.period_end))].sort():null;
 return {status:"ok",synced_at:row.synced_at,period_start:row.period_start,period_end:row.period_end,daily_count:dates?.length??null,
   reported_through:dates?.at(-1)??null,currency:/^[A-Z]{3}$/.test(row.metrics.currency||"")?row.metrics.currency:null};
}
