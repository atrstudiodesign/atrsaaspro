import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const TENANT="d400a7f3-caa7-49f8-821d-0ead9302612b";
const SOURCE="https://atrstudio.com.br/api/integration/atr-crm/leads";
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{"Content-Type":"application/json","Cache-Control":"no-store"}});
function equal(a:string,b:string){if(a.length!==b.length)return false;let d=0;for(let i=0;i<a.length;i++)d|=a.charCodeAt(i)^b.charCodeAt(i);return d===0;}
Deno.serve(async(req)=>{
 if(req.method!=="POST")return respond({error:"Método não permitido"},405);
 const auth=req.headers.get("Authorization")||"";
 if(!/^Bearer [a-f0-9-]{72}$/.test(auth))return respond({error:"Não autorizado"},401);
 const base=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!base||!key)return respond({error:"Worker indisponível"},503);
 const svc=createClient(base,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const readSecret=async(name:string)=>{const r=await svc.rpc("read_integration_secret",{secret_name:name});return r.error?"":String(r.data||"");};
 const worker=await readSecret("atr_site_lead_worker_secret");
 if(!worker||!equal(auth.slice(7),worker))return respond({error:"Não autorizado"},401);
 const rate=await svc.rpc("api_rate_allow",{p_bucket_key:"atr-site-lead-worker",p_max_hits:8,p_window_seconds:60});
 if(rate.error||rate.data!==true)return respond({error:"Limite de execução"},rate.error?503:429);
 const {data:state,error:stateError}=await svc.from("atr_site_lead_sync_state").select("cursor_id,enabled,activated_at").eq("tenant_id",TENANT).maybeSingle();
 if(stateError||!state?.enabled||!state.activated_at)return respond({status:"disabled"},stateError?503:200);
 const cursor=Number(state.cursor_id);
 if(!Number.isSafeInteger(cursor)||cursor<0)return respond({error:"Cursor indisponível"},503);
 const failed=async()=>{
  await svc.from("atr_site_lead_sync_state").update({last_error:"Falha na sincronização; nenhuma importação confirmada nesta tentativa."}).eq("tenant_id",TENANT).eq("cursor_id",cursor).eq("enabled",true);
  return respond({error:"Sincronização não confirmada"},502);
 };
 try{
  const token=await readSecret("atr_site_lead_source_token");
  if(!/^[a-f0-9]{64}$/.test(token))return await failed();
  const res=await fetch(SOURCE,{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({after_id:cursor}),signal:AbortSignal.timeout(15000),redirect:"error"});
  if(!res.ok)return await failed();
  const data=await res.json();
  if(!Array.isArray(data?.records)||data.records.length>50||!Number.isSafeInteger(data.next_cursor)||data.next_cursor<cursor||
    (data.records.at(-1)?.id??cursor)!==data.next_cursor)return await failed();
  const result=await svc.rpc("atr_site_lead_ingest",{p_expected:cursor,p_records:data.records});
  if(result.error)return await failed();
  return respond(result.data,result.data?.status==="conflict"?409:200);
 }catch{return await failed();}
});
