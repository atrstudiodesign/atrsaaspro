import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const base=Deno.env.get("SUPABASE_URL")||"";
const anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
const pathOf=(req:Request)=>{const u=new URL(req.url);return decodeURIComponent(u.searchParams.get("path")||u.pathname.replace(/^\/commercial-docs-api/,"")||"/")};

Deno.serve(async(req)=>{
  if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
  const auth=req.headers.get("Authorization")||"";
  if(!auth.startsWith("Bearer "))return json({error:"Não autenticado."},401);
  const client=createClient(base,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  try{
    const {data:userData,error:userError}=await client.auth.getUser();
    if(userError||!userData.user)return json({error:"Sessão inválida ou expirada."},401);
    const {data:tenantId,error:tenantError}=await client.rpc("current_tenant_id");
    if(tenantError||!tenantId)return json({error:"Empresa ativa não encontrada."},403);
    const path=pathOf(req), parts=path.split("/").filter(Boolean), root=parts[0]||"", id=parts[1]||"";
    const body=["POST","PUT","PATCH"].includes(req.method)?await req.json().catch(()=>({})):{};
    const allowed=async(permission:string)=>{const {data}=await client.rpc("tenant_has_permission",{target_tenant:tenantId,permission_key:permission});return data===true;};

    if(root==="proposals"){
      if(req.method==="GET"&&!id){if(!await allowed("crm.read"))return json({error:"Sem permissão para propostas."},403);const {data,error}=await client.from("proposals").select("*").eq("tenant_id",tenantId).order("created_at",{ascending:false});if(error)throw error;return json(data||[]);}
      if(req.method==="GET"&&id){if(!await allowed("crm.read"))return json({error:"Sem permissão para propostas."},403);const [{data:proposal,error:pe},{data:items,error:ie}]=await Promise.all([client.from("proposals").select("*").eq("tenant_id",tenantId).eq("id",id).single(),client.from("proposal_items").select("*").eq("tenant_id",tenantId).eq("proposal_id",id).order("sort_order")]);if(pe||ie)throw pe||ie;return json({proposal,items:items||[]});}
      if(req.method==="POST"&&!id){if(!await allowed("crm.write"))return json({error:"Sem permissão para criar propostas."},403);const {data,error}=await client.rpc("create_structured_proposal",{p_title:String(body.title||""),p_client_name:String(body.client_name||""),p_client_id:body.client_id||null,p_opportunity_id:body.opportunity_id||null,p_valid_until:body.valid_until||null,p_discount:Number(body.discount||0),p_notes:String(body.notes||""),p_terms:String(body.terms||""),p_items:Array.isArray(body.items)?body.items:[]});if(error)return json({error:error.message||"Não foi possível criar a proposta."},400);return json(data,201);}
      const approve=path.match(/^\/proposals\/([0-9a-f-]+)\/approve$/i);if(approve&&req.method==="POST"){if(!await allowed("crm.write"))return json({error:"Sem permissão para aprovar propostas."},403);const {data,error}=await client.rpc("approve_proposal",{p_proposal_id:approve[1]});if(error)return json({error:error.message||"Não foi possível aprovar a proposta."},400);return json(data);}
      if(req.method==="PUT"&&id){if(!await allowed("crm.write"))return json({error:"Sem permissão para editar propostas."},403);const changes:any={};for(const key of ["title","client_name","valid_until","discount","notes","terms","status"])if(body[key]!==undefined)changes[key]=body[key];const {data,error}=await client.from("proposals").update(changes).eq("tenant_id",tenantId).eq("id",id).select().single();if(error)throw error;return json(data);}
    }

    if(root==="service-orders"){
      if(req.method==="GET"&&!id){if(!await allowed("support.read"))return json({error:"Sem permissão para OS."},403);const {data,error}=await client.from("service_orders").select("*").eq("tenant_id",tenantId).order("created_at",{ascending:false});if(error)throw error;return json(data||[]);}
      if(req.method==="POST"&&!id){if(!await allowed("support.write"))return json({error:"Sem permissão para criar OS."},403);const payload={tenant_id:tenantId,client_id:body.client_id||null,ticket_id:body.ticket_id||null,project_id:body.project_id||null,title:String(body.title||"").trim(),client_name:String(body.client_name||"").trim(),status:body.status||"open",technician:String(body.technician||""),scheduled_at:body.scheduled_at||null,service_address:body.service_address||{},problem_reported:String(body.problem_reported||""),diagnosis:String(body.diagnosis||""),solution:String(body.solution||""),notes:String(body.notes||"")};if(!payload.title||!payload.client_name)return json({error:"Título e cliente são obrigatórios."},400);const {data,error}=await client.from("service_orders").insert(payload).select().single();if(error)throw error;return json(data,201);}
      if(req.method==="PUT"&&id){if(!await allowed("support.write"))return json({error:"Sem permissão para editar OS."},403);const changes:any={};for(const key of ["title","client_name","status","technician","scheduled_at","service_address","problem_reported","diagnosis","solution","notes"])if(body[key]!==undefined)changes[key]=body[key];const {data,error}=await client.from("service_orders").update(changes).eq("tenant_id",tenantId).eq("id",id).select().single();if(error)throw error;return json(data);}
    }

    return json({error:"Rota não encontrada."},404);
  }catch(e){return json({error:(e as Error).message||"Erro interno de documentos comerciais."},500);}
});
