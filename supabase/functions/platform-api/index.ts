import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const cleanPath=(req:Request)=>{const u=new URL(req.url);return u.searchParams.get("path")||u.pathname.replace(/^\/platform-api/,"")||"/"};
const tables:any={clients:"clients",services:"service_catalog",proposals:"proposals",service_orders:"service_orders",workflow_rules:"workflow_rules",workflow_runs:"workflow_runs",forms:"custom_forms",submissions:"form_submissions",plans:"subscription_plans",subscriptions:"subscriptions",client_links:"client_user_links"};
const VALID_ROLES=new Set(["owner","admin","manager","sales","operations","finance","support","member","client"]);
const VALID_PERMISSION_KEYS=new Set([
 "crm.read","crm.write","clients.read","clients.write","services.read","services.write","projects.read","projects.write","tasks.read","tasks.write",
 "finance.read","finance.write","inventory.read","inventory.write","support.read","support.write","purchases.read","purchases.write","rentals.read","rentals.write",
 "whatsapp.read","whatsapp.write","automation.read","automation.write","forms.read","forms.write","billing.read","billing.write"
]);
const validRole=(value:any,fallback="member")=>{const role=String(value||fallback);return VALID_ROLES.has(role)?role:null;};
const sanitizePermissions=(raw:any)=>{const out:Record<string,boolean>={};if(raw&&typeof raw==="object"&&!Array.isArray(raw)){for(const [key,value] of Object.entries(raw)){if(VALID_PERMISSION_KEYS.has(key)&&typeof value==="boolean")out[key]=value;}}return out;};

async function provisionUser(admin:any,tenantId:string,b:any,roleOverride?:string){
 const email=String(b.email||b.owner_email||"").trim().toLowerCase();
 const name=String(b.name||b.owner_name||"").trim();
 const password=String(b.password||"");
 const role=validRole(roleOverride||b.role||"member");
 if(!tenantId||!email||!name||!password)throw new Error("Informe empresa, nome, e-mail e senha temporária.");
 if(password.length<8)throw new Error("A senha temporária deve ter pelo menos 8 caracteres.");
 if(!role)throw new Error("Papel de acesso inválido.");
 const {data:tenant,error:tenantError}=await admin.from("tenants").select("id,name,niche_code").eq("id",tenantId).single();
 if(tenantError||!tenant)throw new Error("Empresa não encontrada.");
 const created=await admin.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{name,company:`Provisionamento ${crypto.randomUUID()}`,niche_code:"servicos"}});
 if(created.error||!created.data.user)throw new Error(created.error?.message||"Não foi possível criar o usuário.");
 const uid=created.data.user.id;
 try{
  const {data:tempProfile,error:profileReadError}=await admin.from("profiles").select("tenant_id").eq("id",uid).single();
  if(profileReadError)throw profileReadError;
  const tempTenant=tempProfile?.tenant_id;
  const {error:profileUpdateError}=await admin.from("profiles").update({tenant_id:tenantId,active_tenant_id:tenantId,name,email,role,is_super_admin:b.is_super_admin===true}).eq("id",uid);
  if(profileUpdateError)throw profileUpdateError;
  const {error:membershipError}=await admin.from("tenant_memberships").upsert({tenant_id:tenantId,user_id:uid,role,permissions:sanitizePermissions(b.permissions),is_active:b.is_active!==false},{onConflict:"tenant_id,user_id"});
  if(membershipError)throw membershipError;
  if(tempTenant&&tempTenant!==tenantId){
   await admin.from("tenant_memberships").delete().eq("tenant_id",tempTenant).eq("user_id",uid);
   const {count}=await admin.from("profiles").select("id",{count:"exact",head:true}).eq("tenant_id",tempTenant);
   if((count||0)===0)await admin.from("tenants").delete().eq("id",tempTenant);
  }
  const {data:result,error:resultError}=await admin.from("profiles").select("id,name,email,role,is_super_admin,tenant_id,active_tenant_id").eq("id",uid).single();
  if(resultError)throw resultError;
  return result;
 }catch(e){await admin.auth.admin.deleteUser(uid);throw e;}
}

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
  const auth=req.headers.get("Authorization")||"";const token=auth.startsWith("Bearer ")?auth.slice(7):"";if(!token)return json({error:"Sessão não encontrada."},401);
  const url=Deno.env.get("SUPABASE_URL")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:ud,error:ue}=await admin.auth.getUser(token);if(ue||!ud.user)return json({error:"Sessão expirada."},401);
  const {data:profile}=await admin.from("profiles").select("id,tenant_id,active_tenant_id,is_super_admin,role").eq("id",ud.user.id).single();if(!profile)return json({error:"Perfil não encontrado."},404);
  let tid=profile.active_tenant_id||profile.tenant_id;
  if(!profile.is_super_admin&&tid!==profile.tenant_id){const {data:membership}=await admin.from("tenant_memberships").select("tenant_id").eq("user_id",profile.id).eq("tenant_id",tid).eq("is_active",true).neq("role","client").maybeSingle();if(!membership){tid=profile.tenant_id;await admin.from("profiles").update({active_tenant_id:tid}).eq("id",profile.id);}}
  const user=createClient(url,anon,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
  const path=cleanPath(req);const parts=path.split("/").filter(Boolean);const root=parts[0]||"",id=parts[1];

  if(root==="tenant-profile"){
   if(id==="switch"&&req.method==="POST"){
    const b=await req.json();const target=String(b?.tenant_id||"");if(!target)return json({error:"Selecione uma empresa."},400);
    const {data:tenant}=await admin.from("tenants").select("id,name,niche_code,status,legal_name,tax_id,phone,email,address,brand,settings").eq("id",target).maybeSingle();if(!tenant)return json({error:"Empresa não encontrada."},404);
    if(!profile.is_super_admin){const {data:membership}=await admin.from("tenant_memberships").select("id").eq("user_id",profile.id).eq("tenant_id",target).eq("is_active",true).neq("role","client").maybeSingle();if(!membership)return json({error:"Você não possui acesso ativo a esta empresa."},403);}
    const {error:updateError}=await admin.from("profiles").update({active_tenant_id:target}).eq("id",profile.id);if(updateError)throw updateError;
    await admin.from("audit_logs").insert({tenant_id:target,actor_id:profile.id,action:"tenant.switch",entity_type:"tenant",entity_id:target,metadata:{from_tenant_id:tid}});
    return json({...tenant,active:true});
   }
   if(req.method==="GET"){const {data,error}=await user.from("tenants").select("id,name,niche_code,status,legal_name,tax_id,phone,email,address,brand,settings").eq("id",tid).single();if(error)throw error;return json(data);}
   if(req.method==="PUT"){const b=await req.json();const allowed:any={};for(const key of ["name","niche_code","legal_name","tax_id","phone","email","address","brand","settings"])if(b[key]!==undefined)allowed[key]=b[key];const {data,error}=await user.from("tenants").update(allowed).eq("id",tid).select("id,name,niche_code,status,legal_name,tax_id,phone,email,address,brand,settings").single();if(error)throw error;await admin.from("audit_logs").insert({tenant_id:tid,actor_id:profile.id,action:"tenant.profile.update",entity_type:"tenant",entity_id:tid,metadata:allowed});return json(data);}
  }

  if(root==="admin"){
   if(!profile.is_super_admin)return json({error:"Acesso exclusivo do Super Admin."},403);
   const section=parts[1],targetId=parts[2];
   if(section==="overview"&&req.method==="GET"){
    const [{count:tenants},{count:users},{count:projects},{count:tickets},{data:subs},{count:messages}]=await Promise.all([admin.from("tenants").select("id",{count:"exact",head:true}),admin.from("profiles").select("id",{count:"exact",head:true}),admin.from("projects").select("id",{count:"exact",head:true}),admin.from("tickets").select("id",{count:"exact",head:true}),admin.from("subscriptions").select("status"),admin.from("whatsapp_messages").select("id",{count:"exact",head:true})]);
    return json({tenants:tenants||0,users:users||0,projects:projects||0,tickets:tickets||0,messages:messages||0,active_subscriptions:(subs||[]).filter((s:any)=>["trial","active"].includes(s.status)).length});
   }
   if(section==="provision"&&req.method==="POST"){
    const b=await req.json();const companyName=String(b.company_name||"").trim();
    if(!companyName||!String(b.owner_name||"").trim()||!String(b.owner_email||"").trim()||!String(b.password||""))return json({error:"Informe empresa, responsável, e-mail e senha temporária."},400);
    if(String(b.password).length<8)return json({error:"A senha temporária deve ter pelo menos 8 caracteres."},400);
    const {data:tenant,error:tenantError}=await admin.from("tenants").insert({name:companyName,niche_code:b.niche_code||"servicos",status:b.status||"trial",legal_name:b.legal_name||"",tax_id:b.tax_id||"",phone:b.company_phone||"",email:b.company_email||b.owner_email||"",address:b.address||{},brand:b.brand||{},settings:b.settings||{}}).select().single();
    if(tenantError)return json({error:tenantError.message||"Não foi possível criar a empresa."},400);
    try{
      const newUser=await provisionUser(admin,tenant.id,{name:b.owner_name,email:b.owner_email,password:b.password,role:"owner",is_super_admin:false,is_active:true,permissions:{}} ,"owner");
      await admin.from("audit_logs").insert({tenant_id:tenant.id,actor_id:profile.id,action:"tenant.provision",entity_type:"tenant",entity_id:tenant.id,metadata:{owner_user_id:newUser.id,niche_code:tenant.niche_code}});
      return json({tenant,user:newUser},201);
    }catch(e){await admin.from("tenants").delete().eq("id",tenant.id);return json({error:(e as Error).message||"Falha ao concluir o cadastro geral."},400);}
   }
   if(section==="tenants"){
    if(req.method==="GET"){const {data,error}=await admin.from("tenants").select("*, subscriptions(id,status,plan_id,current_period_end,subscription_plans(name,code))").order("created_at",{ascending:false});if(error)throw error;return json(data||[]);}
    if(req.method==="POST"){const b=await req.json();if(!String(b.name||"").trim())return json({error:"Informe o nome da empresa."},400);const {data,error}=await admin.from("tenants").insert({name:String(b.name).trim(),niche_code:b.niche_code||"servicos",status:b.status||"trial",legal_name:b.legal_name||"",tax_id:b.tax_id||"",phone:b.phone||"",email:b.email||"",address:b.address||{},brand:b.brand||{},settings:b.settings||{}}).select().single();if(error)throw error;await admin.from("audit_logs").insert({tenant_id:data.id,actor_id:profile.id,action:"tenant.create",entity_type:"tenant",entity_id:data.id});return json(data,201);}
    if(req.method==="PUT"&&targetId){const b=await req.json();const allowed:any={};for(const key of ["name","niche_code","status","legal_name","tax_id","phone","email","address","brand","settings"])if(b[key]!==undefined)allowed[key]=b[key];const {data,error}=await admin.from("tenants").update(allowed).eq("id",targetId).select().single();if(error)throw error;await admin.from("audit_logs").insert({tenant_id:targetId,actor_id:profile.id,action:"tenant.update",entity_type:"tenant",entity_id:targetId,metadata:allowed});return json(data);}
   }
   if(section==="users"){
    if(req.method==="GET"){
      const {data,error}=await admin.from("profiles").select("id,name,email,role,is_super_admin,tenant_id,active_tenant_id,tenant:tenants!profiles_tenant_id_fkey(name,niche_code,status),active_tenant:tenants!profiles_active_tenant_id_fkey(name,niche_code,status)").order("created_at",{ascending:false});
      if(error)throw error;return json(data||[]);
    }
    if(req.method==="POST"){
      const b=await req.json();
      try{const result=await provisionUser(admin,String(b.tenant_id||""),b);await admin.from("audit_logs").insert({tenant_id:b.tenant_id,actor_id:profile.id,action:"user.create",entity_type:"profile",entity_id:result.id,metadata:{role:result.role,is_super_admin:result.is_super_admin===true,permissions:sanitizePermissions(b.permissions)}});return json(result,201);}catch(e){return json({error:(e as Error).message||"Não foi possível criar o usuário."},400);}
    }
    if(req.method==="PUT"&&targetId){
      const b=await req.json();const changes:any={};if(b.name!==undefined)changes.name=b.name;if(b.is_super_admin!==undefined)changes.is_super_admin=b.is_super_admin===true;if(b.role!==undefined){const role=validRole(b.role);if(!role)return json({error:"Papel de acesso inválido."},400);changes.role=role;}if(b.email){const authUpdate=await admin.auth.admin.updateUserById(targetId,{email:String(b.email).trim().toLowerCase()});if(authUpdate.error)return json({error:authUpdate.error.message},400);changes.email=String(b.email).trim().toLowerCase();}
      if(b.tenant_id){const membershipRole=validRole(b.role||changes.role||"member");if(!membershipRole)return json({error:"Papel de acesso inválido."},400);changes.tenant_id=b.tenant_id;changes.active_tenant_id=b.tenant_id;const {error:membershipError}=await admin.from("tenant_memberships").upsert({tenant_id:b.tenant_id,user_id:targetId,role:membershipRole,permissions:sanitizePermissions(b.permissions),is_active:b.is_active!==false},{onConflict:"tenant_id,user_id"});if(membershipError)throw membershipError;}
      const {data,error}=await admin.from("profiles").update(changes).eq("id",targetId).select("id,name,email,role,is_super_admin,tenant_id,active_tenant_id").single();if(error)throw error;await admin.from("audit_logs").insert({tenant_id:data.tenant_id,actor_id:profile.id,action:"user.update",entity_type:"profile",entity_id:targetId,metadata:changes});return json(data);
    }
   }
   if(section==="memberships"){
    if(req.method==="GET"){const {data,error}=await admin.from("tenant_memberships").select("*,tenants(name),profiles(name,email)").order("created_at",{ascending:false});if(error)throw error;return json(data||[]);}
    if(req.method==="POST"){const b=await req.json();if(!b.tenant_id||!b.user_id)return json({error:"Informe usuário e empresa."},400);const role=validRole(b.role);if(!role)return json({error:"Papel de acesso inválido."},400);const permissions=sanitizePermissions(b.permissions);const {data,error}=await admin.from("tenant_memberships").upsert({tenant_id:b.tenant_id,user_id:b.user_id,role,permissions,is_active:b.is_active!==false},{onConflict:"tenant_id,user_id"}).select().single();if(error)throw error;await admin.from("audit_logs").insert({tenant_id:b.tenant_id,actor_id:profile.id,action:"membership.upsert",entity_type:"membership",entity_id:data.id,metadata:{user_id:b.user_id,role:data.role,is_active:data.is_active,permissions:data.permissions}});return json(data);}
   }
   if(section==="client-links"){
    if(req.method==="GET"){const {data,error}=await admin.from("client_user_links").select("*,clients(name,email,whatsapp)").order("created_at",{ascending:false});if(error)throw error;return json(data||[]);}
    if(req.method==="POST"){
     const b=await req.json();const tenantId=String(b.tenant_id||""),clientId=String(b.client_id||""),userId=String(b.user_id||"");
     if(!tenantId||!clientId||!userId)return json({error:"Informe empresa, cadastro do cliente e usuário."},400);
     const [{data:tenant, error:tenantError},{data:client,error:clientError},{data:targetUser,error:userError},{data:membership,error:membershipError}]=await Promise.all([
       admin.from("tenants").select("id").eq("id",tenantId).maybeSingle(),
       admin.from("clients").select("id,tenant_id").eq("id",clientId).eq("tenant_id",tenantId).maybeSingle(),
       admin.from("profiles").select("id").eq("id",userId).maybeSingle(),
       admin.from("tenant_memberships").select("user_id,role,is_active").eq("tenant_id",tenantId).eq("user_id",userId).eq("is_active",true).eq("role","client").maybeSingle()
     ]);
     if(tenantError||clientError||userError||membershipError)return json({error:"Não foi possível validar o vínculo."},400);
     if(!tenant||!client)return json({error:"Cliente não pertence à empresa informada."},400);
     if(!targetUser||!membership)return json({error:"Usuário sem associação ativa de cliente nesta empresa."},403);
     const {data,error}=await admin.from("client_user_links").upsert({tenant_id:tenantId,client_id:clientId,user_id:userId,is_active:b.is_active!==false},{onConflict:"tenant_id,client_id,user_id"}).select().single();
     if(error)throw error;
     await admin.from("audit_logs").insert({tenant_id:tenantId,actor_id:profile.id,action:"client_portal.link",entity_type:"client_user_link",entity_id:data.id,metadata:{user_id:userId,client_id:clientId,is_active:data.is_active}});
     return json(data);
    }
   }
  }


  if(root==="audit-logs"&&req.method==="GET"){
   const {data:canManage}=await user.rpc("can_manage_tenant",{target_tenant:tid});
   if(!profile.is_super_admin&&canManage!==true)return json({error:"Somente gestores podem consultar a auditoria."},403);
   const {data,error}=await admin.from("audit_logs").select("id,tenant_id,actor_id,action,entity_type,entity_id,metadata,created_at,actor:profiles!audit_logs_actor_id_fkey(name,email)").eq("tenant_id",tid).order("created_at",{ascending:false}).limit(250);
   if(error)return json({error:"Não foi possível carregar a auditoria."},400);
   return json(data||[]);
  }
  if(root==="niches"&&req.method==="GET"){const {data,error}=await user.from("niches").select("*").order("name");if(error)throw error;return json(data||[]);}
  const table=tables[root];if(table){
   if(req.method==="GET"){let q=user.from(table).select("*").order("created_at",{ascending:false});if(id)q=q.eq("id",id).limit(1);const {data,error}=await q;if(error)throw error;return json(id?(data?.[0]||null):(data||[]));}
   if(req.method==="POST"){const b=await req.json();const payload={...b};if(!["subscription_plans"].includes(table)&&!payload.tenant_id)payload.tenant_id=tid;const {data,error}=await user.from(table).insert(payload).select().single();if(error)throw error;return json(data,201);}
   if(req.method==="PUT"&&id){const b=await req.json();delete b.id;delete b.tenant_id;const {data,error}=await user.from(table).update(b).eq("id",id).select().single();if(error)throw error;return json(data);}
   if(req.method==="DELETE"&&id){const {error}=await user.from(table).delete().eq("id",id);if(error)throw error;return json({ok:true});}
  }
  return json({error:"Rota não encontrada."},404);
 }catch(e){return json({error:(e as Error).message||"Erro interno."},500);}
});