import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const base=Deno.env.get("SUPABASE_URL")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});
const pathOf=(req:Request)=>{const u=new URL(req.url);return u.searchParams.get("path")||u.pathname.replace(/^\/service-reports-api/,"")||"/reports";};
const withinPeriod=(value:any,start?:string,end?:string)=>{if(!value)return !start&&!end;const day=String(value).slice(0,10);return (!start||day>=start)&&(!end||day<=end);};
const normalizeClient=(value:any)=>String(value||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().replace(/[^a-z0-9]/g,"");
async function authContext(req:Request){
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer /,"");if(!token)return null;
 const a=admin(),{data,error}=await a.auth.getUser(token);if(error||!data.user)return null;
 const {data:profile,error:profileError}=await a.from("profiles").select("id,tenant_id,active_tenant_id,is_super_admin,role").eq("id",data.user.id).maybeSingle();
 if(profileError||!profile)return null;
 const tenantId=profile.active_tenant_id||profile.tenant_id;if(!tenantId)return null;
 const {data:membership,error:membershipError}=await a.from("tenant_memberships").select("role,permissions,is_active").eq("tenant_id",tenantId).eq("user_id",profile.id).eq("is_active",true).maybeSingle();
 if(membershipError)return null;
 // Never authorize regular users from the mutable/stale profile.role field.
 // Super Admin requires both the profile flag and an explicit registry entry.
 let isSuperAdmin=false;
 if(profile.is_super_admin===true){
  const {data:superAdmin,error:superAdminError}=await a.from("super_admins").select("user_id").eq("user_id",profile.id).maybeSingle();
  if(superAdminError)return null;
  isSuperAdmin=!!superAdmin;
 }
 if(!membership&&!isSuperAdmin)return null;
 return {a,user:data.user,profile,tenantId,role:membership?.role||"",permissions:membership?.permissions||{},isSuperAdmin};
}
function canRead(ctx:any){return ctx.isSuperAdmin||["owner","admin"].includes(ctx.role)||(ctx.role!=="client"&&(ctx.permissions?.["reports.read"]===true||ctx.permissions?.["reports.write"]===true));}
function canWrite(ctx:any){return ctx.isSuperAdmin||["owner","admin"].includes(ctx.role)||(ctx.role!=="client"&&ctx.permissions?.["reports.write"]===true);}
async function getReport(a:any,tenantId:string,id:string){const {data,error}=await a.from("service_reports").select("*,service_report_items(id,source_type,source_id,title,description,status,performed_at,quantity,unit,public_notes,sort_order)").eq("tenant_id",tenantId).eq("id",id).maybeSingle();if(error)throw error;return data;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
  const ctx=await authContext(req);if(!ctx)return json({error:"Sessão inválida ou empresa não encontrada."},401);
  const path=pathOf(req),parts=path.split("/").filter(Boolean),root=parts[0]||"reports",id=parts[1],a=ctx.a,tenantId=ctx.tenantId;
  if(!canRead(ctx))return json({error:"Sem permissão para consultar relatórios."},403);
  if(root==="clients"&&req.method==="GET"){
   const {data,error}=await a.from("clients").select("id,name,email,phone").eq("tenant_id",tenantId).order("name");
   if(error)throw error;return json(data||[]);
  }
  if(root==="reports"&&req.method==="GET"&&!id){
   const {data,error}=await a.from("service_reports").select("id,report_number,client_id,title,period_start,period_end,status,summary,total_items,issued_at,delivered_at,created_at").eq("tenant_id",tenantId).order("created_at",{ascending:false});
   if(error)throw error;return json(data||[]);
  }
  if(root==="reports"&&id&&req.method==="GET"){
   const report=await getReport(a,tenantId,id);if(!report)return json({error:"Relatório não encontrado."},404);return json(report);
  }
  if(root==="reports"&&id&&((req.method==="DELETE"&&parts.length===2)||(req.method==="POST"&&parts.length===3&&["items","issue","deliver"].includes(parts[2])))){
   if(!canWrite(ctx))return json({error:"Sem permissão para alterar relatórios."},403);
   const operation=req.method==="DELETE"?"delete":parts[2]==="items"?"item.create":parts[2];
   let payload={};
   if(operation==="item.create"){
    const body=await req.json(),title=String(body.title||"").trim();
    if(!title)return json({error:"Informe o nome da entrega."},400);
    payload={title,description:String(body.description||"").trim(),public_notes:String(body.public_notes||"").trim(),performed_at:body.performed_at||null};
   }
   const {error}=await a.rpc("write_service_report_v1",{p_operation:operation,p_tenant:tenantId,p_actor:ctx.user.id,p_report:id,p_payload:payload});
   if(error)throw error;
   if(operation==="delete")return json({ok:true});
   return json(await getReport(a,tenantId,id),operation==="item.create"?201:200);
  }
  if(root==="reports"&&req.method==="POST"&&!id){
   if(!canWrite(ctx))return json({error:"Sem permissão para gerar relatórios."},403);
   const body=await req.json(),clientId=String(body.client_id||"").trim(),periodStart=body.period_start||null,periodEnd=body.period_end||null;
   if(!clientId)return json({error:"Selecione um cliente."},400);
   if(periodStart&&periodEnd&&periodStart>periodEnd)return json({error:"Período inválido."},400);
   const {data:client,error:clientError}=await a.from("clients").select("id,name").eq("tenant_id",tenantId).eq("id",clientId).maybeSingle();if(clientError)throw clientError;if(!client)return json({error:"Cliente não pertence à empresa ativa."},404);
   const {data:allProjects,error:projectsError}=await a.from("projects").select("id,name,client,client_id,status,start_date,end_date,created_at").eq("tenant_id",tenantId).order("created_at",{ascending:false});if(projectsError)throw projectsError;
   const clientKey=normalizeClient(client.name);
   const {data:tenantClients,error:tenantClientsError}=await a.from("clients").select("id,name").eq("tenant_id",tenantId);if(tenantClientsError)throw tenantClientsError;
   // A populated client_id is authoritative. Name matching is only a legacy
   // fallback for records that genuinely have no client_id.
   const aliasMatches=(tenantClients||[]).filter((c:any)=>normalizeClient(c.name)===clientKey);
   const allowLegacyNameMatch=aliasMatches.length===1&&aliasMatches[0].id===clientId;
   const belongsToClient=(recordId:any,recordName:any)=>{
    if(recordId!==null&&recordId!==undefined&&String(recordId).trim()!=="")return recordId===clientId;
    return allowLegacyNameMatch&&normalizeClient(recordName)===clientKey;
   };
   const projects=(allProjects||[]).filter((p:any)=>belongsToClient(p.client_id,p.client));
   const projectIds=projects.map((p:any)=>p.id);
   let tasks:any[]=[];if(projectIds.length){const {data,error}=await a.from("tasks").select("id,title,status,due_date,created_at,project_id").eq("tenant_id",tenantId).in("project_id",projectIds).in("status",["done","completed","concluido","concluida"]).order("created_at",{ascending:false});if(error)throw error;tasks=(data||[]).filter((t:any)=>withinPeriod(t.due_date||t.created_at,periodStart,periodEnd));}
   const {data:allOrders,error:ordersError}=await a.from("service_orders").select("id,number,title,status,client_id,client_name,ticket_id,scheduled_at,created_at").eq("tenant_id",tenantId).in("status",["done","completed","concluida","concluído"]).order("created_at",{ascending:false});if(ordersError)throw ordersError;
   const orders=(allOrders||[]).filter((o:any)=>belongsToClient(o.client_id,o.client_name));
   const {data:allTickets,error:ticketsError}=await a.from("tickets").select("id,subject,client,client_id,status,created_at").eq("tenant_id",tenantId).in("status",["resolvido","resolved","done","completed"]);if(ticketsError)throw ticketsError;
   const tickets=(allTickets||[]).filter((t:any)=>belongsToClient(t.client_id,t.client));
   const completedProjects=(projects||[]).filter((p:any)=>["done","completed","concluido","concluida"].includes(String(p.status||"").toLowerCase())&&withinPeriod(p.end_date||p.created_at,periodStart,periodEnd));
   const completedOrders=orders.filter((o:any)=>withinPeriod(o.scheduled_at||o.created_at,periodStart,periodEnd));
   const completedTickets=tickets.filter((t:any)=>withinPeriod(t.created_at,periodStart,periodEnd));
   const orderTicketIds=new Set(completedOrders.map((o:any)=>o.ticket_id).filter(Boolean));
   const standaloneTickets=completedTickets.filter((t:any)=>!orderTicketIds.has(t.id));
   const entries=[
    ...completedProjects.map((p:any)=>({tenant_id:tenantId,client_id:clientId,source_type:"project",source_id:p.id,title:p.name,description:"Projeto concluído.",status:"Concluído",performed_at:p.end_date||p.created_at,quantity:1,unit:"projeto",public_notes:"",sort_order:0})),
    ...tasks.map((t:any)=>({tenant_id:tenantId,client_id:clientId,source_type:"task",source_id:t.id,title:t.title,description:"Atividade concluída.",status:"Concluído",performed_at:t.due_date||t.created_at,quantity:1,unit:"atividade",public_notes:"",sort_order:0})),
    ...completedOrders.map((o:any)=>({tenant_id:tenantId,client_id:clientId,source_type:"service_order",source_id:o.id,title:o.title,description:"Ordem de serviço concluída.",status:"Concluído",performed_at:o.scheduled_at||o.created_at,quantity:1,unit:"serviço",public_notes:"",sort_order:0})),
    ...standaloneTickets.map((t:any)=>({tenant_id:tenantId,client_id:clientId,source_type:"ticket",source_id:t.id,title:t.subject,description:"Atendimento concluído.",status:"Resolvido",performed_at:t.created_at,quantity:1,unit:"atendimento",public_notes:"",sort_order:0}))
   ].sort((x:any,y:any)=>new Date(x.performed_at||0).getTime()-new Date(y.performed_at||0).getTime()).map((x:any,i:number)=>({...x,sort_order:i}));
   const title=String(body.title||("Relatório de serviços - "+client.name)).trim();
   const summary=String(body.summary||(entries.length+" entrega(s) concluída(s) no período selecionado.")).trim();
   const snapshot={generated_at:new Date().toISOString(),sources:{projects:completedProjects.length,tasks:tasks.length,service_orders:completedOrders.length,tickets:standaloneTickets.length},source:"live_operational_data"};
   const {data:reportId,error:reportError}=await a.rpc("write_service_report_v1",{p_operation:"generate",p_tenant:tenantId,p_actor:ctx.user.id,p_report:null,p_payload:{client_id:clientId,title,period_start:periodStart,period_end:periodEnd,summary,snapshot,entries}});
   if(reportError)throw reportError;
   return json(await getReport(a,tenantId,reportId),201);
  }
  return json({error:"Rota não encontrada."},404);
 }catch(error){
  const e=error as {code?:string;message?:string};
  if(e.code==="PT404"||e.code==="PT409")return json({error:e.message},Number(e.code.slice(2)));
  if(e.code==="22P02"||e.code==="22007"||e.code==="22008")return json({error:"Identificador ou data inválida."},400);
  console.error("service-reports-api",error);return json({error:"Falha ao processar relatório."},500);}
});
