import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, content-type","Access-Control-Allow-Methods":"GET,POST,PUT,DELETE,OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json"}});
const base=Deno.env.get("SUPABASE_URL")||"",anon=Deno.env.get("SUPABASE_ANON_KEY")||"";
const pathOf=(req:Request)=>{const u=new URL(req.url);return decodeURIComponent(u.searchParams.get("path")||u.pathname.replace(/^\/commercial-docs-api/,"")||"/")};
Deno.serve(async(req)=>{if(req.method==="OPTIONS")return new Response("ok",{headers:cors});const auth=req.headers.get("Authorization")||"";if(!auth.startsWith("Bearer "))return json({error:"Não autenticado."},401);const client=createClient(base,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});try{const {data:userData,error:userError}=await client.auth.getUser();if(userError||!userData.user)return json({error:"Sessão inválida ou expirada."},401);const {data:tenantId,error:tenantError}=await client.rpc("current_tenant_id");if(tenantError||!tenantId)return json({error:"Empresa ativa não encontrada."},403);const path=pathOf(req),parts=path.split("/").filter(Boolean),root=parts[0]||"",id=parts[1]||"";const body=["POST","PUT","PATCH"].includes(req.method)?await req.json().catch(()=>({})):{};const allowed=async(permission:string)=>{const {data}=await client.rpc("tenant_has_permission",{target_tenant:tenantId,permission_key:permission});return data===true;};
if(root==="contract-services"){
 if(req.method==="GET"){if(!await allowed("crm.read")||!await allowed("finance.read"))return json({error:"Sem permissão"},403);const {data,error}=await client.from("contract_services").select("*").eq("tenant_id",tenantId).order("created_at",{ascending:false});if(error)return json({error:error.message},400);return json(data||[]);}
 if(req.method==="POST"){if(!await allowed("crm.write")||!await allowed("finance.write"))return json({error:"Sem permissão"},403);
 const contractId=String(body.contract_id||""),scheduleId=String(body.schedule_id||"");
 const {data:contract}=await client.from("commercial_contracts").select("id,client_id,client_name").eq("tenant_id",tenantId).eq("id",contractId).maybeSingle();
 if(!contract)return json({error:"Contrato não encontrado"},404);
 let schedule=null;if(scheduleId){const {data}=await client.from("finance_schedules").select("id,client_id,client").eq("tenant_id",tenantId).eq("id",scheduleId).maybeSingle();schedule=data;if(!schedule)return json({error:"Mensalidade não encontrada"},404);}
 if(schedule){
   const contractClient=String(contract.client_name||"").trim().toLocaleLowerCase("pt-BR");
   const billingClient=String(schedule.client||"").trim().toLocaleLowerCase("pt-BR");
   if(contract.client_id&&schedule.client_id&&contract.client_id!==schedule.client_id)return json({error:"A cobrança pertence a outro cliente."},409);
   if(contract.client_id&&!schedule.client_id)return json({error:"Vincule a mensalidade ao cadastro do cliente antes de associar ao contrato."},409);
   if(!contract.client_id&&(!contractClient||!billingClient||contractClient!==billingClient))return json({error:"Nome do cliente da cobrança diferente do contrato."},409);
   const {data:existing}=await client.from("contract_services").select("id").eq("tenant_id",tenantId).eq("contract_id",contractId).eq("schedule_id",scheduleId).limit(1).maybeSingle();
   if(existing)return json({error:"Esta mensalidade já está vinculada ao contrato."},409);
 }
 const payload={tenant_id:tenantId,contract_id:contractId,schedule_id:schedule?.id||null,service_name:String(body.service_name||"").trim(),service_type:String(body.service_type||"outros"),domain:String(body.domain||"").trim()||null};
 if(!payload.service_name)return json({error:"Informe o serviço"},400);
 const {data,error}=await client.from("contract_services").insert(payload).select().single();if(error)return json({error:error.message},400);return json(data,201);}
 if(req.method==="DELETE"&&id){if(!await allowed("crm.write")||!await allowed("finance.write"))return json({error:"Sem permissão"},403);const {error}=await client.from("contract_services").delete().eq("tenant_id",tenantId).eq("id",id);if(error)return json({error:error.message},400);return json({ok:true});}
}
if(root==="templates"){if(req.method==="GET"&&!id){if(!await allowed("crm.read"))return json({error:"Sem permissão para templates."},403);const {data,error}=await client.from("proposal_templates").select("*").eq("tenant_id",tenantId).eq("active",true).order("name");if(error)throw error;return json(data||[]);}if(req.method==="POST"&&!id){if(!await allowed("crm.write"))return json({error:"Sem permissão para criar templates."},403);const payload={tenant_id:tenantId,name:String(body.name||"").trim(),category:String(body.category||"geral"),description:String(body.description||""),default_items:Array.isArray(body.default_items)?body.default_items:[],default_terms:String(body.default_terms||""),default_notes:String(body.default_notes||""),payment_method:String(body.payment_method||""),default_payment_terms:String(body.default_payment_terms||""),validity_days:body.validity_days==null?7:Number(body.validity_days),payment_options:Array.isArray(body.payment_options)?body.payment_options:[],delivery_days:body.delivery_days==null?null:Number(body.delivery_days),warranty_days:body.warranty_days==null?null:Number(body.warranty_days),created_by:userData.user.id};if(!payload.name)return json({error:"Informe o nome do template."},400);const {data,error}=await client.from("proposal_templates").insert(payload).select().single();if(error)throw error;return json(data,201);}if(req.method==="PUT"&&id){if(!await allowed("crm.write"))return json({error:"Sem permissão para editar templates."},403);const changes:any={updated_at:new Date().toISOString()};for(const key of ["name","category","description","default_items","default_terms","default_notes","payment_method","default_payment_terms","validity_days","payment_options","delivery_days","warranty_days","active"])if(body[key]!==undefined)changes[key]=body[key];const {data,error}=await client.from("proposal_templates").update(changes).eq("tenant_id",tenantId).eq("id",id).select().single();if(error)throw error;return json(data);}if(req.method==="DELETE"&&id){if(!await allowed("crm.write"))return json({error:"Sem permissão para remover templates."},403);const {error}=await client.from("proposal_templates").update({active:false,updated_at:new Date().toISOString()}).eq("tenant_id",tenantId).eq("id",id);if(error)throw error;return json({ok:true});}}
if(root==="proposal-images"){
 if(!id)return json({error:"Informe a proposta."},400);
 const {data:proposal,error:proposalError}=await client.from("proposals").select("id").eq("tenant_id",tenantId).eq("id",id).maybeSingle();
 if(proposalError)throw proposalError;
 if(!proposal)return json({error:"Proposta não encontrada."},404);
 const bucket=client.storage.from("proposal-images");
 if(req.method==="GET"){
  if(!await allowed("crm.read"))return json({error:"Sem permissão."},403);
  const {data:images,error}=await client.from("proposal_images").select("id,filename,mime_type,storage_path,sort_order").eq("tenant_id",tenantId).eq("proposal_id",id).order("sort_order");
  if(error)throw error;
  const result=await Promise.all((images||[]).map(async(image:any)=>{const {data:signed,error:signError}=await bucket.createSignedUrl(image.storage_path,300);if(signError)throw signError;return {id:image.id,filename:image.filename,mime_type:image.mime_type,url:signed.signedUrl};}));
  return json(result);
 }
 if(req.method==="POST"){
  if(!await allowed("crm.write"))return json({error:"Sem permissão."},403);
  const mime=String(body.mime_type||"");const filename=String(body.filename||"imagem").slice(0,120);
  const match=String(body.data||"").match(/^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/);
  if(!match||mime!==`image/${match[1]}`)return json({error:"Imagem inválida."},400);
  const bytes=Uint8Array.from(atob(match[2]),c=>c.charCodeAt(0));
  if(bytes.length>5*1024*1024)return json({error:"Imagem acima de 5 MB."},413);
  const {count,error:countError}=await client.from("proposal_images").select("id",{count:"exact",head:true}).eq("tenant_id",tenantId).eq("proposal_id",id);
  if(countError)throw countError;if((count||0)>=8)return json({error:"Máximo de 8 imagens."},409);
  const imageId=crypto.randomUUID(),extension=mime==="image/jpeg"?"jpg":mime==="image/png"?"png":"webp",storagePath=`${tenantId}/${id}/${imageId}.${extension}`;
  const uploaded=await bucket.upload(storagePath,bytes,{contentType:mime,upsert:false});
  if(uploaded.error)throw uploaded.error;
  const {data:image,error:insertError}=await client.from("proposal_images").insert({id:imageId,tenant_id:tenantId,proposal_id:id,storage_path:storagePath,filename,mime_type:mime,sort_order:count||0}).select().single();
  if(insertError){await bucket.remove([storagePath]);throw insertError;}
  return json({id:image.id,filename:image.filename},201);
 }
 if(req.method==="DELETE"&&parts[2]){
  if(!await allowed("crm.write"))return json({error:"Sem permissão."},403);
  const {data:image,error}=await client.from("proposal_images").select("id,storage_path").eq("tenant_id",tenantId).eq("proposal_id",id).eq("id",parts[2]).maybeSingle();
  if(error)throw error;if(!image)return json({error:"Imagem não encontrada."},404);
  const removed=await bucket.remove([image.storage_path]);if(removed.error)throw removed.error;
  const deleted=await client.from("proposal_images").delete().eq("tenant_id",tenantId).eq("id",image.id);if(deleted.error)throw deleted.error;
  return json({ok:true});
 }
}
if(root==="proposals"){if(req.method==="GET"&&!id){if(!await allowed("crm.read"))return json({error:"Sem permissão para propostas."},403);const {data,error}=await client.from("proposals").select("*").eq("tenant_id",tenantId).is("archived_at",null).order("created_at",{ascending:false});if(error)throw error;return json(data||[]);}if(req.method==="GET"&&id==="archived"){if(!await allowed("crm.read"))return json({error:"Sem permissão para propostas."},403);const {data,error}=await client.from("proposals").select("*").eq("tenant_id",tenantId).not("archived_at","is",null).order("archived_at",{ascending:false});if(error)throw error;return json(data||[]);}if(req.method==="GET"&&id&&!parts[2]){if(!await allowed("crm.read"))return json({error:"Sem permissão para propostas."},403);const [{data:proposal,error:pe},{data:items,error:ie},{data:signature,error:se}]=await Promise.all([client.from("proposals").select("*").eq("tenant_id",tenantId).eq("id",id).single(),client.from("proposal_items").select("*").eq("tenant_id",tenantId).eq("proposal_id",id).order("sort_order"),client.from("proposal_signatures").select("*").eq("tenant_id",tenantId).eq("proposal_id",id).maybeSingle()]);if(pe||ie||se)throw pe||ie||se;return json({proposal,items:items||[],signature:signature||null});}if(req.method==="POST"&&!id){if(!await allowed("crm.write"))return json({error:"Sem permissão para criar propostas."},403);const {data,error}=await client.rpc("create_commercial_proposal",{p_title:String(body.title||""),p_client_name:String(body.client_name||""),p_client_id:body.client_id||null,p_opportunity_id:body.opportunity_id||null,p_valid_until:body.valid_until||null,p_discount:Number(body.discount||0),p_notes:String(body.notes||""),p_terms:String(body.terms||""),p_scope:String(body.scope||""),p_payment_method:String(body.payment_method||""),p_delivery_days:body.delivery_days?Number(body.delivery_days):null,p_start_forecast:body.start_forecast||null,p_warranty_days:body.warranty_days?Number(body.warranty_days):null,p_payment_terms:String(body.payment_terms||""),p_internal_notes:String(body.internal_notes||""),p_template_id:body.template_id||null,p_items:Array.isArray(body.items)?body.items:[]});if(error)return json({error:error.message||"Não foi possível criar a proposta."},400);const proposalId=data?.proposal?.id;if(proposalId){const documentKind=body.document_kind==="budget"?"budget":"proposal";const {data:updated,error:updateError}=await client.from("proposals").update({document_kind:documentKind}).eq("tenant_id",tenantId).eq("id",proposalId).select().single();if(updateError)throw updateError;if(data?.proposal)data.proposal=updated;}return json(data,201);}const approve=path.match(/^\/proposals\/([0-9a-f-]+)\/approve$/i);if(approve&&req.method==="POST"){if(!await allowed("crm.write"))return json({error:"Sem permissão para aprovar propostas."},403);const {data,error}=await client.rpc("approve_proposal",{p_proposal_id:approve[1]});if(error)return json({error:error.message||"Não foi possível aprovar a proposta."},400);const {data:contract,error:contractError}=await client.rpc("create_contract_snapshot",{p_proposal_id:approve[1]});if(contractError)return json({error:contractError.message||"Proposta aprovada, mas não foi possível gerar o contrato versionado."},500);await client.from("audit_logs").insert({tenant_id:tenantId,actor_id:userData.user.id,action:"commercial.contract.create",entity_type:"commercial_contract",entity_id:contract.id,metadata:{proposal_id:approve[1],contract_number:contract.contract_number,version:contract.version}});return json({approval:data,contract});}const sign=path.match(/^\/proposals\/([0-9a-f-]+)\/sign$/i);if(sign&&req.method==="POST"){if(!await allowed("crm.write"))return json({error:"Sem permissão para assinar propostas."},403);const signerName=String(body.signer_name||"").trim(),signatureData=String(body.signature_data||"");if(!signerName)return json({error:"Informe o nome do assinante."},400);if(!signatureData.startsWith("data:image/")||signatureData.length<100||signatureData.length>1500000)return json({error:"Assinatura digital inválida ou muito grande."},400);const {data:proposal}=await client.from("proposals").select("id,status").eq("tenant_id",tenantId).eq("id",sign[1]).maybeSingle();if(!proposal)return json({error:"Proposta não encontrada."},404);const payload={tenant_id:tenantId,proposal_id:proposal.id,signer_name:signerName,signer_tax_id:String(body.signer_tax_id||""),signature_data:signatureData,witness_1_name:String(body.witness_1_name||""),witness_1_tax_id:String(body.witness_1_tax_id||""),witness_2_name:String(body.witness_2_name||""),witness_2_tax_id:String(body.witness_2_tax_id||""),source:String(body.source||"internal"),signed_by_user_id:userData.user.id,signed_at:new Date().toISOString(),metadata:{user_agent:req.headers.get("user-agent")||""}};const {data:signature,error}=await client.from("proposal_signatures").upsert(payload,{onConflict:"proposal_id"}).select().single();if(error)throw error;await client.from("proposals").update({signed_at:signature.signed_at,accepted_at:signature.signed_at,acceptance_name:signerName,acceptance_tax_id:String(body.signer_tax_id||""),acceptance_source:String(body.source||"internal"),status:proposal.status==="draft"?"signed":proposal.status}).eq("tenant_id",tenantId).eq("id",proposal.id);let {data:contract}=await client.from("commercial_contracts").select("*").eq("tenant_id",tenantId).eq("proposal_id",proposal.id).is("archived_at",null).order("version",{ascending:false}).limit(1).maybeSingle();if(!contract){const snapshot=await client.rpc("create_contract_snapshot",{p_proposal_id:proposal.id});if(snapshot.error)throw snapshot.error;contract=snapshot.data;}if(contract?.id){const {error:contractSignError}=await client.from("commercial_contracts").update({signer_name:signerName,signer_tax_id:String(body.signer_tax_id||""),signature_data:signatureData,signed_at:signature.signed_at,acceptance_source:String(body.source||"internal"),status:"signed",updated_at:new Date().toISOString()}).eq("tenant_id",tenantId).eq("id",contract.id);if(contractSignError)throw contractSignError;await client.from("audit_logs").insert({tenant_id:tenantId,actor_id:userData.user.id,action:"commercial.contract.sign",entity_type:"commercial_contract",entity_id:contract.id,metadata:{proposal_id:proposal.id,signer:signerName,source:String(body.source||"internal")}});}return json({...signature,contract_id:contract?.id||null},201);}if(req.method==="PUT"&&id){if(!await allowed("crm.write"))return json({error:"Sem permissão para editar propostas."},403);const {data,error}=await client.rpc("update_commercial_proposal",{p_proposal_id:id,p_title:String(body.title||""),p_client_name:String(body.client_name||""),p_client_id:body.client_id||null,p_opportunity_id:body.opportunity_id||null,p_valid_until:body.valid_until||null,p_discount:Number(body.discount||0),p_notes:String(body.notes||""),p_terms:String(body.terms||""),p_scope:String(body.scope||""),p_payment_method:String(body.payment_method||""),p_delivery_days:body.delivery_days?Number(body.delivery_days):null,p_start_forecast:body.start_forecast||null,p_warranty_days:body.warranty_days?Number(body.warranty_days):null,p_payment_terms:String(body.payment_terms||""),p_internal_notes:String(body.internal_notes||""),p_template_id:body.template_id||null,p_items:Array.isArray(body.items)?body.items:[]});if(error)return json({error:error.message||"Não foi possível salvar a proposta."},400);const documentKind=body.document_kind==="budget"?"budget":"proposal";const {data:updated,error:updateError}=await client.from("proposals").update({document_kind:documentKind}).eq("tenant_id",tenantId).eq("id",id).select().single();if(updateError)throw updateError;if(data?.proposal)data.proposal=updated;return json(data);}const archive=path.match(/^\/proposals\/([0-9a-f-]+)\/archive$/i);if(archive&&req.method==="POST"){if(!await allowed("crm.write"))return json({error:"Sem permissão para arquivar propostas."},403);const {error}=await client.from("proposals").update({archived_at:new Date().toISOString()}).eq("tenant_id",tenantId).eq("id",archive[1]);if(error)throw error;return json({ok:true});}const restore=path.match(/^\/proposals\/([0-9a-f-]+)\/restore$/i);if(restore&&req.method==="POST"){if(!await allowed("crm.write"))return json({error:"Sem permissão para restaurar propostas."},403);const {error}=await client.from("proposals").update({archived_at:null}).eq("tenant_id",tenantId).eq("id",restore[1]);if(error)throw error;return json({ok:true});}if(req.method==="DELETE"&&id){if(!await allowed("crm.write"))return json({error:"Sem permissão para excluir propostas."},403);const {data:current,error:readError}=await client.from("proposals").select("id,status,signed_at,title").eq("tenant_id",tenantId).eq("id",id).maybeSingle();if(readError)throw readError;if(!current)return json({error:"Proposta não encontrada."},404);if(current.signed_at||["approved","signed"].includes(String(current.status||"").toLowerCase()))return json({error:"Documento aprovado ou assinado deve ser arquivado, não excluído."},409);const {error}=await client.from("proposals").delete().eq("tenant_id",tenantId).eq("id",id);if(error)throw error;return json({ok:true});}}
if(root==="contracts"){
  if(req.method==="GET"&&!id){
    if(!await allowed("crm.read"))return json({error:"Sem permissão para contratos."},403);
    const {data,error}=await client.from("commercial_contracts").select("*").eq("tenant_id",tenantId).is("archived_at",null).order("created_at",{ascending:false});
    if(error)throw error;return json(data||[]);
  }
  if(req.method==="GET"&&id==="archived"){
    if(!await allowed("crm.read"))return json({error:"Sem permissão para contratos."},403);
    const {data,error}=await client.from("commercial_contracts").select("*").eq("tenant_id",tenantId).not("archived_at","is",null).order("archived_at",{ascending:false});
    if(error)throw error;return json(data||[]);
  }
  if(req.method==="POST"&&id==="sync"){
    if(!await allowed("crm.write"))return json({error:"Sem permissão para sincronizar contratos."},403);
    const [{data:existing,error:existingError},{data:eligible,error:eligibleError}]=await Promise.all([
      client.from("commercial_contracts").select("proposal_id").eq("tenant_id",tenantId),
      client.from("proposals").select("id,status,signed_at").eq("tenant_id",tenantId).is("archived_at",null)
    ]);
    if(existingError||eligibleError)throw existingError||eligibleError;
    const known=new Set((existing||[]).map((x:any)=>x.proposal_id).filter(Boolean));
    const pending=(eligible||[]).filter((p:any)=>(p.signed_at||["approved","signed"].includes(String(p.status||"").toLowerCase()))&&!known.has(p.id));
    const created:any[]=[];
    const failed:any[]=[];
    for(const proposal of pending){
      const {data,error}=await client.rpc("create_contract_snapshot",{p_proposal_id:proposal.id});
      if(error){failed.push({proposal_id:proposal.id,error:error.message});continue;}
      created.push(data);
      await client.from("audit_logs").insert({tenant_id:tenantId,actor_id:userData.user.id,action:"commercial.contract.sync",entity_type:"commercial_contract",entity_id:data.id,metadata:{proposal_id:proposal.id,contract_number:data.contract_number,version:data.version}});
    }
    return json({created,failed,scanned:(eligible||[]).length});
  }
  const fromProposal=path.match(/^\/contracts\/from-proposal\/([0-9a-f-]+)$/i);
  if(fromProposal&&req.method==="POST"){
    if(!await allowed("crm.write"))return json({error:"Sem permissão para gerar contratos."},403);
    const {data,error}=await client.rpc("create_contract_snapshot",{p_proposal_id:fromProposal[1]});
    if(error)return json({error:error.message||"Não foi possível gerar o contrato."},400);
    await client.from("audit_logs").insert({tenant_id:tenantId,actor_id:userData.user.id,action:"commercial.contract.create",entity_type:"commercial_contract",entity_id:data.id,metadata:{proposal_id:fromProposal[1],contract_number:data.contract_number,version:data.version}});
    return json(data,201);
  }
  const archiveContract=path.match(/^\/contracts\/([0-9a-f-]+)\/archive$/i);
  if(archiveContract&&req.method==="POST"){
    if(!await allowed("crm.write"))return json({error:"Sem permissão para arquivar contratos."},403);
    const {error}=await client.from("commercial_contracts").update({archived_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("tenant_id",tenantId).eq("id",archiveContract[1]);
    if(error)throw error;return json({ok:true});
  }
  const restoreContract=path.match(/^\/contracts\/([0-9a-f-]+)\/restore$/i);
  if(restoreContract&&req.method==="POST"){
    if(!await allowed("crm.write"))return json({error:"Sem permissão para restaurar contratos."},403);
    const {error}=await client.from("commercial_contracts").update({archived_at:null,updated_at:new Date().toISOString()}).eq("tenant_id",tenantId).eq("id",restoreContract[1]);
    if(error)throw error;return json({ok:true});
  }
  if(req.method==="PUT"&&id){
    if(!await allowed("crm.write"))return json({error:"Sem permissão para atualizar contratos."},403);
    const allowedStatus=new Set(["draft","signed","active","expired","cancelled"]);
    const allowedRenewal=new Set(["none","manual","automatic"]);
    const changes:any={updated_at:new Date().toISOString()};
    if(body.status!==undefined){
      const next=String(body.status||"").toLowerCase();
      if(!allowedStatus.has(next))return json({error:"Status contratual inválido."},400);
      changes.status=next;
    }
    if(body.effective_start!==undefined)changes.effective_start=body.effective_start||null;
    if(body.effective_end!==undefined)changes.effective_end=body.effective_end||null;
    if(body.renewal_mode!==undefined){
      const mode=String(body.renewal_mode||"manual").toLowerCase();
      if(!allowedRenewal.has(mode))return json({error:"Modo de renovação inválido."},400);
      changes.renewal_mode=mode;
    }
    if(body.renewal_notice_days!==undefined){
      const days=Math.max(0,Math.min(365,Number(body.renewal_notice_days)||0));
      changes.renewal_notice_days=days;
    }
    if(body.owner_name!==undefined)changes.owner_name=String(body.owner_name||"").trim();
    if(body.next_action_at!==undefined)changes.next_action_at=body.next_action_at||null;
    if(body.next_action_note!==undefined)changes.next_action_note=String(body.next_action_note||"").trim();
    const {data,error}=await client.from("commercial_contracts").update(changes).eq("tenant_id",tenantId).eq("id",id).select().single();
    if(error)throw error;
    await client.from("audit_logs").insert({tenant_id:tenantId,actor_id:userData.user.id,action:"commercial.contract.lifecycle.update",entity_type:"commercial_contract",entity_id:id,metadata:changes});
    return json(data);
  }
  if(req.method==="GET"&&id){
    if(!await allowed("crm.read"))return json({error:"Sem permissão para contratos."},403);
    const {data,error}=await client.from("commercial_contracts").select("*").eq("tenant_id",tenantId).eq("id",id).single();
    if(error)throw error;return json(data);
  }
  if(req.method==="DELETE"&&id){
    if(!await allowed("crm.write"))return json({error:"Sem permissão para excluir contratos."},403);
    const {data:current,error:readError}=await client.from("commercial_contracts").select("id,status,signed_at,contract_number").eq("tenant_id",tenantId).eq("id",id).maybeSingle();
    if(readError)throw readError;if(!current)return json({error:"Contrato não encontrado."},404);
    if(current.signed_at||["signed","active","expired","cancelled"].includes(String(current.status||"").toLowerCase()))return json({error:"Contrato com histórico operacional deve ser preservado e arquivado, não excluído."},409);
    const {error}=await client.from("commercial_contracts").delete().eq("tenant_id",tenantId).eq("id",id);
    if(error)throw error;return json({ok:true});
  }
}
if(root==="service-orders"){const validOSStatuses=new Set(["open","scheduled","in_progress","waiting","done","cancelled"]);const normalizeOSStatus=(raw:any)=>String(raw||"open")==="completed"?"done":String(raw||"open");if(req.method==="GET"&&!id){if(!await allowed("support.read"))return json({error:"Sem permissão para OS."},403);const {data,error}=await client.from("service_orders").select("*").eq("tenant_id",tenantId).order("created_at",{ascending:false});if(error)throw error;return json(data||[]);}if(req.method==="POST"&&!id){if(!await allowed("support.write"))return json({error:"Sem permissão para criar OS."},403);const payload={tenant_id:tenantId,client_id:body.client_id||null,ticket_id:body.ticket_id||null,project_id:body.project_id||null,title:String(body.title||"").trim(),client_name:String(body.client_name||"").trim(),status:body.status||"open",technician:String(body.technician||""),scheduled_at:body.scheduled_at||null,service_address:body.service_address||{},problem_reported:String(body.problem_reported||""),diagnosis:String(body.diagnosis||""),solution:String(body.solution||""),notes:String(body.notes||"")};payload.status=normalizeOSStatus(payload.status);if(!validOSStatuses.has(payload.status))return json({error:"Status da OS inválido."},400);if(!payload.title||!payload.client_name)return json({error:"Título e cliente são obrigatórios."},400);const {data,error}=await client.from("service_orders").insert(payload).select().single();if(error)throw error;return json(data,201);}if(req.method==="PUT"&&id){if(!await allowed("support.write"))return json({error:"Sem permissão para editar OS."},403);const changes:any={};for(const key of ["title","client_name","status","technician","scheduled_at","service_address","problem_reported","diagnosis","solution","notes"])if(body[key]!==undefined)changes[key]=body[key];if(changes.status!==undefined){changes.status=normalizeOSStatus(changes.status);if(!validOSStatuses.has(changes.status))return json({error:"Status da OS inválido."},400);}const {data,error}=await client.from("service_orders").update(changes).eq("tenant_id",tenantId).eq("id",id).select().single();if(error)throw error;return json(data);}if(req.method==="DELETE"&&id){if(!await allowed("support.write"))return json({error:"Sem permissão para excluir OS."},403);const {data:current,error:readError}=await client.from("service_orders").select("id,status,number,title").eq("tenant_id",tenantId).eq("id",id).maybeSingle();if(readError)throw readError;if(!current)return json({error:"OS não encontrada."},404);if(["completed","done"].includes(String(current.status||"").toLowerCase()))return json({error:"OS concluída não pode ser excluída. Altere o status ou preserve o histórico técnico."},409);const {error}=await client.from("service_orders").delete().eq("tenant_id",tenantId).eq("id",id);if(error)throw error;return json({ok:true});}}
return json({error:"Rota não encontrada."},404);}catch(e){return json({error:(e as Error).message||"Erro interno de documentos comerciais."},500);}});