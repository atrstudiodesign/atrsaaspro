import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const clean=(body:Record<string,unknown>,protectedKeys=["tenant_id","id","created_at"])=>Object.fromEntries(Object.entries(body||{}).filter(([k])=>!protectedKeys.includes(k)));
const base=Deno.env.get("SUPABASE_URL")||"";
const anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"";
const serviceRole=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const entityNames:Record<string,string>={projects:"project",tasks:"task",finance:"finance",products:"product",tickets:"ticket",purchases:"purchase",equipments:"equipment",rentals:"rental",automations:"automation"};

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Não autenticado"},401);
 const url=new URL(req.url);const path=decodeURIComponent(url.searchParams.get("path")||"/");
 try{
  const supabase=createClient(base,anonKey,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:authData,error:authError}=await supabase.auth.getUser();if(authError||!authData.user)return json({error:"Sessão inválida ou expirada"},401);
  const {data:profile,error:profileError}=await supabase.from("profiles").select("name,email,role").eq("id",authData.user.id).single();if(profileError||!profile)return json({error:"Perfil do usuário não encontrado"},403);
  const {data:tid,error:tenantError}=await supabase.rpc("current_tenant_id");if(tenantError||!tid)return json({error:"Empresa ativa do usuário não encontrada"},403);
  const body=["POST","PUT","PATCH"].includes(req.method)?await req.json().catch(()=>({})):{};
  const hasPermission=async(key:string)=>{const {data,error}=await supabase.rpc("tenant_has_permission",{target_tenant:tid,permission_key:key});return !error&&data===true;};
  const requirePermission=async(key:string)=>await hasPermission(key)?null:json({error:"Você não tem permissão para esta operação."},403);
  const fire=async(event:string,entityType:string,entityId:string|null,input:any)=>{
   try{
    await fetch(`${base}/functions/v1/workflow-api/dispatch`,{method:"POST",headers:{Authorization:`Bearer ${serviceRole}`,"Content-Type":"application/json"},body:JSON.stringify({tenant_id:tid,event,entity_type:entityType,entity_id:entityId,input:{...(input||{}),entity_type:entityType,entity_id:entityId,event,actor_id:authData.user.id}})});
   }catch(_){/* a operação principal não deve falhar por uma automação externa */}
  };
  const crud:Record<string,string>={projects:"projects",tasks:"tasks",finance:"finance",products:"products",tickets:"tickets",purchases:"purchases",equipments:"equipments",rentals:"rentals",automations:"automations"};
  const modules:Record<string,string>={projects:"projects",tasks:"tasks",finance:"finance",products:"inventory",tickets:"support",purchases:"purchases",equipments:"rentals",rentals:"rentals",automations:"automation"};

  if(path==="/gantt"&&req.method==="GET"){
   const denied=(await requirePermission("projects.read"))||(await requirePermission("tasks.read"));if(denied)return denied;
   const [{data:projects,error:pe},{data:tasks,error:te}]=await Promise.all([supabase.from("projects").select("*").eq("tenant_id",tid).order("created_at",{ascending:false}),supabase.from("tasks").select("*").eq("tenant_id",tid).order("created_at",{ascending:false})]);if(pe||te)return json({error:"Não foi possível carregar o Gantt."},400);return json({projects:projects||[],tasks:tasks||[]});
  }

  if(path==="/stock/moves"&&req.method==="GET"){const denied=await requirePermission("inventory.read");if(denied)return denied;const {data,error}=await supabase.from("stock_moves").select("*").eq("tenant_id",tid).order("created_at",{ascending:false});if(error)return json({error:"Não foi possível carregar os movimentos."},400);return json(data||[]);}
  if(path==="/stock/moves"&&req.method==="POST"){
   const denied=await requirePermission("inventory.write");if(denied)return denied;
   const quantity=Number(body?.quantity||0);if(!body?.product_id||quantity<=0)return json({error:"Produto e quantidade são obrigatórios."},400);
   const kind=String(body.kind||"saida");
   const {data,error}=await supabase.rpc("record_stock_move",{p_product_id:body.product_id,p_kind:kind,p_quantity:quantity,p_project_id:body.project_id||null,p_note:String(body.note||"")});if(error)return json({error:error.message||"Não foi possível registrar o movimento."},400);
   await fire("stock.move_created","stock_move",data?.id||null,{...(data||{}),kind,quantity,product_id:body.product_id,project_id:body.project_id||null,note:body.note||""});
   if(kind==="aplicacao")await fire("stock.applied","stock_move",data?.id||null,{...(data||{}),kind,quantity,product_id:body.product_id,project_id:body.project_id||null,note:body.note||""});
   return json(data,201);
  }

  const purchaseReceive=path.match(/^\/purchases\/([0-9a-f-]+)\/receive$/i);
  if(purchaseReceive&&req.method==="POST"){
   const denied=await requirePermission("purchases.write");if(denied)return denied;
   const {data,error}=await supabase.rpc("receive_purchase",{p_purchase_id:purchaseReceive[1]});if(error)return json({error:error.message||"Não foi possível receber a compra."},400);
   await fire("purchase.received","purchase",purchaseReceive[1],data||{});
   return json(data);
  }

  const rentalReturn=path.match(/^\/rentals\/([0-9a-f-]+)\/return$/i);
  if(rentalReturn&&req.method==="POST"){
   const denied=await requirePermission("rentals.write");if(denied)return denied;
   const {data,error}=await supabase.rpc("return_rental",{p_rental_id:rentalReturn[1]});if(error)return json({error:error.message||"Não foi possível devolver a locação."},400);
   await fire("rental.returned","rental",rentalReturn[1],data||{});
   return json(data);
  }

  if(path==="/settings/company"&&req.method==="PUT"){
   const {data:canManage,error:manageError}=await supabase.rpc("can_manage_tenant",{target_tenant:tid});if(manageError||canManage!==true)return json({error:"Apenas administradores podem alterar os dados da empresa."},403);
   const name=String(body?.name||"").trim();if(!name)return json({error:"Informe o nome da empresa."},400);
   const {error}=await supabase.from("tenants").update({name}).eq("id",tid);if(error)return json({error:"Não foi possível atualizar a empresa."},400);
   return json({id:authData.user.id,tenant_id:tid,tenant_name:name,name:profile.name,email:profile.email,role:profile.role});
  }

  const parts=path.split("/").filter(Boolean);const resource=parts[0];const table=crud[resource];if(!table)return json({error:"Rota não encontrada"},404);const id=parts[1]||"";
  const permission=`${modules[resource]}.${req.method==="GET"?"read":"write"}`;const denied=await requirePermission(permission);if(denied)return denied;
  const entity=entityNames[resource]||resource;

  if(!id&&req.method==="GET"){
   const {data,error}=await supabase.from(table).select("*").eq("tenant_id",tid).order("created_at",{ascending:false});if(error)return json({error:"Não foi possível carregar os dados."},400);return json(data||[]);
  }

  if(!id&&req.method==="POST"){
   const payload:Record<string,unknown>={...clean(body as Record<string,unknown>),tenant_id:tid};
   for(const key of ["project_id","product_id","opportunity_id","client_id"])if(key in payload&&!payload[key])payload[key]=null;
   for(const key of ["start_date","end_date","due_date","expected_close"])if(key in payload&&!payload[key])payload[key]=null;
   if(resource==="rentals"){
    const {data:equipment}=await supabase.from("equipments").select("status").eq("id",payload.equipment_id).eq("tenant_id",tid).single();if(!equipment||equipment.status!=="disponivel")return json({error:"Equipamento indisponível."},400);
   }
   const {data,error}=await supabase.from(table).insert(payload).select("*").single();if(error)return json({error:error.message||"Não foi possível criar o registro."},400);
   if(resource==="rentals"){
    const {error:eqError}=await supabase.from("equipments").update({status:"locado"}).eq("id",payload.equipment_id).eq("tenant_id",tid);
    if(eqError){await supabase.from("rentals").delete().eq("id",data.id).eq("tenant_id",tid);return json({error:"Não foi possível reservar o equipamento."},400);}
   }
   await fire(`${entity}.created`,entity,data.id,data);
   return json(data,201);
  }

  if(id&&req.method==="PUT"){
   const changes=clean(body as Record<string,unknown>);
   for(const key of ["project_id","product_id","client_id"])if(key in changes&&!changes[key])changes[key]=null;
   for(const key of ["start_date","end_date","due_date"])if(key in changes&&!changes[key])changes[key]=null;
   const {data,error}=await supabase.from(table).update(changes).eq("id",id).eq("tenant_id",tid).select("*").single();if(error)return json({error:error.message||"Não foi possível atualizar o registro."},400);
   await fire(Object.prototype.hasOwnProperty.call(changes,"status")?`${entity}.status_changed`:`${entity}.updated`,entity,data.id,data);
   return json(data);
  }

  if(id&&req.method==="DELETE"){
   if(resource==="rentals"){
    const {data:rental}=await supabase.from("rentals").select("status").eq("id",id).eq("tenant_id",tid).maybeSingle();if(rental&&rental.status!=="devolvido")return json({error:"Devolva a locação antes de excluí-la para preservar o estado do equipamento."},400);
   }
   const {data:before}=await supabase.from(table).select("*").eq("id",id).eq("tenant_id",tid).maybeSingle();
   const {error}=await supabase.from(table).delete().eq("id",id).eq("tenant_id",tid);if(error)return json({error:error.message||"Não foi possível remover o registro."},400);
   await fire(`${entity}.deleted`,entity,id,before||{});
   return json({ok:true});
  }

  return json({error:"Rota não encontrada"},404);
 }catch(e){return json({error:(e as Error).message||"Não foi possível concluir a operação."},500);}
});
