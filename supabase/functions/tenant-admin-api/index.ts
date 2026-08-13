import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const base=Deno.env.get("SUPABASE_URL")||"";
const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(base,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const pathOf=(req:Request)=>{const u=new URL(req.url);return u.searchParams.get("path")||u.pathname.replace(/^\/tenant-admin-api/,"")||"/"};

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(!["GET","PUT","DELETE"].includes(req.method))return json({error:"Método não permitido."},405);
 try{
  const auth=req.headers.get("Authorization")||"";
  const token=auth.startsWith("Bearer ")?auth.slice(7):"";
  if(!token)return json({error:"Sessão não encontrada."},401);
  const a=admin();
  const {data:userData,error:userError}=await a.auth.getUser(token);
  if(userError||!userData.user)return json({error:"Sessão expirada."},401);
  const {data:actor,error:actorError}=await a.from("profiles").select("id,tenant_id,is_super_admin").eq("id",userData.user.id).single();
  if(actorError||!actor)return json({error:"Perfil não encontrado."},404);
  if(!actor.is_super_admin)return json({error:"Acesso exclusivo do Super Admin."},403);

  const parts=pathOf(req).split("/").filter(Boolean);
  const tenantId=parts[0]||"";
  if(!tenantId)return json({error:"Empresa não informada."},400);
  const {data:tenant,error:tenantError}=await a.from("tenants").select("id,name,niche_code,status,legal_name,tax_id,phone,email,address,brand,settings,created_at").eq("id",tenantId).maybeSingle();
  if(tenantError)throw tenantError;
  if(!tenant)return json({error:"Empresa não encontrada."},404);

  if(req.method==="GET")return json(tenant);

  if(req.method==="PUT"){
   const b=await req.json().catch(()=>({}));
   const allowed:any={};
   for(const key of ["name","niche_code","status","legal_name","tax_id","phone","email","address","brand","settings"])if(b[key]!==undefined)allowed[key]=b[key];
   if(allowed.name!==undefined&&!String(allowed.name).trim())return json({error:"O nome da empresa é obrigatório."},400);
   if(allowed.name!==undefined)allowed.name=String(allowed.name).trim();
   const {data,error}=await a.from("tenants").update(allowed).eq("id",tenantId).select("*").single();
   if(error)throw error;
   await a.from("audit_logs").insert({tenant_id:tenantId,actor_id:actor.id,action:"tenant.admin.update",entity_type:"tenant",entity_id:tenantId,metadata:allowed});
   return json(data);
  }

  const b=await req.json().catch(()=>({}));
  if(String(b.confirm_name||"").trim()!==String(tenant.name).trim())return json({error:`Para excluir, confirme exatamente o nome da empresa: ${tenant.name}`},400);
  if(actor.tenant_id===tenantId)return json({error:"Não é permitido excluir a empresa principal do Super Admin que está executando esta ação."},409);

  const {data:primaryProfiles,error:profilesError}=await a.from("profiles").select("id,name,email,is_super_admin").eq("tenant_id",tenantId);
  if(profilesError)throw profilesError;
  if((primaryProfiles||[]).some((p:any)=>p.is_super_admin))return json({error:"A empresa possui outro Super Admin como empresa principal. Reatribua esse usuário antes de excluir."},409);

  const rehomed:string[]=[];
  const removedUsers:string[]=[];
  for(const p of primaryProfiles||[]){
   const {data:alternatives,error:altError}=await a.from("tenant_memberships").select("tenant_id,role,is_active").eq("user_id",p.id).neq("tenant_id",tenantId).eq("is_active",true).order("created_at",{ascending:true}).limit(1);
   if(altError)throw altError;
   const fallback=alternatives?.[0];
   if(fallback?.tenant_id){
    const {error:updateError}=await a.from("profiles").update({tenant_id:fallback.tenant_id,active_tenant_id:fallback.tenant_id,role:fallback.role||"member"}).eq("id",p.id);
    if(updateError)throw updateError;
    rehomed.push(p.id);
   }else{
    const deleted=await a.auth.admin.deleteUser(p.id);
    if(deleted.error)throw deleted.error;
    removedUsers.push(p.id);
   }
  }

  await a.from("audit_logs").insert({tenant_id:tenantId,actor_id:actor.id,action:"tenant.admin.delete",entity_type:"tenant",entity_id:tenantId,metadata:{tenant_name:tenant.name,rehomed_users:rehomed,deleted_auth_users:removedUsers}});
  const {error:deleteError}=await a.from("tenants").delete().eq("id",tenantId);
  if(deleteError)throw deleteError;
  return json({ok:true,id:tenantId,name:tenant.name,rehomed_users:rehomed.length,deleted_users:removedUsers.length});
 }catch(e){console.error("tenant-admin-api",e);return json({error:(e as Error)?.message||"Erro interno ao administrar a empresa."},500);}
});
