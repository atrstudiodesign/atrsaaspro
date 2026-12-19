import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const corsHeaders={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json"}});
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST") return json({error:"Método não permitido"},405);
 try{
  const {email,password,name,company,niche_code="servicos"}=await req.json();
  if(!email||!password||!name||!company) return json({error:"Preencha todos os campos."},400);
  if(String(password).length<8) return json({error:"A senha precisa ter pelo menos 8 caracteres."},400);
  const supabase=createClient(Deno.env.get("SUPABASE_URL")??"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:nicheRow}=await supabase.from("niches").select("code").eq("code",String(niche_code)).maybeSingle();
  const niche=nicheRow?.code||"servicos";
  const {data,error}=await supabase.auth.admin.createUser({email:String(email).trim().toLowerCase(),password:String(password),email_confirm:true,app_metadata:{atr_direct_trial:"v30"},user_metadata:{name:String(name).trim(),company:String(company).trim(),niche_code:niche,signup_source:"self_service"}});
  if(error){const duplicate=/already|registered|exists/i.test(error.message||"");return json({error:duplicate?"E-mail já cadastrado.":"Não foi possível criar sua conta."},duplicate?409:400);}
  return json({ok:true,user_id:data.user?.id,niche_code:niche,next:"/app/planos"},201);
 }catch(_){return json({error:"Não foi possível criar sua conta."},500);}
});
