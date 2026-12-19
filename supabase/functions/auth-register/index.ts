import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const allowed=new Set(["https://saas.atrstudio.com.br","https://atrstudio.com.br"]);
const corsFor=(req:Request)=>{const origin=req.headers.get("origin")||"";return {"Access-Control-Allow-Origin":allowed.has(origin)?origin:"https://saas.atrstudio.com.br","Vary":"Origin","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};};
const json=(req:Request,body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsFor(req),"Content-Type":"application/json","Cache-Control":"no-store"}});
async function digest(value:string,secret:string){const bytes=new TextEncoder().encode(`${secret}:${value}`);const hash=await crypto.subtle.digest("SHA-256",bytes);return Array.from(new Uint8Array(hash)).map(b=>b.toString(16).padStart(2,"0")).join("");}

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:corsFor(req)});
 if(req.method!=="POST") return json(req,{error:"Método não permitido"},405);
 try{
  const {email,password,name,company,niche_code="servicos"}=await req.json();
  if(!email||!password||!name||!company) return json(req,{error:"Preencha todos os campos."},400);
  if(String(password).length<8) return json(req,{error:"A senha precisa ter pelo menos 8 caracteres."},400);

  const url=Deno.env.get("SUPABASE_URL")??"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
  const supabase=createClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
  const normalizedEmail=String(email).trim().toLowerCase();
  const forwarded=req.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientIp=forwarded||req.headers.get("cf-connecting-ip")||req.headers.get("x-real-ip")||"unknown";
  const emailHash=await digest(`signup_email:${normalizedEmail}`,serviceKey||url);
  const ipHash=await digest(`signup_ip:${clientIp}`,serviceKey||url);

  try{
   const [{data:e},{data:i}]=await Promise.all([
    supabase.rpc("login_rate_status",{p_identifier_hash:emailHash}),
    supabase.rpc("login_rate_status",{p_identifier_hash:ipHash})
   ]);
   if(e?.allowed===false||i?.allowed===false){const retry=Math.max(Number(e?.retry_after||0),Number(i?.retry_after||0),1);return json(req,{error:"Muitas tentativas de cadastro. Aguarde alguns minutos e tente novamente.",retry_after:retry},429);}
  }catch(err){console.error("auth-register rate check unavailable",err);}

  const {data:nicheRow}=await supabase.from("niches").select("code").eq("code",String(niche_code)).maybeSingle();
  const niche=nicheRow?.code||"servicos";
  const {data,error}=await supabase.auth.admin.createUser({email:normalizedEmail,password:String(password),email_confirm:true,app_metadata:{atr_direct_trial:"v30"},user_metadata:{name:String(name).trim(),company:String(company).trim(),niche_code:niche,signup_source:"self_service"}});

  try{
   await Promise.all([
    supabase.rpc("login_rate_record",{p_identifier_hash:emailHash,p_success:false,p_max_attempts:5,p_block_minutes:15}),
    supabase.rpc("login_rate_record",{p_identifier_hash:ipHash,p_success:false,p_max_attempts:15,p_block_minutes:15})
   ]);
  }catch(err){console.error("auth-register rate record unavailable",err);}

  if(error||!data.user)return json(req,{error:"Não foi possível criar sua conta. Verifique os dados informados ou tente recuperar o acesso."},400);
  return json(req,{ok:true,user_id:data.user.id,niche_code:niche,next:"/app/planos"},201);
 }catch(_){return json(req,{error:"Não foi possível criar sua conta."},500);}
});
