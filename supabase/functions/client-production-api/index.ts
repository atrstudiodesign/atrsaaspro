import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { allowedPortalLinks } from "../_shared/portal-scope.mjs";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const base=Deno.env.get("SUPABASE_URL")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});

async function authUser(req:Request){
  const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");
  if(!token)return null;
  const {data,error}=await admin().auth.getUser(token);
  return error?null:data.user;
}

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  if(req.method!=="GET")return json({error:"Método não permitido."},405);
  try{
    const user=await authUser(req);
    if(!user)return json({error:"Sessão expirada."},401);
    const a=admin();
    const requestedTenant=new URL(req.url).searchParams.get("tenant_id");
    let linksQuery=a.from("client_user_links").select("tenant_id,client_id,permissions,clients(id,tenant_id,name)").eq("user_id",user.id).eq("is_active",true);
    if(requestedTenant)linksQuery=linksQuery.eq("tenant_id",requestedTenant);
    const [{data:links,error:linksError},{data:memberships,error:membershipsError}]=await Promise.all([
      linksQuery,
      a.from("tenant_memberships").select("tenant_id").eq("user_id",user.id).eq("is_active",true).eq("role","client"),
    ]);
    if(linksError||membershipsError)throw linksError||membershipsError;
    const link=allowedPortalLinks(links||[],memberships||[])[0];
    if(!link)return requestedTenant?json({error:"Vínculo de cliente indisponível para a empresa solicitada."},403):json({projects:[],tasks:[],message:"Usuário sem vínculo de cliente para esta empresa."});
    if(link.permissions?.["portal.production.read"]!==true)return json({error:"Seu acesso ao acompanhamento de produção está desativado."},403);

    const canProjects=link.permissions?.["portal.projects.read"]===true;
    const canTasks=link.permissions?.["portal.tasks.read"]===true;
    if(!canProjects)return json({tenant_id:link.tenant_id,client:link.clients,capabilities:{"portal.production.read":true,"portal.projects.read":false,"portal.tasks.read":canTasks},projects:[],tasks:[]});

    const {data:projects,error:projectsError}=await a.from("projects")
      .select("id,name,status,start_date,end_date,budget,created_at")
      .eq("tenant_id",link.tenant_id)
      .eq("client_id",link.client_id)
      .order("created_at",{ascending:false});
    if(projectsError)throw projectsError;
    const projectIds=(projects||[]).map((project:any)=>project.id);
    if(!projectIds.length||!canTasks)return json({tenant_id:link.tenant_id,client:link.clients,capabilities:{"portal.production.read":true,"portal.projects.read":true,"portal.tasks.read":canTasks},projects:projects||[],tasks:[]});

    const {data:tasks,error:tasksError}=await a.from("tasks")
      .select("id,title,status,priority,start_date,due_date,project_id,created_at")
      .eq("tenant_id",link.tenant_id)
      .in("project_id",projectIds)
      .order("created_at",{ascending:false});
    if(tasksError)throw tasksError;

    return json({tenant_id:link.tenant_id,client:link.clients,capabilities:{"portal.production.read":true,"portal.projects.read":true,"portal.tasks.read":true},projects:projects||[],tasks:tasks||[]});
  }catch(error){
    console.error("client-production-api",error);
    return json({error:"Não foi possível carregar a produção do cliente."},500);
  }
});
