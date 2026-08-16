import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const base=Deno.env.get("SUPABASE_URL")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"",service=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"";
const entityTables:Record<string,string>={project:"projects",service_order:"service_orders",proposal:"proposals",client:"clients",ticket:"tickets",measurement:"project_measurements",rental:"rentals"};
const permissionFor=(entity:string,write=false)=>({project:`projects.${write?"write":"read"}`,service_order:`support.${write?"write":"read"}`,proposal:`crm.${write?"write":"read"}`,client:`clients.${write?"write":"read"}`,ticket:`support.${write?"write":"read"}`,measurement:`projects.${write?"write":"read"}`,rental:`rentals.${write?"write":"read"}`}[entity]||"");
const safeName=(name:string)=>name.normalize("NFKD").replace(/[^a-zA-Z0-9._-]+/g,"-").replace(/-+/g,"-").slice(0,120)||"arquivo";
const allowedTypes:Record<string,string[]>={
 "application/pdf":["pdf"],"image/png":["png"],"image/jpeg":["jpg","jpeg"],"image/webp":["webp"],"text/plain":["txt"],
 "application/vnd.openxmlformats-officedocument.wordprocessingml.document":["docx"],
 "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet":["xlsx"]
};
const extensionOf=(name:string)=>String(name||"").split(".").pop()?.toLowerCase()||"";

Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
  const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Não autenticado"},401);
  const userClient=createClient(base,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
  const admin=createClient(base,service,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:ud,error:ue}=await userClient.auth.getUser();if(ue||!ud.user)return json({error:"Sessão inválida"},401);
  const {data:tid,error:te}=await userClient.rpc("current_tenant_id");if(te||!tid)return json({error:"Empresa ativa não encontrada"},403);
  const url=new URL(req.url),path=decodeURIComponent(url.searchParams.get("path")||"/");
  const can=async(key:string)=>{const {data,error}=await userClient.rpc("tenant_has_permission",{target_tenant:tid,permission_key:key});return !error&&data===true;};
  const entityExists=async(entityType:string,entityId:string)=>{const table=entityTables[entityType];if(!table)return false;const {data,error}=await admin.from(table).select("id").eq("tenant_id",tid).eq("id",entityId).maybeSingle();return !error&&Boolean(data);};
  const audit=async(action:string,entityType:string,entityId:string,metadata:any={})=>{const {error}=await admin.from("audit_logs").insert({tenant_id:tid,actor_id:ud.user.id,action,entity_type:entityType,entity_id:entityId,metadata});if(error)console.error("files-api audit",error.message);};

  if(path==="/attachments"&&req.method==="GET"){
   const entityType=String(url.searchParams.get("entity_type")||""),entityId=String(url.searchParams.get("entity_id")||"");const perm=permissionFor(entityType,false);
   if(!perm||!entityId)return json({error:"Entidade inválida"},400);if(!(await can(perm)))return json({error:"Sem permissão"},403);if(!(await entityExists(entityType,entityId)))return json({error:"Registro não encontrado nesta empresa"},404);
   const {data,error}=await userClient.from("entity_attachments").select("id,entity_type,entity_id,file_name,mime_type,size_bytes,created_at,uploaded_by").eq("tenant_id",tid).eq("entity_type",entityType).eq("entity_id",entityId).is("deleted_at",null).order("created_at",{ascending:false});if(error)return json({error:error.message},400);return json(data||[]);
  }

  if(path==="/attachments"&&req.method==="POST"){
   const form=await req.formData();const entityType=String(form.get("entity_type")||""),entityId=String(form.get("entity_id")||""),file=form.get("file");const perm=permissionFor(entityType,true);
   if(!perm||!entityId||!(file instanceof File))return json({error:"Entidade e arquivo são obrigatórios"},400);if(!(await can(perm)))return json({error:"Sem permissão"},403);if(!(await entityExists(entityType,entityId)))return json({error:"Registro não encontrado nesta empresa"},404);
   if(file.size<=0)return json({error:"Arquivo vazio"},400);if(file.size>15728640)return json({error:"Arquivo excede 15 MB"},400);
   const mime=file.type||"",ext=extensionOf(file.name),extensions=allowedTypes[mime];if(!extensions||!extensions.includes(ext))return json({error:"Tipo ou extensão de arquivo não permitido"},400);
   const pathName=`${tid}/${entityType}/${entityId}/${crypto.randomUUID()}-${safeName(file.name)}`;const bytes=new Uint8Array(await file.arrayBuffer());
   const {error:upErr}=await admin.storage.from("tenant-files").upload(pathName,bytes,{contentType:mime,upsert:false});if(upErr)return json({error:upErr.message},400);
   const {data,error}=await admin.from("entity_attachments").insert({tenant_id:tid,entity_type:entityType,entity_id:entityId,file_name:file.name,storage_path:pathName,mime_type:mime,size_bytes:file.size,uploaded_by:ud.user.id}).select("id,entity_type,entity_id,file_name,mime_type,size_bytes,created_at,uploaded_by").single();
   if(error){await admin.storage.from("tenant-files").remove([pathName]);return json({error:error.message},400);}await audit("attachment.upload",entityType,entityId,{attachment_id:data.id,file_name:file.name,size_bytes:file.size});return json(data,201);
  }

  const attachment=path.match(/^\/attachments\/([0-9a-f-]+)$/i);
  if(attachment&&req.method==="GET"){
   const {data:meta}=await admin.from("entity_attachments").select("*").eq("id",attachment[1]).eq("tenant_id",tid).is("deleted_at",null).maybeSingle();if(!meta)return json({error:"Arquivo não encontrado"},404);const perm=permissionFor(meta.entity_type,false);if(!perm||!(await can(perm)))return json({error:"Sem permissão"},403);if(!(await entityExists(meta.entity_type,meta.entity_id)))return json({error:"Registro relacionado não encontrado"},404);
   const {data,error}=await admin.storage.from("tenant-files").createSignedUrl(meta.storage_path,120);if(error||!data?.signedUrl)return json({error:"Não foi possível liberar o arquivo"},400);return json({url:data.signedUrl,file_name:meta.file_name,expires_in:120});
  }
  if(attachment&&req.method==="DELETE"){
   const {data:meta}=await admin.from("entity_attachments").select("*").eq("id",attachment[1]).eq("tenant_id",tid).is("deleted_at",null).maybeSingle();if(!meta)return json({error:"Arquivo não encontrado"},404);const perm=permissionFor(meta.entity_type,true);if(!perm||!(await can(perm)))return json({error:"Sem permissão"},403);
   const deletedAt=new Date().toISOString();const {error:metaError}=await admin.from("entity_attachments").update({deleted_at:deletedAt}).eq("id",meta.id).eq("tenant_id",tid);if(metaError)return json({error:metaError.message},400);const {error:storageError}=await admin.storage.from("tenant-files").remove([meta.storage_path]);if(storageError){await admin.from("entity_attachments").update({deleted_at:null}).eq("id",meta.id).eq("tenant_id",tid);return json({error:storageError.message},400);}await audit("attachment.delete",meta.entity_type,meta.entity_id,{attachment_id:meta.id,file_name:meta.file_name});return json({ok:true});
  }

  const checklist=path.match(/^\/service-orders\/([0-9a-f-]+)\/checklist(?:\/([0-9a-f-]+))?$/i);
  if(checklist){
   if(!(await can(`support.${req.method==="GET"?"read":"write"}`)))return json({error:"Sem permissão"},403);const orderId=checklist[1],itemId=checklist[2]||"";
   const {data:order}=await admin.from("service_orders").select("id").eq("id",orderId).eq("tenant_id",tid).maybeSingle();if(!order)return json({error:"OS não encontrada"},404);
   if(req.method==="GET"){const {data,error}=await userClient.from("service_order_checklist_items").select("*").eq("tenant_id",tid).eq("service_order_id",orderId).order("sort_order").order("created_at");if(error)return json({error:error.message},400);return json(data||[]);}
   if(req.method==="POST"&&!itemId){const body=await req.json();const label=String(body.label||"").trim();if(!label)return json({error:"Informe o item do checklist"},400);const {data,error}=await userClient.from("service_order_checklist_items").insert({tenant_id:tid,service_order_id:orderId,label,notes:String(body.notes||""),sort_order:Number(body.sort_order||0)}).select().single();if(error)return json({error:error.message},400);await audit("service_order.checklist.add","service_order",orderId,{item_id:data.id,label});return json(data,201);}
   if(req.method==="PUT"&&itemId){const body=await req.json();const changes:any={};if(body.label!==undefined)changes.label=String(body.label).trim();if(body.notes!==undefined)changes.notes=String(body.notes);if(body.sort_order!==undefined)changes.sort_order=Number(body.sort_order||0);if(body.is_done!==undefined){changes.is_done=body.is_done===true;changes.completed_by=changes.is_done?ud.user.id:null;changes.completed_at=changes.is_done?new Date().toISOString():null;}const {data,error}=await userClient.from("service_order_checklist_items").update(changes).eq("id",itemId).eq("tenant_id",tid).eq("service_order_id",orderId).select().single();if(error)return json({error:error.message},400);await audit("service_order.checklist.update","service_order",orderId,{item_id:itemId,is_done:data.is_done,completed_by:data.completed_by,completed_at:data.completed_at});return json(data);}
   if(req.method==="DELETE"&&itemId){const {error}=await userClient.from("service_order_checklist_items").delete().eq("id",itemId).eq("tenant_id",tid).eq("service_order_id",orderId);if(error)return json({error:error.message},400);await audit("service_order.checklist.delete","service_order",orderId,{item_id:itemId});return json({ok:true});}
  }
  return json({error:"Rota não encontrada"},404);
 }catch(e){console.error("files-api",e);return json({error:(e as Error).message||"Falha na operação"},500);}
});
