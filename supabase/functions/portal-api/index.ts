import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
 if(req.method!=="GET") return json({error:"Método não permitido."},405);
 try{
  const auth=req.headers.get("Authorization")||""; const token=auth.startsWith("Bearer ")?auth.slice(7):"";
  if(!token) return json({error:"Sessão não encontrada."},401);
  const url=Deno.env.get("SUPABASE_URL")||""; const service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
  const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:ud,error:ue}=await admin.auth.getUser(token); if(ue||!ud.user) return json({error:"Sessão expirada."},401);
  const {data:links,error:le}=await admin.from("client_user_links").select("tenant_id,client_id,clients(id,name,legal_name,email,phone,whatsapp,tax_id)").eq("user_id",ud.user.id).eq("is_active",true);
  if(le) throw le;
  if(!links?.length) return json({client:null,projects:[],tickets:[],finance:[],proposals:[],service_orders:[],message:"Seu usuário ainda não foi vinculado a um cadastro de cliente."});
  const selected=links[0]; const tenantId=selected.tenant_id; const clientId=selected.client_id;
  const [projects,tickets,finance,proposals,orders]=await Promise.all([
    admin.from("projects").select("id,name,status,budget,start_date,end_date,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false}),
    admin.from("tickets").select("id,subject,status,priority,technician,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false}),
    admin.from("finance").select("id,description,kind,amount,due_date,status,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false}),
    admin.from("proposals").select("id,number,title,status,valid_until,total,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false}),
    admin.from("service_orders").select("id,number,title,status,technician,scheduled_at,created_at").eq("tenant_id",tenantId).eq("client_id",clientId).order("created_at",{ascending:false})
  ]);
  for(const result of [projects,tickets,finance,proposals,orders]) if(result.error) throw result.error;
  return json({client:selected.clients,projects:projects.data||[],tickets:tickets.data||[],finance:finance.data||[],proposals:proposals.data||[],service_orders:orders.data||[]});
 }catch(e){return json({error:(e as Error).message||"Erro interno."},500);}
});