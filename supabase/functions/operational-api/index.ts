import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET, POST, PUT, DELETE, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const clean=(body:Record<string,unknown>,protectedKeys=["tenant_id","id","created_at"])=>Object.fromEntries(Object.entries(body||{}).filter(([k])=>!protectedKeys.includes(k)));
const base=Deno.env.get("SUPABASE_URL")||"",anonKey=Deno.env.get("SUPABASE_ANON_KEY")||"",serviceRole=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const entityNames:Record<string,string>={projects:"project",tasks:"task",finance:"finance",products:"product",tickets:"ticket",purchases:"purchase",equipments:"equipment",rentals:"rental",automations:"automation",measurements:"measurement","measurement-items":"measurement_item",hosting:"hosting","software-products":"software_product","software-sales":"software_sale"};
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Não autenticado"},401);
 const url=new URL(req.url),path=decodeURIComponent(url.searchParams.get("path")||"/");
 try{
  const supabase=createClient(base,anonKey,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const {data:authData,error:authError}=await supabase.auth.getUser();if(authError||!authData.user)return json({error:"Sessão inválida ou expirada"},401);
  const {data:profile,error:profileError}=await supabase.from("profiles").select("name,email,role").eq("id",authData.user.id).single();if(profileError||!profile)return json({error:"Perfil do usuário não encontrado"},403);
  const {data:tid,error:tenantError}=await supabase.rpc("current_tenant_id");if(tenantError||!tid)return json({error:"Empresa ativa do usuário não encontrada"},403);
  const body=["POST","PUT","PATCH"].includes(req.method)?await req.json().catch(()=>({})):{};
  const hasPermission=async(key:string)=>{const {data,error}=await supabase.rpc("tenant_has_permission",{target_tenant:tid,permission_key:key});return !error&&data===true;};
  const requirePermission=async(key:string)=>await hasPermission(key)?null:json({error:"Você não tem permissão para esta operação."},403);
  const fire=async(event:string,entityType:string,entityId:string|null,input:any)=>{try{await fetch(`${base}/functions/v1/workflow-api/dispatch`,{method:"POST",headers:{Authorization:`Bearer ${serviceRole}`,"Content-Type":"application/json"},body:JSON.stringify({tenant_id:tid,event,entity_type:entityType,entity_id:entityId,input:{...(input||{}),entity_type:entityType,entity_id:entityId,event,actor_id:authData.user.id}})});}catch(_){}};
  const crud:Record<string,string>={projects:"projects",tasks:"tasks",finance:"finance",products:"products",tickets:"tickets",purchases:"purchases",equipments:"equipments",rentals:"rentals",automations:"automations",measurements:"project_measurements","measurement-items":"measurement_items",hosting:"hosting_services","vercel-inventory":"vercel_project_inventory","software-products":"software_products","software-sales":"software_sales"};
  const modules:Record<string,string>={projects:"projects",tasks:"tasks",finance:"finance",products:"inventory",tickets:"support",purchases:"purchases",equipments:"rentals",rentals:"rentals",automations:"automation",measurements:"projects","measurement-items":"projects",hosting:"finance","vercel-inventory":"finance","software-products":"finance","software-sales":"finance"};

  if(path==="/shop-locations"||path.startsWith("/shop-locations/")){
    const denied=(await requirePermission("services.read"))||
      (req.method!=="GET"?await requirePermission("services.write"):null);
    if(denied)return denied;
    const fields="id,name,slug,kind,city,region,seo_title,seo_description,seo_intro,google_review_url,active,featured,sort_order,updated_at";
    const table=()=>supabase.from("shop_service_areas");
    const invalid=()=>json({error:"Confira os dados do local."},422);
    const failed=(code:string)=>["22007","22008","23514","23502","22001"].includes(code)?invalid():
      code==="23505"?json({error:"O identificador já está em uso. Atualize a lista."},409):
      code==="42501"?json({error:"Operação não permitida."},403):json({error:"Não foi possível confirmar os locais."},503);
    if(path==="/shop-locations"&&req.method==="GET"){
      const offset=Number(url.searchParams.get("offset")||0);
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return invalid();
      const {data,error}=await table().select(fields).eq("tenant_id",tid)
        .order("sort_order").order("name").order("id").range(offset,offset+50);
      return error?failed(error.code):json({entries:(data||[]).slice(0,50),more:(data||[]).length>50,reviewLinks:true});
    }
    const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    const id=path.slice("/shop-locations/".length);
    const create=path==="/shop-locations"&&req.method==="POST";
    if(!create&&!(uuid.test(id)&&req.method==="PUT"))return json({error:"Operação indisponível."},404);
    const limits={name:160,slug:160,kind:16,city:100,region:100,seo_title:160,seo_description:320,seo_intro:2000};
    const values:Record<string,string>={};
    for(const [key,max] of Object.entries(limits)){
      if(typeof body?.[key]!=="string"||body[key].trim().length>max)return invalid();
      values[key]=body[key].trim();
    }
    if(Object.hasOwn(body,"google_review_url")){
      if(typeof body.google_review_url!=="string")return invalid();
      const review=body.google_review_url.trim();
      if(review&&!/^https:\/\/(?:g\.page\/r\/[A-Za-z0-9_-]{4,128}\/review|search\.google\.com\/local\/writereview\?placeid=[A-Za-z0-9_-]{4,255})$/.test(review))return invalid();
      values.google_review_url=review;
    }
    if(!values.name||!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(values.slug)||!["city","neighborhood","region","state"].includes(values.kind)||
      typeof body.active!=="boolean"||typeof body.featured!=="boolean"||
      !Number.isInteger(body.sort_order)||body.sort_order<0||body.sort_order>9999)return invalid();
    const payload={...values,active:body.active,featured:body.featured,sort_order:body.sort_order};
    if(create){
      if(typeof body.id!=="string"||!uuid.test(body.id))return invalid();
      const {data,error}=await table().insert({...payload,id:body.id,tenant_id:tid}).select(fields).single();
      return error?failed(error.code):json(data,201);
    }
    const version=typeof body?.updated_at==="string"?body.updated_at:"";
    if(!version||version.length>50||!Number.isFinite(Date.parse(version)))return invalid();
    const {data,error}=await table().update(payload).eq("tenant_id",tid).eq("id",id).eq("updated_at",version).select(fields).maybeSingle();
    return error?failed(error.code):data?json(data):json({error:"O local mudou ou não está disponível. Atualize a lista."},409);
  }

  if(path==="/shop-portfolio"||path.startsWith("/shop-portfolio/")){
    const denied=(await requirePermission("clients.read"))||(await requirePermission("services.read"))||
      (req.method!=="GET"?await requirePermission("clients.write"):null);
    if(denied)return denied;
    const fields="id,name,services,domain,logo_url,city,region,country,featured,active,sort_order,notes,updated_at";
    const table=()=>supabase.from("shop_site_portfolio");
    const invalid=()=>json({error:"Confira os dados do portfólio."},422);
    const failed=(code:string)=>["22007","22008","23514","23502","22001"].includes(code)?invalid():
      code==="23505"?json({error:"Já existe uma ficha com esse identificador. Atualize a lista."},409):
      code==="42501"?json({error:"Operação não permitida."},403):json({error:"Não foi possível confirmar o portfólio."},503);
    if(path==="/shop-portfolio"&&req.method==="GET"){
      const params=url.searchParams;
      const offset=Number(params.get("offset")||0);
      if(!Number.isSafeInteger(offset)||offset<0||offset>100000)return invalid();
      const {data,error}=await table().select(fields).eq("tenant_id",tid)
        .order("sort_order",{ascending:true}).order("name").order("id").range(offset,offset+50);
      return error?failed(error.code):json({entries:(data||[]).slice(0,50),more:(data||[]).length>50});
    }
    const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    const id=path.slice("/shop-portfolio/".length);
    const create=path==="/shop-portfolio"&&req.method==="POST";
    const edit=uuid.test(id)&&req.method==="PUT";
    if(!create&&!edit)return json({error:"Operação indisponível."},404);
    const asText=(key:string,max:number)=>typeof body?.[key]==="string"&&body[key].trim().length<=max?body[key].trim():null;
    const name=asText("name",160), services=asText("services",400), domain=asText("domain",253);
    const logo=asText("logo_url",500),city=asText("city",100),region=asText("region",100);
    const country=asText("country",2),notes=asText("notes",2000);
    if(!name||[services,domain,logo,city,region,country,notes].some(x=>x===null)||
      !/^[A-Z]{2}$/.test(country||"")||typeof body?.active!=="boolean"||typeof body?.featured!=="boolean"||
      !Number.isInteger(body?.sort_order)||body.sort_order<0||body.sort_order>9999)return invalid();
    if(domain&&!/^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i.test(domain))return invalid();
    if(logo){
      try {const parsed=new URL(logo);if(parsed.protocol!=="https:"||parsed.username||parsed.password||parsed.search||parsed.hash||parsed.port)return invalid();}
      catch{return invalid();}
    }
    const payload={name,services,domain:domain?.toLowerCase()||null,logo_url:logo||null,city:city||null,region:region||null,country,
      active:body.active,featured:body.featured,sort_order:body.sort_order,notes:notes||null};
    if(create){
      if(typeof body.id!=="string"||!uuid.test(body.id))return invalid();
      const {data,error}=await table().insert({...payload,id:body.id,tenant_id:tid}).select(fields).single();
      return error?failed(error.code):json(data,201);
    }
    const version=typeof body?.updated_at==="string"?body.updated_at:"";
    if(!version||version.length>50||!Number.isFinite(Date.parse(version)))return invalid();
    const {data,error}=await table().update(payload).eq("tenant_id",tid).eq("id",id).eq("updated_at",version).select(fields).maybeSingle();
    return error?failed(error.code):data?json(data):json({error:"A ficha não está disponível nesta versão. Atualize a lista."},409);
  }

  if(path==="/shop-site-demands"||path.startsWith("/shop-site-demands/")){
    const denied=(await requirePermission("services.read"))||(await requirePermission("crm.read"))||
      (req.method!=="GET"?await requirePermission("crm.write"):null);
    if(denied)return denied;
    const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    const fields="id,contact_name,contact_email,contact_phone,service_name,description,urgency,status,revision,created_at,updated_at,budget_minor,desired_deadline,intake_origin";
    const fromError=(code:string)=>code==="42501"?json({error:"Operação não permitida."},403):
      code==="P0002"?json({error:"Demanda não encontrada."},404):
      ["40001","23505"].includes(code)?json({error:"A demanda mudou. Atualize a fila."},409):
      ["22023","23514","23502"].includes(code)?json({error:"Confira os campos da demanda."},422):
      json({error:"Não foi possível confirmar a operação de demandas."},503);
    if(path==="/shop-site-demands"&&req.method==="GET"){
      const {data,error}=await supabase.from("shop_site_demands").select(fields).eq("tenant_id",tid)
        .order("created_at",{ascending:false}).order("id").limit(201);
      if(error)return fromError(error.code);
      return json({demands:(data||[]).slice(0,200),has_more:(data||[]).length>200});
    }
    if(path==="/shop-site-demands"&&req.method==="POST"){
      const str=(key:string,max:number)=>typeof body?.[key]==="string"&&body[key].length<=max;
      if(typeof body?.id!=="string"||!uuid.test(body.id)||!str("name",160)||!body.name.trim()
        ||!str("service",200)||!body.service.trim()||!str("email",254)||!str("phone",40)||!str("description",4000)
        ||!["low","normal","high"].includes(body.urgency))return json({error:"Confira os campos da demanda."},422);
      const budget=body.budget_minor??null, deadline=body.desired_deadline??null, origin=body.intake_origin??null;
      const dateOk=deadline===null||(typeof deadline==="string"&&/^(19|20|21)\d\d-\d\d-\d\d$/.test(deadline)
        &&Number.isFinite(Date.parse(deadline+"T12:00:00Z"))&&new Date(deadline+"T12:00:00Z").toISOString().slice(0,10)===deadline);
      if((budget!==null&&(!Number.isSafeInteger(budget)||budget<0||budget>99999999999))||!dateOk||
        (origin!==null&&!["site","email","whatsapp","phone","other"].includes(origin)))
        return json({error:"Confira o orçamento estimado, o prazo e a origem."},422);
      const {data,error}=await supabase.rpc("shop_register_site_demand_details",{p_id:body.id,p_name:body.name,p_email:body.email,
        p_phone:body.phone,p_service:body.service,p_description:body.description,p_urgency:body.urgency,
        p_budget:budget,p_deadline:deadline,p_origin:origin});
      return error?fromError(error.code):json({id:data},201);
    }
    const match=path.match(/^\/shop-site-demands\/([^/]+)$/);
    if(!match||!uuid.test(match[1]))return json({error:"Operação indisponível."},404);
    if(req.method==="GET"){
      const {data,error}=await supabase.from("shop_site_demand_events").select("revision,previous_status,status,note,created_at")
        .eq("tenant_id",tid).eq("demand_id",match[1]).order("revision",{ascending:false}).limit(101);
      if(error)return fromError(error.code);
      if(!data?.length)return json({error:"Demanda não encontrada."},404);
      return json({events:data.slice(0,100),has_more:data.length>100});
    }
    if(req.method==="PUT"){
      if(!Number.isInteger(body?.revision)||body.revision<0||typeof body?.note!=="string"||body.note.length>2000||
        !(body.status===null||["new","review","quoted","approved","working","done","lost"].includes(body.status)))
        return json({error:"Confira a nova etapa e a observação."},422);
      const {data,error}=await supabase.rpc("shop_record_site_demand_event",{p_id:match[1],p_revision:body.revision,p_status:body.status,p_note:body.note});
      return error?fromError(error.code):json({revision:data});
    }
    return json({error:"Operação indisponível."},404);
  }
  if(path==="/shop-catalog"&&req.method==="GET"){
    const denied=await requirePermission("services.read");if(denied)return denied;
    const {data,error}=await supabase.from("shop_catalog_selections").select("service_id").eq("tenant_id",tid);
    if(error)return json({error:"Não foi possível consultar a seleção da loja."},503);
    return json({service_ids:(data||[]).map((row:{service_id:string})=>row.service_id)});
  }
  if(path==="/shop-orders"||path==="/shop-orders/options"||path.startsWith("/shop-orders/")){
    const denied=(await requirePermission("clients.read"))||(await requirePermission("services.read"))||
      (req.method!=="GET"||path==="/shop-orders/options"?await requirePermission("services.write"):null);
    if(denied)return denied;
    const uuid=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
    if(path==="/shop-orders"&&req.method==="GET"){
      const {data,error}=await supabase.from("shop_order_drafts")
        .select("id,client_id,created_at,onboarding_contact,onboarding_brief,onboarding_scope,clients(name),shop_order_draft_items(service_id,service_name,quantity)")
        .eq("tenant_id",tid).eq("clients.tenant_id",tid).order("created_at",{ascending:false}).limit(50);
      if(error)return json({error:"Não foi possível carregar os rascunhos da loja."},503);
      return json({orders:data||[]});
    }
    if(path==="/shop-orders/options"&&req.method==="GET"){
      const [clients,offers]=await Promise.all([
        supabase.from("clients").select("id,name").eq("tenant_id",tid).order("name").limit(250),
        supabase.from("shop_catalog_selections").select("service_catalog!inner(id,name)").eq("tenant_id",tid).eq("service_catalog.active",true)
          .or(`tenant_id.eq.${tid},tenant_id.is.null`,{referencedTable:"service_catalog"}).limit(500),
      ]);
      if(clients.error||offers.error)return json({error:"Não foi possível confirmar clientes e ofertas da empresa."},503);
      return json({clients:clients.data||[],offers:(offers.data||[]).map((entry:{service_catalog:unknown})=>entry.service_catalog)});
    }
    if(path==="/shop-orders"&&req.method==="POST"){
      const items=body?.items;
      if(!body||Object.keys(body).length!==3||!uuid.test(body.id||"")||!uuid.test(body.client_id||"")||
        !Array.isArray(items)||items.length<1||items.length>20||
        items.some((item:any)=>!item||Object.keys(item).length!==2||!uuid.test(item.service_id||"")||!Number.isInteger(item.quantity)||item.quantity<1||item.quantity>99)||
        new Set(items.map((item:{service_id:string})=>item.service_id.toLowerCase())).size!==items.length){
        return json({error:"Escolha o cliente e até 20 ofertas distintas, com quantidade entre 1 e 99."},400);
      }
      const {data,error}=await supabase.rpc("shop_create_order_draft",{p_id:body.id,p_client:body.client_id,p_items:items});
      if(error){
        if(error.code==="42501")return json({error:"Cliente ou operação não disponível nesta empresa."},403);
        if(error.code==="23505")return json({error:"Esse rascunho já existe com outros dados. Atualize a lista."},409);
        if(error.code==="22023")return json({error:"Confira se todas as ofertas continuam ativas na seleção da loja."},422);
        return json({error:"Não foi possível confirmar o rascunho."},503);
      }
      return json({id:data},201);
    }
    const intake=path.match(/^\/shop-orders\/([^/]+)\/onboarding$/);
    if(intake&&uuid.test(intake[1])&&req.method==="PUT"){
      if(!body||Object.keys(body).length!==2||!["contact","brief","scope"].includes(body.step)||typeof body.checked!=="boolean"){
        return json({error:"Etapa de preparação inválida."},400);
      }
      const {data,error}=await supabase.from("shop_order_drafts").update({[`onboarding_${body.step}`]:body.checked})
        .eq("tenant_id",tid).eq("id",intake[1]).select("id,onboarding_contact,onboarding_brief,onboarding_scope").maybeSingle();
      if(error)return json({error:"Não foi possível salvar a preparação."},503);
      if(!data)return json({error:"Rascunho não encontrado nesta empresa."},404);
      return json(data);
    }
    return json({error:"Operação não disponível para pedidos da loja."},404);
  }
  const shopSelection=path.match(/^\/shop-catalog\/([a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12})$/i);
  if(shopSelection&&req.method==="PUT"){
    const denied=(await requirePermission("services.read"))||(await requirePermission("services.write"));if(denied)return denied;
    if(typeof body?.listed!=="boolean"||Object.keys(body).length!==1)return json({error:"Informe somente se o serviço deve integrar a seleção."},400);
    const serviceId=shopSelection[1].toLowerCase();
    if(body.listed){
      const {data:service,error:lookupError}=await supabase.from("service_catalog").select("id").eq("id",serviceId).or(`tenant_id.eq.${tid},tenant_id.is.null`).eq("active",true).maybeSingle();
      if(lookupError)return json({error:"Não foi possível confirmar se o serviço está disponível."},503);
      if(!service)return json({error:"Serviço ativo não encontrado nesta empresa."},404);
      const {error}=await supabase.from("shop_catalog_selections").upsert({tenant_id:tid,service_id:serviceId},{onConflict:"tenant_id,service_id",ignoreDuplicates:true});
      if(error)return json({error:"Não foi possível incluir o serviço na seleção da loja."},409);
    }else{
      const {error}=await supabase.from("shop_catalog_selections").delete().eq("tenant_id",tid).eq("service_id",serviceId);
      if(error)return json({error:"Não foi possível retirar a oferta da seleção."},409);
    }
    return json({id:serviceId,listed:body.listed});
  }

  const vercelApproval=path.match(/^\/vercel-inventory\/([0-9a-f-]+)\/authorization$/);
  if(vercelApproval&&req.method==="POST"){
    const {data:operator,error:operatorError}=await supabase.from("profiles").select("is_super_admin,email").eq("id",authData.user.id).single();
    if(operatorError||operator?.is_super_admin!==true||String(operator.email||"").trim().toLowerCase()!=="tramposshop@gmail.com")return json({error:"Acesso restrito ao Super Admin autorizado."},403);
    const admin=createClient(base,serviceRole,{auth:{persistSession:false,autoRefreshToken:false}});
    const {data:project,error:lookupError}=await admin.from("vercel_project_inventory").select("id,tenant_id,project_name,vercel_project_id,client_id,assignment_status,suspension_allowed").eq("id",vercelApproval[1]).eq("tenant_id",tid).maybeSingle();
    if(lookupError||!project)return json({error:"Projeto não encontrado."},404);
    if(!project.client_id||project.assignment_status!=="client_exclusive")return json({error:"Somente projetos exclusivos vinculados a clientes podem receber autorização."},403);
    const {data:client}=await admin.from("clients").select("id").eq("id",project.client_id).eq("tenant_id",tid).maybeSingle();
    if(!client)return json({error:"Vínculo com cliente inválido."},403);
    const allowed=body.enabled===true;
    if(body.enabled!==true&&body.enabled!==false)return json({error:"Estado de autorização inválido."},400);
    if(body.confirm_project_name!==project.project_name)return json({error:"Digite exatamente o nome do projeto."},400);
    const auditBase={tenant_id:tid,actor_id:authData.user.id,entity_type:"vercel_project",entity_id:project.id};
    const {error:auditError}=await admin.from("audit_logs").insert({...auditBase,action:allowed?"vercel.authorization.requested":"vercel.authorization.revoke_requested",metadata:{vercel_project_id:project.vercel_project_id,client_id:project.client_id,previous_allowed:project.suspension_allowed}});
    if(auditError)return json({error:"Auditoria indisponível. Autorização não alterada."},503);
    const {data:updated,error:updateError}=await admin.from("vercel_project_inventory").update({suspension_allowed:allowed}).eq("id",project.id).eq("tenant_id",tid).eq("assignment_status","client_exclusive").eq("client_id",project.client_id).select("id,suspension_allowed").single();
    if(updateError||!updated)return json({error:"Não foi possível atualizar a autorização."},409);
    await admin.from("audit_logs").insert({...auditBase,action:allowed?"vercel.authorization.enabled":"vercel.authorization.disabled",metadata:{vercel_project_id:project.vercel_project_id,client_id:project.client_id}});
    return json({ok:true,id:project.id,suspension_allowed:updated.suspension_allowed});
  }
  const vercelControl=path.match(/^\/vercel-inventory\/([0-9a-f-]+)\/(pause|resume)$/);
  if(vercelControl&&req.method==="POST"){
    const {data:operator,error:operatorError}=await supabase.from("profiles").select("is_super_admin,email").eq("id",authData.user.id).single();
    if(operatorError||operator?.is_super_admin!==true||String(operator.email||"").trim().toLowerCase()!=="tramposshop@gmail.com")return json({error:"Controle reservado ao Super Admin autorizado."},403);
    const [,inventoryId,action]=vercelControl;
    const {data:project}=await supabase.from("vercel_project_inventory")
      .select("id,project_name,vercel_project_id,client_id,assignment_status,suspension_allowed")
      .eq("tenant_id",tid).eq("id",inventoryId).maybeSingle();
    if(!project||!project.client_id||project.assignment_status!=="client_exclusive"||project.suspension_allowed!==true)
      return json({error:"Projeto não autorizado para suspensão."},403);
    if(body.action!==action||body.confirm_project_name!==project.project_name)
      return json({error:"Confirmação inválida."},400);
    const token=Deno.env.get("VERCEL_API_TOKEN");
    const team=Deno.env.get("VERCEL_TEAM_ID");
    if(!token||!team)return json({error:"Integração Vercel não configurada."},503);
    // Persist an attempt before any external side effect. Fail closed if audit storage is unavailable.
    const auditClient=createClient(base,serviceRole,{auth:{persistSession:false,autoRefreshToken:false}});
    const auditBase={tenant_id:tid,actor_id:authData.user.id,entity_type:"vercel_project",entity_id:project.id};
    const {error:auditStartError}=await auditClient.from("audit_logs").insert({...auditBase,action:"vercel."+action+".requested",metadata:{vercel_project_id:project.vercel_project_id,client_id:project.client_id}});
    if(auditStartError)return json({error:"Auditoria indisponível. Operação bloqueada."},503);
    const auditResult=async(status:string,details:Record<string,unknown>)=>{
      const {error}=await auditClient.from("audit_logs").insert({...auditBase,action:"vercel."+action+"."+status,metadata:{vercel_project_id:project.vercel_project_id,...details}});
      return !error;
    };
    const route=action==="pause"?"pause":"unpause";
    const endpoint=`https://api.vercel.com/v1/projects/${encodeURIComponent(project.vercel_project_id)}/${route}?teamId=${encodeURIComponent(team)}`;
    try{
      const response=await fetch(endpoint,{method:"POST",headers:{Authorization:`Bearer ${token}`,"Content-Type":"application/json"},body:"{}"});
      if(!response.ok){
        await auditResult("rejected",{provider_status:response.status});
        return json({error:"A Vercel recusou a operação.",provider_status:response.status},502);
      }
      const audited=await auditResult("accepted",{provider_status:response.status});
      // Notification is sent only after the provider accepts the operation.
      // Do not confuse provider acceptance with verified website state.
      let notification:{status:string;provider_id?:string}={status:"not_sent"};
      const {data:recipient,error:recipientError}=await auditClient.from("clients").select("id,name,email").eq("id",project.client_id).eq("tenant_id",tid).maybeSingle();
      const email=String(recipient?.email||"").trim();
      const resendKey=Deno.env.get("RESEND_API_KEY");
      const from=Deno.env.get("RESEND_FROM_EMAIL");
      if(recipientError||!recipient||!email||!email.includes("@")){
        notification={status:"missing_recipient"};
      }else if(!resendKey||!from){
        notification={status:"provider_not_configured"};
      }else{
        const subject=action==="pause"?"Aviso importante sobre a hospedagem do seu site":"Atualização sobre a hospedagem do seu site";
        const message=action==="pause"
          ? "A ATR Studio solicitou a suspensão da hospedagem do seu site. A indisponibilidade pode impedir que visitantes acessem seus serviços. Para consultar a situação e solicitar a regularização, entre em contato com nossos canais oficiais. Se você já efetuou o pagamento, envie o comprovante para conferência."
          : "A ATR Studio solicitou a reativação da hospedagem do seu site. A solicitação foi aceita pelo provedor, mas a disponibilidade do endereço ainda deve ser verificada.";
        try{
          const sent=await fetch("https://api.resend.com/emails",{method:"POST",headers:{"Authorization":`Bearer ${resendKey}`,"Content-Type":"application/json"},body:JSON.stringify({from,to:[email],subject,text:`Olá, ${recipient.name||"responsável pelo site"}.\n\n${message}\n\nATR Studio`})});
          const result=await sent.json().catch(()=>({}));
          notification=sent.ok&&result.id?{status:"accepted",provider_id:String(result.id)}:{status:"rejected"};
        }catch(_){notification={status:"network_error"};}
      }
      await auditResult("notification_"+notification.status,{client_id:project.client_id,recipient_email:email||null,provider_id:notification.provider_id||null});
      await fire("vercel.project_"+(action==="pause"?"paused":"resumed"),"vercel_project",project.id,{client_id:project.client_id,action,project_id:project.vercel_project_id});
      return json({ok:true,action,project_id:project.vercel_project_id,audit_persisted:audited,provider_accepted:true,verified_state:false,notification});
    }catch(_){
      await auditResult("network_error",{});
      return json({error:"Falha na conexão com a Vercel."},502);
    }
  }

  if(path==="/gantt"&&req.method==="GET"){const denied=(await requirePermission("projects.read"))||(await requirePermission("tasks.read"));if(denied)return denied;const [{data:projects,error:pe},{data:tasks,error:te}]=await Promise.all([supabase.from("projects").select("*").eq("tenant_id",tid).order("created_at",{ascending:false}),supabase.from("tasks").select("*").eq("tenant_id",tid).order("created_at",{ascending:false})]);if(pe||te)return json({error:"Não foi possível carregar o Gantt."},400);return json({projects:projects||[],tasks:tasks||[]});}

  if(path==="/stock/moves"&&req.method==="GET"){const denied=await requirePermission("inventory.read");if(denied)return denied;const {data,error}=await supabase.from("stock_moves").select("*").eq("tenant_id",tid).order("created_at",{ascending:false});if(error)return json({error:"Não foi possível carregar os movimentos."},400);return json(data||[]);}
  if(path==="/stock/moves"&&req.method==="POST"){const denied=await requirePermission("inventory.write");if(denied)return denied;const quantity=Number(body?.quantity||0);if(!body?.product_id||quantity<=0)return json({error:"Produto e quantidade são obrigatórios."},400);const kind=String(body.kind||"saida");const {data,error}=await supabase.rpc("record_stock_move",{p_product_id:body.product_id,p_kind:kind,p_quantity:quantity,p_project_id:body.project_id||null,p_note:String(body.note||"")});if(error)return json({error:error.message||"Não foi possível registrar o movimento."},400);await fire("stock.move_created","stock_move",data?.id||null,{...(data||{}),kind,quantity,product_id:body.product_id,project_id:body.project_id||null,note:body.note||""});if(kind==="aplicacao")await fire("stock.applied","stock_move",data?.id||null,{...(data||{}),kind,quantity,product_id:body.product_id,project_id:body.project_id||null,note:body.note||""});return json(data,201);}

  const purchaseReceive=path.match(/^\/purchases\/([0-9a-f-]+)\/receive$/i);
  if(purchaseReceive&&req.method==="POST"){const denied=await requirePermission("purchases.write");if(denied)return denied;const {data,error}=await supabase.rpc("receive_purchase",{p_purchase_id:purchaseReceive[1]});if(error)return json({error:error.message||"Não foi possível receber a compra."},400);await fire("purchase.received","purchase",purchaseReceive[1],data||{});return json(data);}
  const rentalReturn=path.match(/^\/rentals\/([0-9a-f-]+)\/return$/i);
  if(rentalReturn&&req.method==="POST"){const denied=await requirePermission("rentals.write");if(denied)return denied;const {data,error}=await supabase.rpc("return_rental",{p_rental_id:rentalReturn[1]});if(error)return json({error:error.message||"Não foi possível devolver a locação."},400);await fire("rental.returned","rental",rentalReturn[1],data||{});return json(data);}
  const proposalApprove=path.match(/^\/proposal-actions\/([0-9a-f-]+)\/approve$/i);
  if(proposalApprove&&req.method==="POST"){const denied=await requirePermission("crm.write");if(denied)return denied;const {data,error}=await supabase.rpc("approve_proposal",{p_proposal_id:proposalApprove[1]});if(error)return json({error:error.message||"Não foi possível aprovar a proposta."},400);await fire("proposal.approved","proposal",proposalApprove[1],data||{});return json(data);}
  const measurementApprove=path.match(/^\/measurements\/([0-9a-f-]+)\/approve$/i);
  if(measurementApprove&&req.method==="POST"){const denied=await requirePermission("projects.write");if(denied)return denied;const {data,error}=await supabase.rpc("approve_measurement",{p_measurement_id:measurementApprove[1]});if(error)return json({error:error.message||"Não foi possível aprovar a medição."},400);await fire("measurement.approved","measurement",measurementApprove[1],data||{});return json(data);}
  const measurementInvoice=path.match(/^\/measurements\/([0-9a-f-]+)\/invoice$/i);
  if(measurementInvoice&&req.method==="POST"){const denied=(await requirePermission("projects.write"))||(await requirePermission("finance.write"));if(denied)return denied;const {data,error}=await supabase.rpc("invoice_measurement",{p_measurement_id:measurementInvoice[1]});if(error)return json({error:error.message||"Não foi possível faturar a medição."},400);await fire("measurement.invoiced","measurement",measurementInvoice[1],data||{});return json(data);}
  const measurementItems=path.match(/^\/measurements\/([0-9a-f-]+)\/items$/i);
  if(measurementItems&&req.method==="GET"){const denied=await requirePermission("projects.read");if(denied)return denied;const {data,error}=await supabase.from("measurement_items").select("*").eq("tenant_id",tid).eq("measurement_id",measurementItems[1]).order("sort_order");if(error)return json({error:error.message},400);return json(data||[]);}
  if(measurementItems&&req.method==="POST"){const denied=await requirePermission("projects.write");if(denied)return denied;const payload={tenant_id:tid,measurement_id:measurementItems[1],description:String(body.description||"").trim(),quantity:Number(body.quantity||0),unit:String(body.unit||"un"),unit_price:Number(body.unit_price||0),source_task_id:body.source_task_id||null,source_product_id:body.source_product_id||null,sort_order:Number(body.sort_order||0)};if(!payload.description||payload.quantity<=0)return json({error:"Descrição e quantidade são obrigatórias."},400);const {data,error}=await supabase.from("measurement_items").insert(payload).select().single();if(error)return json({error:error.message},400);await fire("measurement.item_created","measurement_item",data.id,data);return json(data,201);}

  if(path==="/settings/company"&&req.method==="PUT"){const {data:canManage,error:manageError}=await supabase.rpc("can_manage_tenant",{target_tenant:tid});if(manageError||canManage!==true)return json({error:"Apenas administradores podem alterar os dados da empresa."},403);const name=String(body?.name||"").trim();if(!name)return json({error:"Informe o nome da empresa."},400);const {error}=await supabase.from("tenants").update({name}).eq("id",tid);if(error)return json({error:"Não foi possível atualizar a empresa."},400);return json({id:authData.user.id,tenant_id:tid,tenant_name:name,name:profile.name,email:profile.email,role:profile.role});}


  // Financial billing templates: tenant permissions and atomic installment generation.
  if(path==="/finance-schedules"&&req.method==="GET"){
    const denied=await requirePermission("finance.read");if(denied)return denied;
    const {data,error}=await supabase.from("finance_schedules").select("*").eq("tenant_id",tid).order("created_at",{ascending:false});
    if(error)return json({error:error.message},400);
    return json(data||[]);
  }
  if(path==="/finance-schedules"&&req.method==="POST"){
    const denied=await requirePermission("finance.write");if(denied)return denied;
    const amount=Number(body.amount),count=body.installment_count===null||body.installment_count===""||body.installment_count===undefined?null:Number(body.installment_count);
    if(!String(body.description||"").trim()||!Number.isFinite(amount)||amount<=0||!/^\d{4}-\d{2}-\d{2}$/.test(String(body.first_due_date||""))||!["receber","pagar"].includes(String(body.kind))||(count!==null&&(!Number.isInteger(count)||count<1||count>240)))return json({error:"Informe descrição, valor positivo, vencimento e número válido de parcelas."},400);
    const payload={tenant_id:tid,description:String(body.description).trim(),kind:body.kind,amount,first_due_date:body.first_due_date,installment_count:count,category:String(body.category||"Geral"),client:String(body.client||""),project_id:body.project_id||null,client_id:body.client_id||null};
    const {data,error}=await supabase.from("finance_schedules").insert(payload).select("*").single();
    if(error){if(error.code==="23505"&&String(body.category||"").toUpperCase()==="HOSPEDAGEM")return json({error:"Já existe uma cobrança de hospedagem para este domínio e primeiro vencimento."},409);return json({error:error.message},400);}
    const {error:generateError}=await supabase.rpc("generate_finance_schedule",{p_schedule_id:data.id,p_until:count===null?undefined:undefined});
    if(generateError)return json({error:"Modelo salvo, mas as parcelas não foram geradas: "+generateError.message,schedule:data},500);
    return json(data,201);
  }
  const scheduleRoute=path.match(/^\/finance-schedules\/([0-9a-f-]+)$/i);
  if(scheduleRoute&&req.method==="PUT"){
    const denied=await requirePermission("finance.write");if(denied)return denied;
    const changes:Record<string,unknown>={};
    if("description" in body||"amount" in body||"client" in body||"category" in body||"project_id" in body){
      const {data:old,error:oldError}=await supabase.from("finance_schedules").select("*").eq("tenant_id",tid).eq("id",scheduleRoute[1]).maybeSingle();
      if(oldError||!old)return json({error:"Recorrência não encontrada."},404);
      const {data:updated,error:editError}=await supabase.rpc("update_finance_schedule_details",{p_schedule_id:old.id,p_description:String(body.description??old.description),p_amount:Number(body.amount??old.amount),p_category:String(body.category??old.category),p_client:String(body.client??old.client),p_project_id:body.project_id===undefined?old.project_id:(body.project_id||null)});
      if(editError)return json({error:editError.message},400);
      return json(updated);
    }
    if("status" in body){if(!["ativo","pausado","cancelado"].includes(String(body.status)))return json({error:"Status inválido"},400);changes.status=body.status;}
    if(!Object.keys(changes).length)return json({error:"Nenhuma alteração válida"},400);
    changes.updated_at=new Date().toISOString();
    const {data,error}=await supabase.from("finance_schedules").update(changes).eq("tenant_id",tid).eq("id",scheduleRoute[1]).select("*").single();
    if(error)return json({error:error.message},400);
    if(data.status==="ativo"){const {error:e}=await supabase.rpc("generate_finance_schedule",{p_schedule_id:data.id});if(e)return json({error:e.message},400);}
    return json(data);
  }
  if(scheduleRoute&&req.method==="DELETE"){
    const denied=await requirePermission("finance.write");if(denied)return denied;
    const {data:schedule,error:scheduleError}=await supabase.from("finance_schedules").select("*").eq("tenant_id",tid).eq("id",scheduleRoute[1]).maybeSingle();
    if(scheduleError||!schedule)return json({error:"Cobrança automática não encontrada."},404);
    const {data:hosting}=await supabase.from("hosting_services").select("id").eq("tenant_id",tid).eq("schedule_id",schedule.id).limit(1).maybeSingle();
    if(hosting)return json({error:"Esta cobrança está vinculada a uma hospedagem. Remova o vínculo da hospedagem antes de excluir."},409);
    const {data:children,error:childrenError}=await supabase.from("finance").select("id,status,asaas_payment_id").eq("tenant_id",tid).eq("schedule_id",schedule.id);
    if(childrenError)return json({error:childrenError.message},400);
    if((children||[]).some((item:any)=>item.status==="pago"||Boolean(item.asaas_payment_id)))return json({error:"Existem lançamentos pagos ou vinculados ao Asaas. Cancele a recorrência em vez de excluí-la."},409);
    const {error:deleteFinanceError}=await supabase.from("finance").delete().eq("tenant_id",tid).eq("schedule_id",schedule.id);if(deleteFinanceError)return json({error:deleteFinanceError.message},400);
    const {error:deleteScheduleError}=await supabase.from("finance_schedules").delete().eq("tenant_id",tid).eq("id",schedule.id);if(deleteScheduleError)return json({error:deleteScheduleError.message},400);
    return json({ok:true});
  }
  if(path==="/finance-schedules/generate"&&req.method==="POST"){
    const denied=await requirePermission("finance.write");if(denied)return denied;
    const {data:rows,error:e}=await supabase.from("finance_schedules").select("id").eq("tenant_id",tid).eq("status","ativo");
    if(e)return json({error:e.message},400);
    let created=0;for(const s of rows||[]){const {data,error}=await supabase.rpc("generate_finance_schedule",{p_schedule_id:s.id});if(error)return json({error:error.message},400);created+=Number(data||0);}
    return json({created});
  }

  const parts=path.split("/").filter(Boolean),resource=parts[0],table=crud[resource];if(!table)return json({error:"Rota não encontrada"},404);const id=parts[1]||"";
  const permission=`${modules[resource]}.${req.method==="GET"?"read":"write"}`,denied=await requirePermission(permission);if(denied)return denied;const entity=entityNames[resource]||resource;
  if(!id&&req.method==="GET"){let query=supabase.from(table).select("*").eq("tenant_id",tid).order(resource==="vercel-inventory"?"imported_at":"created_at",{ascending:false});if(resource==="measurements"&&url.searchParams.get("project_id"))query=query.eq("project_id",url.searchParams.get("project_id"));const {data,error}=await query;if(error)return json({error:"Não foi possível carregar os dados."},400);if(resource==="vercel-inventory"){const rows=data||[];const ids=[...new Set(rows.map((p:any)=>p.client_id).filter(Boolean))];const {data:operator,error:operatorError}=await supabase.from("profiles").select("is_super_admin,email").eq("id",authData.user.id).single();if(operatorError||operator?.is_super_admin!==true||String(operator.email||"").trim().toLowerCase()!=="tramposshop@gmail.com")return json({error:"Acesso restrito ao Super Admin autorizado."},403);const admin=createClient(base,serviceRole,{auth:{persistSession:false,autoRefreshToken:false}});const {data:clients,error:clientsError}=ids.length?await admin.from("clients").select("id,name").eq("tenant_id",tid).in("id",ids):{data:[],error:null};if(clientsError)return json({error:"Não foi possível consultar os clientes vinculados."},500);const names=new Map((clients||[]).map((c:any)=>[c.id,c.name]));return json(rows.map((p:any)=>({...p,client_name:p.client_id?names.get(p.client_id)||null:null,client_site:Array.isArray(p.domains)?p.domains.find((d:any)=>typeof d==="string"&&!d.endsWith(".vercel.app"))||p.domains[0]||null:null})));}return json(data||[]);}
  if(resource==="vercel-inventory"&&req.method==="POST")return json({error:"Inventário Vercel só pode ser importado pelo conector administrativo."},403);
  if(resource==="vercel-inventory"&&req.method==="DELETE")return json({error:"Exclusão de projetos Vercel bloqueada."},403);
  if(!id&&req.method==="POST"){
   const payload:Record<string,unknown>={...clean(body as Record<string,unknown>),tenant_id:tid};for(const key of ["project_id","product_id","opportunity_id","client_id","source_task_id","source_product_id","measurement_id"])if(key in payload&&!payload[key])payload[key]=null;for(const key of ["start_date","end_date","due_date","expected_close","reference_start","reference_end"])if(key in payload&&!payload[key])payload[key]=null;if(resource==="measurements")payload.created_by=authData.user.id; if(resource==="hosting"){payload.suspension_enabled=false; payload.status="ativo"; if(!/^([a-z0-9-]+\.)+[a-z]{2,}$/i.test(String(payload.domain||"")))return json({error:"Domínio inválido"},400);}
   if(resource==="software-sales"){
     if(!payload.product_id||!String(payload.client_name||"").trim())return json({error:"Informe sistema e cliente."},400);
     const {data:product}=await supabase.from("software_products").select("id").eq("tenant_id",tid).eq("id",payload.product_id).maybeSingle();
     if(!product)return json({error:"Sistema não pertence à empresa ativa."},403);
     if(payload.external_sale_id&&!payload.external_source)return json({error:"Informe a origem do ID externo."},400);
     if(payload.external_source&&payload.external_sale_id){
       const {data:exists}=await supabase.from("software_sales").select("*").eq("tenant_id",tid).eq("external_source",payload.external_source).eq("external_sale_id",payload.external_sale_id).maybeSingle();
       if(exists)return json({record:exists,duplicate:true},200);
     }
   }
   if(resource==="rentals"){const {data:equipment}=await supabase.from("equipments").select("status").eq("id",payload.equipment_id).eq("tenant_id",tid).single();if(!equipment||equipment.status!=="disponivel")return json({error:"Equipamento indisponível."},400);}
   const {data,error}=await supabase.from(table).insert(payload).select("*").single();if(error)return json({error:error.message||"Não foi possível criar o registro."},400);if(resource==="rentals"){const {error:eqError}=await supabase.from("equipments").update({status:"locado"}).eq("id",payload.equipment_id).eq("tenant_id",tid);if(eqError){await supabase.from("rentals").delete().eq("id",data.id).eq("tenant_id",tid);return json({error:"Não foi possível reservar o equipamento."},400);}}
   await fire(`${entity}.created`,entity,data.id,data);return json(data,201);
  }
  if(id&&req.method==="PUT"){
   const changes=clean(body as Record<string,unknown>);
   if(resource==="vercel-inventory"){
     const permitted=new Set(["client_id","assignment_status"]);
     if(Object.keys(changes).some(k=>!permitted.has(k)))return json({error:"Somente o vínculo com cliente pode ser alterado nesta tela."},403);
     const {data:existing,error:lookupError}=await supabase.from("vercel_project_inventory").select("id,client_id,assignment_status,suspension_allowed").eq("id",id).eq("tenant_id",tid).maybeSingle();
     if(lookupError||!existing)return json({error:"Projeto Vercel não encontrado nesta empresa."},404);
     const target=changes.client_id?String(changes.client_id):null;
     if(existing.client_id&&target&&existing.client_id!==target)return json({error:"Projeto vinculado a outro cliente. Desvincule antes de transferir."},409);
     if(existing.suspension_allowed)return json({error:"Projeto com controle de suspensão habilitado exige revisão administrativa."},403);
     if(target){
       const {data:client,error:clientError}=await supabase.from("clients").select("id").eq("id",target).eq("tenant_id",tid).maybeSingle();
       if(clientError||!client)return json({error:"Cliente não pertence à empresa ativa."},403);
       changes.assignment_status="client_exclusive";
     }
     if(Object.prototype.hasOwnProperty.call(changes,"assignment_status")){
       const classification=String(changes.assignment_status||"");
       if(!["unassigned","internal","shared","client_exclusive"].includes(classification))return json({error:"Classificação inválida."},400);
       if(classification==="client_exclusive"&&!target)return json({error:"Associe um cliente antes de classificar como exclusivo."},400);
       if(classification!=="client_exclusive"&&target)return json({error:"Desvincule o cliente antes de classificar como interno ou compartilhado."},409);
     }
     changes.assignment_status=target?"client_exclusive":(changes.assignment_status||existing.assignment_status||"unassigned");
     changes.client_id=target;
     const query=supabase.from("vercel_project_inventory").update(changes).eq("id",id).eq("tenant_id",tid).eq("suspension_allowed",false);
     const {data,error}=await (existing.client_id?query.eq("client_id",existing.client_id):query.is("client_id",null)).select("*").maybeSingle();
     if(error)return json({error:error.message},400);
     if(!data)return json({error:"Vínculo alterado por outra operação; atualize a tela."},409);
     return json(data);
   }
   if(resource==="hosting"){delete changes.suspension_enabled;if(changes.status==="suspenso"||changes.status==="suspensao_autorizada")return json({error:"Suspensão exige fluxo de autorização contratual separado."},403);}for(const key of ["project_id","product_id","client_id","source_task_id","source_product_id"])if(key in changes&&!changes[key])changes[key]=null;for(const key of ["start_date","end_date","due_date","reference_start","reference_end"])if(key in changes&&!changes[key])changes[key]=null;
   const statusRequested=Object.prototype.hasOwnProperty.call(changes,"status"),nextStatus=statusRequested?String(changes.status||""):"";
   if(resource==="purchases"&&nextStatus==="recebido")return json({error:"Use a ação Receber para atualizar estoque e financeiro de forma transacional."},400);
   if(resource==="rentals"&&nextStatus==="devolvido")return json({error:"Use a ação Registrar devolução para calcular cobrança e liberar o equipamento."},400);
   if(resource==="measurements"&&["approved","invoiced"].includes(nextStatus))return json({error:"Use as ações Aprovar ou Faturar da medição para preservar o fluxo financeiro."},400);
   if(resource==="equipments"&&statusRequested){
    const {data:activeRental}=await supabase.from("rentals").select("id").eq("tenant_id",tid).eq("equipment_id",id).neq("status","devolvido").limit(1).maybeSingle();
    if(activeRental&&nextStatus!=="locado")return json({error:"Existe uma locação ativa. Registre a devolução antes de alterar o equipamento."},400);
    if(!activeRental&&nextStatus==="locado")return json({error:"O estado Locado é controlado automaticamente por um contrato de locação."},400);
   }
   const {data:before}=statusRequested?await supabase.from(table).select("*").eq("id",id).eq("tenant_id",tid).maybeSingle():{data:null};
   const {data,error}=await supabase.from(table).update(changes).eq("id",id).eq("tenant_id",tid).select("*").single();if(error)return json({error:error.message||"Não foi possível atualizar o registro."},400);
   await fire(statusRequested?`${entity}.status_changed`:`${entity}.updated`,entity,data.id,{...data,previous_status:before?.status||null});
   if(statusRequested&&before?.status!==data.status){
    if(resource==="tasks"&&["done","concluido","completed"].includes(String(data.status)))await fire("task.completed","task",data.id,{...data,previous_status:before?.status||null});
    if(resource==="tickets"&&["resolvido","resolved","closed"].includes(String(data.status)))await fire("ticket.resolved","ticket",data.id,{...data,previous_status:before?.status||null});
    if(resource==="projects"&&["concluido","completed"].includes(String(data.status)))await fire("project.completed","project",data.id,{...data,previous_status:before?.status||null});
    if(resource==="finance"&&["pago","paid"].includes(String(data.status)))await fire("finance.paid","finance",data.id,{...data,previous_status:before?.status||null});
   }
   return json(data);
  }
  if(id&&req.method==="DELETE"){
   if(resource==="hosting"){const {data:hosting}=await supabase.from("hosting_services").select("schedule_id").eq("id",id).eq("tenant_id",tid).maybeSingle();if(hosting?.schedule_id)return json({error:"Desative ou remova a cobrança recorrente antes de excluir a hospedagem."},409);}
   if(resource==="rentals"){const {data:rental}=await supabase.from("rentals").select("status").eq("id",id).eq("tenant_id",tid).maybeSingle();if(rental&&rental.status!=="devolvido")return json({error:"Devolva a locação antes de excluí-la para preservar o estado do equipamento."},400);}
   if(resource==="purchases"){const {data:purchase}=await supabase.from("purchases").select("status").eq("id",id).eq("tenant_id",tid).maybeSingle();if(purchase?.status==="recebido")return json({error:"Compras recebidas não podem ser excluídas porque já impactaram estoque e financeiro."},400);}
   const {data:before}=await supabase.from(table).select("*").eq("id",id).eq("tenant_id",tid).maybeSingle();const {error}=await supabase.from(table).delete().eq("id",id).eq("tenant_id",tid);if(error)return json({error:error.message||"Não foi possível remover o registro."},400);await fire(`${entity}.deleted`,entity,id,before||{});return json({ok:true});
  }
  return json({error:"Rota não encontrada"},404);
 }catch(e){return json({error:(e as Error).message||"Não foi possível concluir a operação."},500);}
});