const isCount=n=>typeof n==="number"&&Number.isFinite(n)&&n>=0;
const isoDay=value=>typeof value==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&!Number.isNaN(Date.parse(value));
const shift=(day,offset)=>new Date(Date.parse(day)+offset*864e5).toISOString().slice(0,10);
export const finiteMetric=value=>isCount(value)?value:null;
export function confirmedBreakdown(values,confirmed){
 if(!confirmed||!Array.isArray(values)||!values.length||values.some(v=>!Array.isArray(v)||typeof v[0]!=="string"||!isCount(v[1])))return null;
 const result=values.map(([name,value])=>({name,value}));
 return new Set(result.map(x=>x.name)).size===result.length?result:null;
}
// Compare equal consecutive blocks ending on last *reported* day inside the selected window.
// Missing or duplicate days do not become zero.
export function dailyComparison(rows,key,length=7){
 if(!Array.isArray(rows)||!Number.isInteger(length)||length<1||length>31)return null;
 const valid=rows.filter(row=>isoDay(row?.date)&&isCount(row?.[key]));
 if(valid.length<2*length||new Set(valid.map(x=>x.date)).size!==valid.length)return null;
 const last=valid.map(r=>r.date).sort().at(-1),byDay=new Map(valid.map(r=>[r.date,r[key]]));
 const block=Array.from({length:2*length},(_,i)=>shift(last,i-(2*length-1)));
 if(block.some(day=>!byDay.has(day)))return null;
 const sum=days=>days.reduce((a,day)=>a+byDay.get(day),0),previous=sum(block.slice(0,length)),current=sum(block.slice(length));
 return {previous,current,delta:current-previous,percent:previous>0?(current-previous)/previous*100:null,from:block[length],to:last,previousFrom:block[0],previousTo:block[length-1]};
}
export function rankReportedDays(rows,key,limit=5){
 if(!Array.isArray(rows))return [];
 const valid=rows.filter(row=>isoDay(row?.date)&&isCount(row?.[key]));
 if(new Set(valid.map(x=>x.date)).size!==valid.length)return [];
 return valid.map(r=>({date:r.date,value:r[key]})).sort((a,b)=>b.value-a.value||b.date.localeCompare(a.date)).slice(0,limit);
}
export function totalBreakdown(data){return Array.isArray(data)?data.reduce((sum,x)=>sum+x.value,0):null;}
