const DAY_MS=86400000;
const calendar=new Intl.DateTimeFormat("en-CA",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit"});

export function googleSnapshotFreshness(month,syncedAt,now=Date.now()){
 if(typeof syncedAt!=="string"||!/^\d{4}-\d{2}-\d{2}T/.test(syncedAt)||!Number.isFinite(now))return {at:null,stale:false};
 const at=Date.parse(syncedAt);
 // A timestamp ahead of the clock is not fresh evidence.
 if(!Number.isFinite(at)||at<0||at>now)return {at:null,stale:false};
 const parts=calendar.formatToParts(new Date(now));
 const year=parts.find(x=>x.type==="year")?.value;
 const mon=parts.find(x=>x.type==="month")?.value;
 return {at,stale:month===`${year}-${mon}`&&now-at>=3*DAY_MS};
}
