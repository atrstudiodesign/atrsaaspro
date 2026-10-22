import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 if(req.method!=="POST") return json({error:"Método não permitido"},405);
 try{
  const authHeader=req.headers.get("Authorization")||"";
  const token=authHeader.startsWith("Bearer ")?authHeader.slice(7):"";
  if(!token) return json({error:"Sessão não encontrada."},401);
  const url=Deno.env.get("SUPABASE_URL")??"";
  const admin=createClient(url,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"",{auth:{autoRefreshToken:false,persistSession:false}});
  const {data:userData,error:userError}=await admin.auth.getUser(token);
  if(userError||!userData.user) return json({error:"Sessão expirada."},401);

  const {data:profile,error:profileError}=await admin.from("profiles").select("id,tenant_id,active_tenant_id,name,email,role,is_super_admin,permissions").eq("id",userData.user.id).single();
  if(profileError||!profile) return json({error:"Perfil não encontrado."},404);

  const {data:memberships}=await admin.from("tenant_memberships").select("tenant_id,role,permissions,is_active,tenants(id,name,niche_code,status,brand,settings)").eq("user_id",userData.user.id).eq("is_active",true).order("created_at",{ascending:true});
  const activeMemberships=memberships||[];
  let activeTenantId=profile.active_tenant_id||profile.tenant_id;
  let activeMembership=activeMemberships.find((item:any)=>item.tenant_id===activeTenantId&&item.role!=="client");
  if(!profile.is_super_admin&&activeTenantId!==profile.tenant_id&&!activeMembership){activeTenantId=profile.tenant_id;activeMembership=activeMemberships.find((item:any)=>item.tenant_id===activeTenantId);await admin.from("profiles").update({active_tenant_id:activeTenantId}).eq("id",profile.id);}

  const {data:tenant}=await admin.from("tenants").select("id,name,niche_code,status,created_at,legal_name,tax_id,phone,email,address,brand,settings").eq("id",activeTenantId).maybeSingle();
  const [{data:subscription},{data:nicheProfile}]=await Promise.all([
   admin.from("subscriptions").select("id,tenant_id,plan_id,provider,status,current_period_start,current_period_end,cancel_at_period_end,last_invoice_status,subscription_plans(id,code,name,features,limits)").eq("tenant_id",activeTenantId).maybeSingle(),
   tenant?.niche_code?admin.from("niches").select("code,name,description,enabled_modules,field_schema,operation_schema").eq("code",tenant.niche_code).maybeSingle():Promise.resolve({data:null})
  ]);
  const user=createClient(url,Deno.env.get("SUPABASE_ANON_KEY")??"",{global:{headers:{Authorization:`Bearer ${token}`}},auth:{autoRefreshToken:false,persistSession:false}});
  const [{data:effectivePermissions},{data:effectiveModules}]=await Promise.all([user.rpc("current_tenant_permissions"),user.rpc("tenant_effective_modules",{target_tenant:activeTenantId})]);
  const subscriptionRequired=Boolean(tenant?.settings?.subscription_required);
  const demoActive=Boolean(tenant?.status==="trial" && tenant?.created_at && Date.now()-new Date(tenant.created_at).getTime()<7*24*60*60*1000 && Date.now()>=new Date(tenant.created_at).getTime() && subscription?.status!=="active" && subscriptionRequired);
  const subscriptionActive=!subscriptionRequired||profile.is_super_admin||subscription?.status==="active";

  const demoExpiresAt=demoActive&&tenant?.created_at?new Date(new Date(tenant.created_at).getTime()+7*24*60*60*1000).toISOString():null;
  return json({id:profile.id,tenant_id:activeTenantId,primary_tenant_id:profile.tenant_id,active_tenant_id:activeTenantId,tenant_name:tenant?.name||"Minha empresa",tenant:tenant||null,niche_profile:nicheProfile||null,name:profile.name,email:profile.email,role:activeMembership?.role||profile.role,primary_role:profile.role,is_super_admin:Boolean(profile.is_super_admin),permissions:activeMembership?.permissions||profile.permissions||{},effective_permissions:effectivePermissions||{},effective_modules:effectiveModules||[],subscription:subscription||null,subscription_required:subscriptionRequired,subscription_active:subscriptionActive,demo_active:demoActive,demo_expires_at:demoExpiresAt,onboarding_completed:Boolean(tenant?.settings?.onboarding_completed),memberships:activeMemberships});
 }catch(_){return json({error:"Não foi possível validar sua sessão."},500);}
});
