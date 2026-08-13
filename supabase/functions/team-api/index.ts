import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const url=Deno.env.get("SUPABASE_URL")||"",serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
const admin=()=>createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
const roles=new Set(["owner","admin","manager","sales","operations","finance","support","member"]);
const permissionKeys=new Set(["crm.read","crm.write","clients.read","clients.write","services.read","services.write","projects.read","projects.write","tasks.read","tasks.write","finance.read","finance.write","inventory.read","inventory.write","support.read","support.write","purchases.read","purchases.write","rentals.read","rentals.write","whatsapp.read","whatsapp.write","automation.read","automation.write","forms.read","forms.write","billing.read","billing.write"]);
const sanitizePermissions=(raw:any)=>{const out:Record<string,boolean>={};if(raw&&typeof raw==="object"&&!Array.isArray(raw))for(const [k,v] of Object.entries(raw))if(permissionKeys.has(k)&&typeof v==="boolean")out[k]=v;return out;};
const pathOf=(req:Request)=>{const u=new URL(req.url);return u.searchParams.get("path")||u.pathname.replace(/^\/team-api/,"")||"/";};

type Actor={id:string;tenant_id:string;can_manage:boolean;is_super_admin:boolean;role:string};
async function actor(req:Request):Promise<Actor|null>{
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return null;
 const a=admin();const {data:u,error}=await a.auth.getUser(token);if(error||!u.user)return null;
 const {data:p}=await a.from("profiles").select("id,is_super_admin").eq("id",u.user.id).single();if(!p)return null;
 const client=createClient(url,anonKey,{global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:tid,error:te}=await client.rpc("current_tenant_id");if(te||!tid)return null;
 const [{data:manage},{data:membership}]=await Promise.all([
  client.rpc("can_manage_tenant",{target_tenant:tid}),
  a.from("tenant_memberships").select("role").eq("user_id",p.id).eq("tenant_id",tid).eq("is_active",true).neq("role","client").maybeSingle()
 ]);
 return{id:p.id,tenant_id:String(tid),can_manage:manage===true,is_super_admin:Boolean(p.is_super_admin),role:p.is_super_admin?"super_admin":String(membership?.role||"")};
}

async function userLimit(a:any,tenantId:string){
 const {data:sub}=await a.from("subscriptions").select("status,subscription_plans(limits)").eq("tenant_id",tenantId).maybeSingle();
 const raw=(sub as any)?.subscription_plans?.limits?.users;
 const value=Number(raw);
 return Number.isFinite(value)&&value>0?value:null;
}
async function activeCount(a:any,tenantId:string){const {count,error}=await a.from("tenant_memberships").select("id",{count:"exact",head:true}).eq("tenant_id",tenantId).eq("is_active",true).neq("role","client");if(error)throw error;return count||0;}

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
  const current=await actor(req);if(!current)return json({error:"Sessão expirada."},401);if(!current.can_manage&&!current.is_super_admin)return json({error:"Somente administradores da empresa podem gerenciar a equipe."},403);
  const a=admin(),path=pathOf(req),parts=path.split("/").filter(Boolean),memberId=parts[1]||"";
  const canManageOwner=current.is_super_admin||current.role==="owner";
  if(req.method==="GET"&&(path==="/"||path==="")){
   const [{data:members,error},limit,count]=await Promise.all([
    a.from("tenant_memberships").select("id,user_id,role,permissions,is_active,created_at,profiles!tenant_memberships_profile_id_fkey(id,name,email,is_super_admin)").eq("tenant_id",current.tenant_id).neq("role","client").order("created_at"),
    userLimit(a,current.tenant_id),activeCount(a,current.tenant_id)
   ]);if(error)throw error;return json({members:members||[],usage:{users:count,limit}});
  }
  if(req.method==="POST"&&(path==="/"||path==="")){
   const b=await req.json();const name=String(b?.name||"").trim(),email=String(b?.email||"").trim().toLowerCase(),password=String(b?.password||""),role=String(b?.role||"member");
   if(!name||!email||!password)return json({error:"Informe nome, e-mail e senha temporária."},400);if(password.length<8)return json({error:"A senha temporária deve ter pelo menos 8 caracteres."},400);if(!roles.has(role))return json({error:"Papel inválido."},400);if(role==="owner"&&!canManageOwner)return json({error:"Somente o proprietário pode conceder o papel de proprietário."},403);
   const [limit,count]=await Promise.all([userLimit(a,current.tenant_id),activeCount(a,current.tenant_id)]);if(limit!==null&&count>=limit)return json({error:`Limite do plano atingido: ${limit} usuário(s).`},409);
   const created=await a.auth.admin.createUser({email,password,email_confirm:true,user_metadata:{name,company:`Equipe ${crypto.randomUUID()}`,niche_code:"servicos"}});if(created.error||!created.data.user)return json({error:created.error?.message||"Não foi possível criar o usuário."},400);const uid=created.data.user.id;
   try{
    const {data:temp}=await a.from("profiles").select("tenant_id").eq("id",uid).single();
    const {error:profileUpdateError}=await a.from("profiles").update({tenant_id:current.tenant_id,active_tenant_id:current.tenant_id,name,email,role,is_super_admin:false}).eq("id",uid);if(profileUpdateError)throw profileUpdateError;
    const {data:membership,error:merr}=await a.from("tenant_memberships").upsert({tenant_id:current.tenant_id,user_id:uid,role,permissions:sanitizePermissions(b.permissions),is_active:true},{onConflict:"tenant_id,user_id"}).select("id,user_id,role,permissions,is_active,created_at").single();if(merr)throw merr;
    if(temp?.tenant_id&&temp.tenant_id!==current.tenant_id){await a.from("tenant_memberships").delete().eq("tenant_id",temp.tenant_id).eq("user_id",uid);const {count:others}=await a.from("profiles").select("id",{count:"exact",head:true}).eq("tenant_id",temp.tenant_id);if((others||0)===0)await a.from("tenants").delete().eq("id",temp.tenant_id);}
    await a.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"team.member.create",entity_type:"profile",entity_id:uid,metadata:{role}});
    return json({member:membership},201);
   }catch(e){await a.auth.admin.deleteUser(uid);throw e;}
  }
  if(req.method==="PUT"&&memberId){
   const b=await req.json();const {data:membership}=await a.from("tenant_memberships").select("id,user_id,role,is_active").eq("id",memberId).eq("tenant_id",current.tenant_id).maybeSingle();if(!membership)return json({error:"Membro não encontrado."},404);if(membership.role==="owner"&&!canManageOwner)return json({error:"Somente o proprietário pode alterar outro proprietário."},403);if(membership.user_id===current.id&&b.is_active===false)return json({error:"Você não pode desativar seu próprio acesso."},400);
   const changes:any={};if(b.role!==undefined){const role=String(b.role);if(!roles.has(role))return json({error:"Papel inválido."},400);if(role==="owner"&&!canManageOwner)return json({error:"Somente o proprietário pode conceder o papel de proprietário."},403);if(membership.user_id===current.id&&role!==membership.role)return json({error:"Você não pode alterar seu próprio papel por esta tela."},400);changes.role=role;}if(b.permissions!==undefined)changes.permissions=sanitizePermissions(b.permissions);if(b.is_active!==undefined)changes.is_active=b.is_active===true;
   if(membership.is_active===false&&changes.is_active===true){const [limit,count]=await Promise.all([userLimit(a,current.tenant_id),activeCount(a,current.tenant_id)]);if(limit!==null&&count>=limit)return json({error:`Limite do plano atingido: ${limit} usuário(s).`},409);}
   const {data,error}=await a.from("tenant_memberships").update(changes).eq("id",memberId).eq("tenant_id",current.tenant_id).select("id,user_id,role,permissions,is_active,created_at").single();if(error)throw error;
   if(changes.role){const {error:profileRoleError}=await a.from("profiles").update({role:changes.role}).eq("id",membership.user_id).eq("tenant_id",current.tenant_id);if(profileRoleError)throw profileRoleError;}
   await a.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"team.member.update",entity_type:"membership",entity_id:memberId,metadata:changes});return json({member:data});
  }
  if(req.method==="DELETE"&&memberId){
   const {data:membership}=await a.from("tenant_memberships").select("id,user_id,role").eq("id",memberId).eq("tenant_id",current.tenant_id).maybeSingle();if(!membership)return json({error:"Membro não encontrado."},404);if(membership.user_id===current.id)return json({error:"Você não pode remover seu próprio acesso."},400);if(membership.role==="owner")return json({error:"O proprietário não pode ser removido por esta tela."},400);
   const {error}=await a.from("tenant_memberships").update({is_active:false}).eq("id",memberId).eq("tenant_id",current.tenant_id);if(error)throw error;await a.from("audit_logs").insert({tenant_id:current.tenant_id,actor_id:current.id,action:"team.member.deactivate",entity_type:"membership",entity_id:memberId});return json({ok:true});
  }
  return json({error:"Rota não encontrada."},404);
 }catch(e){console.error("team-api",e);return json({error:(e as Error)?.message||"Erro interno ao gerenciar equipe."},500);}
});
