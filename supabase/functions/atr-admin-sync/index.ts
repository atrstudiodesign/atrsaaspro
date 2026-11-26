import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const base = Deno.env.get("SUPABASE_URL") || "";
const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
const anon = Deno.env.get("SUPABASE_ANON_KEY") || "";
// Server-owned, audited ATR Studio tenant. Never taken from the client payload.
const ATR_STUDIO_TENANT_ID = "d400a7f3-caa7-49f8-821d-0ead9302612b";
const db = createClient(base, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
const cors = {
 "Access-Control-Allow-Origin": "*",
 "Access-Control-Allow-Headers": "authorization, content-type, x-atr-sync-timestamp, x-atr-sync-nonce, x-atr-sync-signature",
 "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
 "Cache-Control": "private, no-store",
};
const reply = (value: unknown, status=200, extra:Record<string,string>={}) =>
 new Response(JSON.stringify(value), {status,headers:{...cors,...extra,"Content-Type":"application/json"}});
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function verifySignature(body:string, stamp:string, nonce:string, signature:string) {
 const {data:secret,error}=await db.rpc("read_integration_secret",{secret_name:"atr_admin_sync_shared_key"});
 if(error || typeof secret!=="string" || secret.length<32) return null;
 if(!/^\d{13}$/.test(stamp) || Math.abs(Date.now()-Number(stamp))>300000 ||
    !uuid.test(nonce) || !/^[0-9a-f]{64}$/i.test(signature)) return false;
 const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),
     {name:"HMAC",hash:"SHA-256"},false,["verify"]);
 const bytes=new Uint8Array(signature.match(/.{2}/g)!.map(x=>parseInt(x,16)));
 return crypto.subtle.verify("HMAC",key,bytes,new TextEncoder().encode(stamp+"."+nonce+"."+body));
}

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors});
 if(!base||!serviceKey||!anon)return reply({error:"Serviço indisponível"},503);
 if(req.method==="POST"){
   const stamp=req.headers.get("x-atr-sync-timestamp")||"";
   const nonce=req.headers.get("x-atr-sync-nonce")||"";
   const signature=req.headers.get("x-atr-sync-signature")||"";
   const raw=await req.text();
   if(raw.length>131072)return reply({error:"Payload grande demais"},413);
   const verified=await verifySignature(raw,stamp,nonce,signature).catch(()=>false);
   if(verified===null)return reply({error:"Conexão segura ainda não configurada"},503);
   if(verified!==true)return reply({error:"Assinatura inválida"},401);
   let payload:any;
   try{payload=JSON.parse(raw)}catch{return reply({error:"JSON inválido"},400)}
   if(payload?.source!=="atr-admin" || payload?.schema_version!==1 ||
      !Array.isArray(payload.clients) || !Array.isArray(payload.projects) ||
      payload.clients.length>500 || payload.projects.length>500)
     return reply({error:"Snapshot inválido"},400);
   const generated=Date.parse(payload.generated_at||"");
   if(!Number.isFinite(generated)||Math.abs(generated-Number(stamp))>30000)
     return reply({error:"Snapshot expirado"},400);
   const clients=payload.clients.every((x:any)=>x&&uuid.test(x.id)&&typeof x.name==="string"&&x.name.length<=240);
   const projects=payload.projects.every((x:any)=>x&&uuid.test(x.id)&&typeof x.title==="string"&&x.title.length<=240&&
     (x.client_id===null||uuid.test(x.client_id))&&typeof x.status==="string"&&x.status.length<=60);
   if(!clients||!projects)return reply({error:"Campos inválidos"},400);
   const safeClients=payload.clients.map((x:any)=>({id:x.id,name:x.name}));
   const safeProjects=payload.projects.map((x:any)=>({id:x.id,title:x.title,status:x.status,client_id:x.client_id}));
   const {data,error}=await db.rpc("record_atr_admin_sync_snapshot",{
     p_tenant:ATR_STUDIO_TENANT_ID,p_generated_at:new Date(generated).toISOString(),
     p_clients:safeClients,p_projects:safeProjects
   });
   if(error)return reply({error:"Não foi possível registrar sincronização"},503);
   if(data!==true)return reply({error:"Snapshot duplicado ou desatualizado"},409);
   return reply({ok:true,client_count:safeClients.length,project_count:safeProjects.length,synced_at:new Date().toISOString()});
 }
 if(req.method!=="GET")return reply({error:"Método não permitido"},405);
 const auth=req.headers.get("Authorization")||"";
 if(!auth.startsWith("Bearer "))return reply({error:"Autenticação necessária"},401);
 const userClient=createClient(base,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:identity,error:authError}=await userClient.auth.getUser();
 if(authError||!identity.user)return reply({error:"Sessão inválida"},401);
 const {data:tenant,error:tenantError}=await userClient.rpc("current_tenant_id");
 if(tenantError||!tenant)return reply({error:"Empresa ativa não encontrada"},403);
 const {data:allowed,error:permissionError}=await userClient.rpc("tenant_has_permission",{target_tenant:tenant,permission_key:"clients.read"});
 if(permissionError||allowed!==true)return reply({error:"Sem permissão"},403);
 const {data:permitted,error:rateError}=await db.rpc("api_rate_allow",{p_bucket_key:"atr-sync-read:"+identity.user.id,p_max_hits:60,p_window_seconds:60});
 if(rateError)return reply({error:"Limitador indisponível"},503);
 if(permitted!==true)return reply({error:"Muitas solicitações"},429,{"Retry-After":"60"});
 const {data:snapshot,error}=await userClient.from("atr_admin_sync_snapshots")
   .select("source_generated_at,client_count,project_count,synced_at,clients,projects")
   .eq("tenant_id",tenant).maybeSingle();
 if(error)return reply({error:"Não foi possível consultar o espelho"},503);
 return reply({ok:true,synced:Boolean(snapshot),snapshot:snapshot||null});
});
