// Leave a safety margin above the backend's two requests per 60-second per-asset limit.
export const LIVE_REFRESH_MS=32000;
export function liveWait(last,now){
 if(last==null)return 0;
 return Math.max(0,Math.min(LIVE_REFRESH_MS,LIVE_REFRESH_MS-(now-last)));
}
export function canRefreshLive({last,now,hidden,online,busy}){
 return !hidden&&online!==false&&!busy&&liveWait(last,now)===0;
}
export function sameLiveContext(data,tenant,asset,site){
 return data?.tenant_id===tenant&&data.asset===asset&&data.site===site;
}
export function keepLastLive(status,reason){
 return (status==="error"||status==="pending"||status==="waiting")&&reason!=="ga4_permission"&&reason!=="context_mismatch";
}
