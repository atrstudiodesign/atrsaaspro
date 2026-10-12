import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const respond=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const routes:{[key:string]:string}={"ad-accounts":"marketing_ad_accounts",campaigns:"marketing_campaigns"};
const fields:{[key:string]:string[]}={
"ad-accounts":["client_id","platform","account_name","external_account_id","account_type","status","monthly_budget","currency","notes"],
campaigns:["client_id","ad_account_id","campaign_name","campaign_type","status","daily_budget","total_spent","impressions","clicks","conversions","cpc","cpm","ctr","roas","start_date","end_date","notes"]};
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
 const header=req.headers.get("Authorization")||"",token=header.startsWith("Bearer ")?header.slice(7):"";
 if(!token)return respond({error:"Autenticação obrigatória"},401);
 const url=Deno.env.get("SUPABASE_URL")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
 const user=createClient(url,anon,{global:{headers:{Authorization:"Bearer "+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:auth,error:authError}=await user.auth.getUser(token);
 if(authError||!auth.user)return respond({error:"Sessão inválida"},401);
 const {data:profile,error:profileError}=await user.from("profiles").select("tenant_id,active_tenant_id,is_super_admin").eq("id",auth.user.id).single();
 if(profileError||!profile)return respond({error:"Perfil indisponível"},403);
 const tid=profile.active_tenant_id||profile.tenant_id;
 const {data:membership}=await user.from("tenant_memberships").select("role,is_active").eq("tenant_id",tid).eq("user_id",auth.user.id).eq("is_active",true).maybeSingle();
 if(!membership||membership.role==="client")return respond({error:"Vínculo ativo exigido"},403);
 const rawPath=new URL(req.url).searchParams.get("path")||"/";
 const parts=rawPath.split("/").filter(Boolean),kind=parts[0],id=parts[1],table=routes[kind];
 if(!table||parts.length>2)return respond({error:"Rota não encontrada"},404);
 if(req.method==="GET"){
 let query=user.from(table).select("*").eq("tenant_id",tid).order("created_at",{ascending:false});
 if(id)query=query.eq("id",id);
 const {data,error}=await query;if(error)return respond({error:error.message},403);
 return respond(id?(data?.[0]||null):(data||[]),id&&!data?.length?404:200);
 }
 if(!["POST","PUT","DELETE"].includes(req.method))return respond({error:"Método não permitido"},405);
 if(req.method==="DELETE"){
 if(!id)return respond({error:"ID obrigatório"},400);
 const {data,error}=await user.from(table).delete().eq("tenant_id",tid).eq("id",id).select("id");
 if(error)return respond({error:error.message},403);
 return respond({deleted:Boolean(data?.length)});
 }
 if((req.method==="PUT"&&!id)||(req.method==="POST"&&id))return respond({error:"Rota inválida"},400);
 const body=await req.json();if(!body||typeof body!=="object"||Array.isArray(body))return respond({error:"Dados inválidos"},400);
 const payload:Record<string,unknown>={};
 for(const key of fields[kind])if(Object.prototype.hasOwnProperty.call(body,key))payload[key]=body[key];
 if(kind==="ad-accounts"){
 if(req.method==="POST"&&(!payload.client_id||!payload.account_name||!payload.external_account_id||!payload.platform))return respond({error:"Cliente, plataforma e conta obrigatórios"},400);
 }else if(req.method==="POST"&&(!payload.client_id||!payload.ad_account_id||!payload.campaign_name))return respond({error:"Cliente, conta e campanha obrigatórios"},400);
 if(req.method==="POST")payload.tenant_id=tid;
 if(!Object.keys(payload).length)return respond({error:"Nenhum campo informado"},400);
 let query=req.method==="POST"?user.from(table).insert(payload):user.from(table).update(payload).eq("tenant_id",tid).eq("id",id);
 const {data,error}=await query.select("*").single();
 if(error)return respond({error:error.message},error.code==="PGRST116"?404:400);
 return respond(data,req.method==="POST"?201:200);
 }catch(err){return respond({error:err instanceof Error?err.message:"Erro interno"},500);}
});