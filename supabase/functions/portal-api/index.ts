import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { allowedPortalLinks } from "../_shared/portal-scope.mjs";
import { portalSummaryRows, publicProposalStatuses, publicContractStatuses, publicMeasurementStatuses } from "../_shared/portal-policy.mjs";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const base=Deno.env.get("SUPABASE_URL")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const admin=()=>createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const pathOf=(req:Request)=>{const u=new URL(req.url);return u.searchParams.get("path")||u.pathname.replace(/^\/portal-api/,"")||"/summary"};
async function authUser(req:Request){const token=(req.headers.get("Authorization")||"").match(/^Bearer (\S+)$/i)?.[1];if(!token)return null;const {data,error}=await admin().auth.getUser(token);return error?null:data.user;}
async function linksFor(userId:string){
 const a=admin();
 const [{data:links,error:linkError},{data:memberships,error:memberError}]=await Promise.all([
  a.from("client_user_links").select("tenant_id,client_id,permissions,clients(id,tenant_id,name)").eq("user_id",userId).eq("is_active",true),
  a.from("tenant_memberships").select("tenant_id").eq("user_id",userId).eq("is_active",true).eq("role","client")
 ]);
 if(linkError||memberError)throw linkError||memberError;
 return allowedPortalLinks(links||[],memberships||[]);
}
function selectLink(links:any[],tenantId?:string|null){if(!links.length)return null;return tenantId?links.find((x)=>x.tenant_id===tenantId)||null:links[0];}
function allowed(link:any,key:string){return link?.permissions?.[key]===true;}
function capabilities(link:any){
 const keys=["portal.projects.read","portal.tasks.read","portal.finance.read","portal.proposals.read","portal.proposals.approve","portal.tickets.read","portal.tickets.create","portal.service_orders.read","portal.service_orders.accept","portal.measurements.read","portal.production.read","portal.reports.read"];
 return {...Object.fromEntries(keys.map((key)=>[key,allowed(link,key)])),
  // Same commercial visibility policy already used by project-collaboration-api.
  "portal.contracts.read":allowed(link,"portal.proposals.read"),
  "portal.proposals.approve":allowed(link,"portal.proposals.read")&&allowed(link,"portal.proposals.approve"),
  "portal.service_orders.accept":allowed(link,"portal.service_orders.read")&&allowed(link,"portal.service_orders.accept")};
}
const emptyResult=()=>({data:[],error:null});
async function summary(link:any,allLinks:any[]){
 const a=admin(),tenantId=link.tenant_id,clientId=link.client_id,cap=capabilities(link);
 const [projects,tickets,finance,proposals,contracts,orders,measurements,reports]=await Promise.all([
  allowed(link,"portal.projects.read")?a.from("projects").select("id,tenant_id,client_id,name,status,start_date,end_date,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false}):Promise.resolve(emptyResult()),
  allowed(link,"portal.tickets.read")?a.from("tickets").select("id,tenant_id,client_id,subject,status,priority,technician,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false}):Promise.resolve(emptyResult()),
  allowed(link,"portal.finance.read")?a.from("finance").select("id,tenant_id,client_id,description,kind,amount,due_date,status,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).eq("kind","receber").order("created_at",{ascending:false}):Promise.resolve(emptyResult()),
  allowed(link,"portal.proposals.read")?a.from("proposals").select("id,tenant_id,client_id,number,title,document_kind,status,valid_until,subtotal,discount,total,currency,installments,scope,terms,payment_terms,approved_at,signed_at,accepted_at,archived_at,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).is("archived_at",null).in("status",publicProposalStatuses).order("created_at",{ascending:false}):Promise.resolve(emptyResult()),
  cap["portal.contracts.read"]?a.from("commercial_contracts").select("id,tenant_id,client_id,contract_number,title,status,total,effective_start,effective_end,signed_at,archived_at,source_snapshot").eq("tenant_id",tenantId).eq("client_id",clientId).is("archived_at",null).in("status",publicContractStatuses).order("created_at",{ascending:false}):Promise.resolve(emptyResult()),
  allowed(link,"portal.service_orders.read")?a.from("service_orders").select("id,tenant_id,client_id,number,title,status,technician,scheduled_at,problem_reported,accepted_at,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false}):Promise.resolve(emptyResult()),
  allowed(link,"portal.measurements.read")?a.from("project_measurements").select("id,tenant_id,client_id,number,status,reference_start,reference_end,amount,approved_at,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).in("status",publicMeasurementStatuses).order("created_at",{ascending:false}):Promise.resolve(emptyResult()),
  allowed(link,"portal.reports.read")?a.from("service_reports").select("id,tenant_id,client_id,report_number,title,period_start,period_end,status,summary,total_items,delivered_at,service_report_items(id,tenant_id,client_id,report_id,title,description,status,performed_at,quantity,unit,public_notes,sort_order)").eq("tenant_id",tenantId).eq("client_id",clientId).eq("status","delivered").order("delivered_at",{ascending:false}):Promise.resolve(emptyResult())
 ]);
 for(const r of [projects,tickets,finance,proposals,contracts,orders,measurements,reports])if(r.error)throw r.error;
 const proposalIds=(proposals.data||[]).filter((p:any)=>p.tenant_id===tenantId&&p.client_id===clientId&&!p.archived_at&&publicProposalStatuses.includes(p.status)).map((p:any)=>p.id);
 const proposalItems=proposalIds.length?await a.from("proposal_items").select("id,tenant_id,proposal_id,description,quantity,unit_price,total,sort_order").eq("tenant_id",tenantId).in("proposal_id",proposalIds).order("sort_order"):emptyResult();
 if(proposalItems.error)throw proposalItems.error;
 return {
  client:{id:link.client_id,tenant_id:tenantId,name:link.clients?.name||"Cliente"},tenant_id:tenantId,capabilities:cap,
  accounts:allLinks.map((x)=>({tenant_id:x.tenant_id,client_id:x.client_id,client_name:x.clients?.name||"Cliente",capabilities:capabilities(x)})),
  ...portalSummaryRows({tenantId,clientId,projects:projects.data,tickets:tickets.data,finance:finance.data,proposals:proposals.data,proposalItems:proposalItems.data,contracts:contracts.data,orders:orders.data,measurements:measurements.data,reports:reports.data,canApprove:cap["portal.proposals.approve"],canAccept:cap["portal.service_orders.accept"]})
 };
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
  const user=await authUser(req);if(!user)return json({error:"Sessão expirada."},401);
  const path=pathOf(req),url=new URL(req.url),links=await linksFor(user.id);
  const isSummary=(path==="/"||path==="/summary")&&req.method==="GET";
  if(!links.length){
   if(!isSummary)return json({error:"Vínculo do cliente não autorizado."},403);
   return json({client:null,accounts:[],projects:[],tickets:[],finance:[],proposals:[],contracts:[],service_orders:[],measurements:[],service_reports:[],capabilities:{},message:"Seu usuário ainda não foi vinculado a um cadastro de cliente."});
  }
  const requested=url.searchParams.get("tenant_id");
  if(requested&&!uuid.test(requested))return json({error:"Empresa inválida."},400);
  if(!isSummary&&!requested)return json({error:"Informe a empresa vinculada antes de realizar ações."},400);
  const link=selectLink(links,requested);
  if(!link)return json({error:"Este usuário não possui vínculo com a empresa solicitada."},403);
  const a=admin(),caps=capabilities(link);
  if(isSummary)return json(await summary(link,links));
  const approve=path.match(/^\/proposals\/([0-9a-f-]+)\/approve$/i);
  if(approve&&req.method==="POST"){
   if(!uuid.test(approve[1]))return json({error:"Proposta inválida."},400);
   if(!caps["portal.proposals.approve"])return json({error:"Seu acesso não permite aprovar propostas."},403);
   const {data,error}=await a.rpc("portal_approve_proposal_v1",{p_actor_id:user.id,p_tenant_id:link.tenant_id,p_client_id:link.client_id,p_proposal_id:approve[1].toLowerCase()});
   if(error){
    const status=({"PT403":403,"PT404":404,"PT409":409} as Record<string,number>)[error.code];
    if(status)return json({error:status===403?"Vínculo não autorizado.":status===404?"Proposta não encontrada para este cliente.":"Proposta indisponível ou vínculo precisa de revisão pela empresa."},status);
    throw error;
   }
   if(data?.ok!==true||data?.proposal_id!==approve[1].toLowerCase()||data?.status!=="approved")throw new Error("Recibo de aprovação inválido.");
   return json({ok:true,proposal_id:data.proposal_id,status:"approved",approved_at:data.approved_at??null,already_approved:data.already_approved===true});
  }
  if(path==="/tickets"&&req.method==="POST"){
   if(!allowed(link,"portal.tickets.create"))return json({error:"Seu acesso não permite abrir chamados."},403);
   const b=await req.json();const subject=String(b.subject||"").trim(),description=String(b.description||"").trim(),priority=["baixa","media","alta","critica"].includes(String(b.priority))?String(b.priority):"media";
   if(!subject||subject.length>180||!description||description.length>4000)return json({error:"Informe assunto (até 180 caracteres) e descrição (até 4.000)."},400);
   const {data,error}=await a.from("tickets").insert({tenant_id:link.tenant_id,client_id:link.client_id,client:link.clients?.name||"Cliente",subject,description,priority,status:"aberto",sla_hours:24,technician:""}).select("id,subject,status,priority,created_at").single();
   if(error)throw error;
   await a.from("audit_logs").insert({tenant_id:link.tenant_id,actor_id:user.id,action:"portal.ticket.create",entity_type:"ticket",entity_id:data.id,metadata:{client_id:link.client_id}});
   return json(data,201);
  }
  const acceptOrder=path.match(/^\/service-orders\/([0-9a-f-]+)\/accept$/i);
  if(acceptOrder&&req.method==="POST"){
   if(!uuid.test(acceptOrder[1]))return json({error:"OS inválida."},400);
   if(!caps["portal.service_orders.accept"])return json({error:"Seu acesso não permite aceitar ordens de serviço."},403);
   const b=await req.json(),signer=String(b.signer_name||"").trim();
   if(!signer||signer.length>180)return json({error:"Informe o nome de quem está aceitando a OS."},400);
   const scope={id:acceptOrder[1],tenant_id:link.tenant_id,client_id:link.client_id};
   const {data:order,error:orderError}=await a.from("service_orders").select("id,status,accepted_at").match(scope).maybeSingle();
   if(orderError)throw orderError;
   if(!order)return json({error:"OS não encontrada para este cliente."},404);
   if(order.accepted_at)return json({ok:true,already_accepted:true,accepted_at:order.accepted_at});
   if(order.status!=="done")return json({error:"A entrega da OS ainda não foi concluída."},409);
   const signedAt=new Date().toISOString(),signature={signed_by:signer,signed_at:signedAt,user_id:user.id,source:"client_portal"};
   const {data:updated,error}=await a.from("service_orders").update({signature,accepted_by_name:signer,accepted_by_user_id:user.id,accepted_at:signedAt,acceptance_source:"client_portal"}).match(scope).eq("status","done").is("accepted_at",null).select("id,accepted_at").maybeSingle();
   if(error)throw error;
   if(!updated)return json({error:"A OS foi atualizada. Recarregue e confira o aceite."},409);
   await a.from("audit_logs").insert({tenant_id:link.tenant_id,actor_id:user.id,action:"portal.service_order.accept",entity_type:"service_order",entity_id:order.id,metadata:{client_id:link.client_id,signer,accepted_at:signedAt,source:"client_portal"}});
   return json({ok:true,accepted_at:updated.accepted_at});
  }
  return json({error:"Rota não encontrada."},404);
 }catch(e){console.error("portal-api",e);return json({error:"Não foi possível carregar a área do cliente."},500);}
});
