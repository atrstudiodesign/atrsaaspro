// Leave a safety margin above the backend's two requests per 60-second per-asset limit.
export const LIVE_REFRESH_MS=32000;
export const LIVE_MANUAL_MS=10000;
const WINDOW_MS=61000;
export function liveWait(starts,now,manual=false){
 const last=starts.at(-1);
 if(last==null)return 0;
 const interval=manual?LIVE_MANUAL_MS:LIVE_REFRESH_MS;
 const lastTwo=starts.slice(-2);
 const budgetWait=lastTwo.length===2?WINDOW_MS-(now-lastTwo[0]):0;
 return Math.max(0,interval-(now-last),budgetWait);
}
export function canRefreshLive({starts,now,manual,hidden,online,busy}){
 return !hidden&&online!==false&&!busy&&liveWait(starts,now,manual)===0;
}
export function sameLiveContext(data,tenant,asset,site){
 return data?.tenant_id===tenant&&data.asset===asset&&data.site===site;
}
export function keepLastLive(status,reason){
 return (status==="error"||status==="pending"||status==="waiting")&&reason!=="ga4_permission"&&reason!=="context_mismatch";
}
