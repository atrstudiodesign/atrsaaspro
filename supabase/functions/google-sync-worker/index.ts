import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {runWorker,readGa4,readGsc} from "./worker.mjs";
import {collectAds} from "../google-insights/google-ads.mjs";

const secretName="atr_google_daily_worker_secret";
const base=Deno.env.get("SUPABASE_URL")||"",key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const db=createClient(base,key,{auth:{persistSession:false,autoRefreshToken:false}});
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store","X-Content-Type-Options":"nosniff"}});
const checked=(r:any)=>{if(r.error)throw Error("database_unavailable");return r.data;};
async function secret(name:string){return String(checked(await db.rpc("read_integration_secret",{secret_name:name}))||"");}
async function authorized(candidate:string){
 if(!/^[a-zA-Z0-9_-]{64}$/.test(candidate))return false;
 const expected=await secret(secretName);if(expected.length!==64)return false;
 const a=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(candidate)));
 const b=new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(expected)));
 let mismatch=0;for(let i=0;i<a.length;i++)mismatch|=a[i]^b[i];return mismatch===0;
}
async function fetchJson(url:string,options:RequestInit){
 const response=await fetch(url,{...options,redirect:"error",signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw Error("provider_unavailable");
 const payload=await response.json();if(!payload||typeof payload!=="object")throw Error("invalid_report");return payload;
}
async function refresh(claim:any){
 const [token,clientSecret]=await Promise.all([secret(claim.refresh_ref),secret(claim.client_secret_ref)]);
 if(!token||!clientSecret||!claim.client_id)throw Error("oauth_unavailable");
 const payload=await fetchJson("https://oauth2.googleapis.com/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body:new URLSearchParams({client_id:claim.client_id,client_secret:clientSecret,refresh_token:token,grant_type:"refresh_token"})});
 if(typeof payload.access_token!=="string"||!payload.access_token)throw Error("oauth_unavailable");
 return payload.access_token;
}
async function collect(name:string,id:string,period:any,access:string){
 const headers={Authorization:"Bearer "+access,"Content-Type":"application/json"};
 const report=(url:string,body:unknown)=>fetchJson(url,{method:"POST",headers,body:JSON.stringify(body)});
 if(name==="analytics"){
  const url="https://analyticsdata.googleapis.com/v1beta/properties/"+id+":runReport";
  const base={dateRanges:[{startDate:period.start,endDate:period.end}],metrics:["activeUsers","sessions","screenPageViews","keyEvents"].map(name=>({name})),limit:100};
  const [daily,total]=await Promise.all([report(url,{...base,dimensions:[{name:"date"}],orderBys:[{dimension:{dimensionName:"date"}}]}),report(url,base)]);
  return readGa4(daily,total,period,id);
 }
 if(name==="search_console"){
  const response=await report("https://searchconsole.googleapis.com/webmasters/v3/sites/"+encodeURIComponent(id)+"/searchAnalytics/query",{startDate:period.start,endDate:period.end,dimensions:["date"],rowLimit:40,dataState:"final"});
  return readGsc(response,period,id);
 }
 if(name==="ads"){
  const result=await collectAds(access,id,period.start,period.end);
  return {...result,requested_period_start:period.start,requested_period_end:period.end,latest_day_with_rows:result.daily.at(-1)?.date||null,days_with_rows:result.daily.length};
 }
 throw Error("invalid_source");
}
Deno.serve(async(req:Request)=>{
 const url=new URL(req.url);
 if(req.method!=="POST"||url.search)return json({error:"Não encontrado."},404);
 try{
  const candidate=req.headers.get("Authorization")?.match(/^Bearer ([a-zA-Z0-9_-]{64})$/)?.[1]||"";
  if(!await authorized(candidate))return json({error:"Não autorizado."},401);
  if(Number(req.headers.get("content-length"))>32)return json({error:"Corpo inválido."},400);
  const payload=await req.text();if(payload!==""&&payload.trim()!=="{}")return json({error:"Corpo inválido."},400);
  const result=await runWorker({
   now:()=>Date.now(),
   claim:async()=>checked(await db.rpc("atr_google_worker_claim")),
   refresh,collect,
   finish:async(claim:any,results:any)=>checked(await db.rpc("atr_google_worker_finalize",{p_claim:claim,p_results:results}))===true,
  });
  return json(result,result.status==="configuration_changed"?409:result.status==="partial"?502:200);
 }catch{return json({error:"Executor indisponível."},503);}
});
