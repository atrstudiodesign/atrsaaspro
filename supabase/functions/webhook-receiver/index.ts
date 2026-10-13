import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"content-type,x-signature,x-request-id","Access-Control-Allow-Methods":"POST,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")||"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const svc=()=>createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
async function readSecret(name:string){const {data,error}=await svc().rpc("read_integration_secret",{secret_name:name});if(error)throw error;return String(data||"");}
function hex(bytes:ArrayBuffer){return Array.from(new Uint8Array(bytes)).map(b=>b.toString(16).padStart(2,"0")).join("");}
function safeEqual(a:string,b:string){if(a.length!==b.length)return false;let out=0;for(let i=0;i<a.length;i++)out|=a.charCodeAt(i)^b.charCodeAt(i);return out===0;}
async function hmac(secret:string,value:string){const key=await crypto.subtle.importKey("raw",new TextEncoder().encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);return hex(await crypto.subtle.sign("HMAC",key,new TextEncoder().encode(value)));}

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Método não permitido."},405);
 const u=new URL(req.url),provider=String(u.searchParams.get("provider")||"").toLowerCase(),tenant=String(u.searchParams.get("tenant")||"");
 if(provider!=="mercado_pago"||!tenant)return json({error:"Webhook inválido."},400);
 const service=svc();
 try{
   const {data:integration,error:intErr}=await service.from("tenant_integrations").select("status,secret_refs").eq("tenant_id",tenant).eq("provider","mercado_pago").maybeSingle();
   if(intErr)throw intErr;if(!integration||integration.status!=="configured"||!integration.secret_refs?.webhook_secret)return json({error:"Webhook não configurado."},503);
   const secret=await readSecret(String(integration.secret_refs.webhook_secret));if(!secret)return json({error:"Webhook sem segredo ativo."},503);
   const xSignature=req.headers.get("x-signature")||"",xRequestId=req.headers.get("x-request-id")||"";
   const params=Object.fromEntries(xSignature.split(",").map(x=>x.trim().split("=")).filter(x=>x.length===2));
   const ts=params.ts||"",v1=params.v1||"";
   let body:any={};try{body=await req.json()}catch(_){}
   const dataId=String(u.searchParams.get("data.id")||body?.data?.id||"").toLowerCase();
   const manifest=[dataId?`id:${dataId};`:"",xRequestId?`request-id:${xRequestId};`:"",ts?`ts:${ts};`:""].join("");
   const expected=manifest&&v1?await hmac(secret,manifest):"";
   const valid=Boolean(expected&&safeEqual(expected,v1));
   const eventKey=String(body?.type||body?.action||"unknown"),externalId=String(body?.data?.id||body?.id||dataId||"");
   const {data:event,error:insertErr}=await service.from("webhook_events").insert({tenant_id:tenant,provider:"mercado_pago",event_key:eventKey,external_id:externalId,status:valid?"received":"rejected",http_status:valid?200:401,attempts:1,request_id:xRequestId,payload:body||{},error:valid?"":"Assinatura inválida"}).select("id").single();
   if(insertErr)throw insertErr;
   if(!valid)return json({error:"Assinatura inválida.",event_id:event?.id},401);
   return json({ok:true,event_id:event?.id},200);
 }catch(error){console.error("webhook-receiver",error);return json({error:"Falha ao registrar webhook."},500);}
});