import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import {productDetails,validSlot} from "./products.ts";
import {commercialTerms} from "./commercial-terms.ts";
import {createClient} from "https://esm.sh/@supabase/supabase-js@2";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"GET,POST,OPTIONS"};
const json=(v:unknown,s=200)=>new Response(JSON.stringify(v),{status:s,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const hash=async(t:string)=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(t)))).map(x=>x.toString(16).padStart(2,"0")).join("");
const TEMPLATE=[["Shopify e pagamento","Conta Shopify criada"],["Shopify e pagamento","Ativar a subscrição do plano Basic"],["Shopify e pagamento","Autorizar o acesso de colaborador da ATR Studio"],["Shopify e pagamento","Confirmar o pagamento inicial da proposta"],["Domínio","Verificar a disponibilidade de davidjones.com e davidjones.pt"],["Domínio","Escolher e registar o domínio em nome do cliente"],["Domínio","Disponibilizar acesso delegado para a ATR ligar o domínio à Shopify"],["Instagram e Facebook","Identificar a página Facebook e a conta Instagram da loja"],["Instagram e Facebook","Confirmar que o Instagram é uma conta profissional"],["Instagram e Facebook","Conceder acesso aos ativos pelo portefólio empresarial Meta"],["Instagram e Facebook","Disponibilizar o catálogo existente, caso exista"],["Materiais","Disponibilizar o link da pasta Google Drive ao cliente"],["Materiais","Enviar o logótipo David Jones Europa em alta resolução"],["Materiais","Selecionar os dez produtos iniciais"],["Materiais","Criar uma subpasta por produto, identificada pelo nome ou referência"],["Materiais","Preencher a ficha de cada produto e carregar as fotografias na subpasta"],["Dados fiscais e pagamentos","Indicar o nome fiscal do titular ou empresa"],["Dados fiscais e pagamentos","Indicar o NIF/NIPC"],["Dados fiscais e pagamentos","Indicar a morada comercial completa"],["Dados fiscais e pagamentos","Preencher os dados bancários diretamente na Shopify"],["Dados fiscais e pagamentos","Enviar à Shopify os documentos solicitados para validar os pagamentos"],["Dados fiscais e pagamentos","Confirmar o enquadramento de IVA com o contabilista"],["Entregas e devoluções","Definir a morada de expedição"],["Entregas e devoluções","Definir a morada para devoluções"],["Entregas e devoluções","Escolher a transportadora"],["Entregas e devoluções","Definir portes e prazos para Portugal continental"],["Entregas e devoluções","Definir portes e prazos para Madeira e Açores"],["Entregas e devoluções","Definir eventual condição de portes gratuitos"],["Entregas e devoluções","Aprovar as políticas e condições da loja"],["Contactos","Confirmar o e-mail davidjonesvendas@gmail.com"],["Contactos","Confirmar o telefone +351 932 454 907"],["Contactos","Definir o horário de atendimento"]];
Deno.serve(async req=>{if(req.method==="OPTIONS")return new Response("ok",{headers:cors});try{
 const u=new URL(req.url),action=u.searchParams.get("action")||"view";
 if(["create","revoke","seed-david-jones","list-extras","update-extra"].includes(action)){
  const bearer=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
  const {data:{user}}=await db.auth.getUser(bearer);if(!user)return json({error:"Login administrativo obrigatório"},401);
  const b=await req.json(),projectId=String(b.project_id||"");if(!uuid.test(projectId))return json({error:"Projeto inválido"},400);
  const {data:project}=await db.from("projects").select("id,tenant_id,client_id").eq("id",projectId).maybeSingle();
  if(!project?.client_id)return json({error:"Vincule um cliente ao projeto primeiro"},409);
  const {data:membership}=await db.from("tenant_memberships").select("role").eq("tenant_id",project.tenant_id).eq("user_id",user.id).eq("is_active",true).maybeSingle();
  const {data:profile}=await db.from("profiles").select("is_super_admin").eq("id",user.id).maybeSingle();
  if(!profile?.is_super_admin&&!membership?.role?.match(/^(owner|admin|manager)$/))return json({error:"Sem permissão administrativa"},403);
  if(action==="list-extras"){const {data,error}=await db.from("project_extra_service_requests").select("id,service_key,status,created_at").match({project_id:project.id,tenant_id:project.tenant_id,client_id:project.client_id}).order("created_at",{ascending:false});if(error)throw error;return json({requests:data||[]});}
  if(action==="update-extra"){const status=String(b.status||""),id=String(b.id||"");if(!uuid.test(id)||!["requested","quoted","contracted","declined"].includes(status))return json({error:"Dados inválidos"},400);const {data,error}=await db.from("project_extra_service_requests").update({status,updated_at:new Date().toISOString()}).match({id,project_id:project.id,tenant_id:project.tenant_id,client_id:project.client_id}).select("id").maybeSingle();if(error)throw error;if(!data)return json({error:"Solicitação não encontrada"},404);return json({ok:true});}
  if(action==="seed-david-jones"){const {count,error:ce}=await db.from("project_portal_tasks").select("id",{head:true,count:"exact"}).eq("project_id",project.id);if(ce)throw ce;if(count)return json({error:"Já existem tarefas neste projeto; importação bloqueada para evitar duplicidade"},409);const tasks=TEMPLATE.map(([category,title],i)=>({tenant_id:project.tenant_id,client_id:project.client_id,project_id:project.id,category,title,assignee:i===11?"ATR Studio":"Cliente",due_date:i===11?"2026-11-23":i<11?"2026-11-24":"2026-11-25",sort_order:i+1}));const {error:te}=await db.from("project_portal_tasks").insert(tasks);if(te)throw te;const {error:pe}=await db.from("project_portal_product_slots").insert(Array.from({length:10},(_,i)=>({tenant_id:project.tenant_id,client_id:project.client_id,project_id:project.id,slot:i+1})));if(pe)throw pe;return json({ok:true,tasks:tasks.length});}
  if(action==="revoke"){const {error}=await db.from("project_guest_links").update({revoked_at:new Date().toISOString()}).eq("project_id",project.id).is("revoked_at",null);if(error)throw error;return json({ok:true});}
  await db.from("project_guest_links").update({revoked_at:new Date().toISOString()}).eq("project_id",project.id).is("revoked_at",null);
  const raw=Array.from(crypto.getRandomValues(new Uint8Array(32))).map(x=>x.toString(16).padStart(2,"0")).join("");
  const expires=new Date(Date.now()+7*86400000).toISOString();
  const {error}=await db.from("project_guest_links").insert({tenant_id:project.tenant_id,client_id:project.client_id,project_id:project.id,token_hash:await hash(raw),expires_at:expires,created_by:user.id});
  if(error)throw error;return json({token:raw,expires_at:expires});
 }
 const raw=String(u.searchParams.get("token")||"");if(!/^[0-9a-f]{64}$/.test(raw))return json({error:"Link inválido"},403);
 const {data:link}=await db.from("project_guest_links").select("*").eq("token_hash",await hash(raw)).is("revoked_at",null).gt("expires_at",new Date().toISOString()).maybeSingle();
 if(!link)return json({error:"Link expirado ou revogado"},403);
 const scope={project_id:link.project_id,tenant_id:link.tenant_id,client_id:link.client_id};
 const {data:project}=await db.from("projects").select("id,name,status,start_date,end_date,client_id,tenant_id").match({id:link.project_id,client_id:link.client_id,tenant_id:link.tenant_id}).maybeSingle();
 if(!project)return json({error:"Projeto indisponível"},404);
 if(req.method==="GET"){
  const [stages,messages,files]=await Promise.all(["project_portal_stages","project_portal_messages","project_portal_files"].map(t=>db.from(t).select("*").match(scope).order(t==="project_portal_stages"?"sort_order":"created_at",{ascending:true}).limit(200)));
  if(stages.error||messages.error||files.error)throw stages.error||messages.error||files.error;
  const [tasks,products]=await Promise.all([db.from("project_portal_tasks").select("*").match(scope).order("sort_order"),db.from("project_portal_product_slots").select("*").match(scope).order("slot").limit(10000)]);if(tasks.error||products.error)throw tasks.error||products.error;
  const {data:extraServices,error:extrasError}=await db.from("project_extra_service_requests").select("service_key,status,created_at").match(scope);if(extrasError)throw extrasError;
  const signed=await Promise.all((files.data||[]).map(async(f:any)=>({id:f.id,filename:f.filename,mime_type:f.mime_type,product_slot:f.product_slot,can_edit:f.guest_link_id===link.id,url:(await db.storage.from("project-portal-files").createSignedUrl(f.storage_path,120)).data?.signedUrl||null})));
  return json({project,commercial_terms:commercialTerms(project),extra_services:extraServices||[],tasks:tasks.data||[],products:products.data||[],stages:stages.data,messages:(messages.data||[]).map((m:any)=>({id:m.id,body:m.body,channel:m.channel,created_at:m.created_at})),files:signed,expires_at:link.expires_at});
 }
 if(req.method==="POST"&&action==="request-extra-service"){
  const b=await req.json(),key=String(b.service_key||"");
  if(!["meta_instagram","ga4","google_ads","seo_search_console","monitoring"].includes(key))return json({error:"Serviço inválido"},400);
  const {data:existing,error:lookupError}=await db.from("project_extra_service_requests").select("id,status").match({...scope,service_key:key}).maybeSingle();
  if(lookupError)throw lookupError;
  if(existing)return json({ok:true,status:existing.status,already_requested:true});
  const {error}=await db.from("project_extra_service_requests").insert({...scope,service_key:key,guest_link_id:link.id,status:"requested"});
  if(error){if(error.code==="23505")return json({ok:true,already_requested:true});throw error;}
  return json({ok:true,status:"requested"},201);
 }
 if(req.method==="POST"&&["rename-file","delete-file"].includes(action)){
  const b=await req.json(),id=String(b.id||"");
  if(!uuid.test(id))return json({error:"Arquivo inválido"},400);
  const {data:file,error:lookupError}=await db.from("project_portal_files").select("id,storage_path,guest_link_id").match({...scope,id,guest_link_id:link.id}).maybeSingle();
  if(lookupError)throw lookupError;
  if(!file)return json({error:"Só é permitido alterar arquivos enviados por este convite"},403);
  if(action==="rename-file"){
   const filename=String(b.filename||"").trim().replace(/[\\/\x00-\x1f]/g,"").slice(0,150);
   if(filename.length<2||!filename.includes("."))return json({error:"Nome de arquivo inválido"},400);
   const {error}=await db.from("project_portal_files").update({filename}).match({...scope,id,guest_link_id:link.id});
   if(error)throw error;return json({ok:true});
  }
  const {error:deleteError}=await db.from("project_portal_files").delete().match({...scope,id,guest_link_id:link.id});
  if(deleteError)throw deleteError;
  const {error:removeError}=await db.storage.from("project-portal-files").remove([file.storage_path]);
  if(removeError){console.error("orphaned-private-object",file.storage_path,removeError);return json({ok:true,storage_cleanup_pending:true});}
  return json({ok:true});
 }
 if(req.method==="POST"&&action==="upload"){
  const sizeLimit=5*1024*1024;
  const contentLength=Number(req.headers.get("content-length")||0);
  if(contentLength>sizeLimit+20000)return json({error:"Limite de 5 MB por arquivo"},413);
  const form=await req.formData(),file=form.get("file");const slotRaw=form.get("product_slot");const productSlot=slotRaw===null?null:Number(slotRaw);if(productSlot!==null&&(!Number.isInteger(productSlot)||productSlot<1||productSlot>2147483647))return json({error:"Produto inválido"},400);
  if(productSlot!==null){const {data:p,error:pe}=await db.from("project_portal_product_slots").select("id").match({...scope,slot:productSlot}).maybeSingle();if(pe)throw pe;if(!p)return json({error:"Produto não encontrado neste projeto"},404);}
  if(!(file instanceof File))return json({error:"Selecione um arquivo"},400);
  const allowed=["application/pdf","image/jpeg","image/png","image/webp","text/plain"];
  if(file.size===0||file.size>sizeLimit||!allowed.includes(file.type))return json({error:"Arquivo inválido. Envie PDF, JPG, PNG, WEBP ou TXT com até 5 MB."},400);
  const original=file.name.replace(/[\\/\x00-\x1f]/g,"").slice(0,150)||"arquivo";
  const ext=({"application/pdf":"pdf","image/jpeg":"jpg","image/png":"png","image/webp":"webp","text/plain":"txt"} as Record<string,string>)[file.type];
  const path=`${link.tenant_id}/${link.client_id}/${link.project_id}/${crypto.randomUUID()}.${ext}`;
  const {error:uploadError}=await db.storage.from("project-portal-files").upload(path,file,{contentType:file.type,upsert:false});
  if(uploadError)throw uploadError;
  const {data:record,error:dbError}=await db.from("project_portal_files").insert({...scope,user_id:null,guest_link_id:link.id,storage_path:path,filename:original,mime_type:file.type,size_bytes:file.size,product_slot:productSlot}).select("id").single();
  if(dbError){await db.storage.from("project-portal-files").remove([path]);throw dbError;}
  return json({ok:true,id:record.id},201);
 }
 if(req.method==="POST"&&action==="task"){const b=await req.json();if(!uuid.test(String(b.id||""))||!["pending","in_progress","done","in_review","editing","approved"].includes(b.status))return json({error:"Estado inválido"},400);const {data,error}=await db.from("project_portal_tasks").update({status:b.status,updated_at:new Date().toISOString()}).match({...scope,id:b.id}).select("id").maybeSingle();if(error)throw error;if(!data)return json({error:"Tarefa não encontrada"},404);return json({ok:true});}
 if(req.method==="POST"&&action==="product-create"){
  const b=await req.json();let details;try{details=productDetails(b);}catch(e){return json({error:(e as Error).message},400);}
  const requestId=b.request_id||null;if(requestId&&!uuid.test(String(requestId)))return json({error:"Identificador de cadastro inválido"},400);
  const existing=async()=>{if(!requestId)return null;const {data,error}=await db.from("project_portal_product_slots").select("*").match({...scope,request_id:requestId}).maybeSingle();if(error)throw error;return data;};
  const prior=await existing();if(prior)return json({ok:true,product:prior,already_saved:true});
  for(let attempt=0;attempt<4;attempt++){
   const {data:latest,error:lookup}=await db.from("project_portal_product_slots").select("slot").match(scope).order("slot",{ascending:false}).limit(1);if(lookup)throw lookup;
   const slot=(latest?.[0]?.slot||0)+1;if(!validSlot(slot))return json({error:"Limite de numeração atingido"},409);
   const {data,error}=await db.from("project_portal_product_slots").insert({...scope,slot,request_id:requestId,product_data:details,completed:false}).select("*").single();
   if(!error)return json({ok:true,product:data},201);if(error.code!=="23505")throw error;
   const saved=await existing();if(saved)return json({ok:true,product:saved,already_saved:true});
  }
  return json({error:"Conflito ao numerar produto. Tente novamente"},409);
 }
 if(req.method==="POST"&&["product-details","product-delete","product"].includes(action)){
  const b=await req.json();if(!validSlot(b.slot))return json({error:"Produto inválido"},400);
  const {data:current,error:readError}=await db.from("project_portal_product_slots").select("*").match({...scope,slot:b.slot}).maybeSingle();if(readError)throw readError;if(!current)return json({error:"Produto não encontrado neste projeto"},404);
  if(b.expected_updated_at&&b.expected_updated_at!==current.updated_at)return json({error:"Esta ficha foi alterada em outra sessão. Atualize os dados antes de guardar."},409);
  const match={...scope,slot:b.slot,updated_at:current.updated_at};
  if(action==="product-delete"){
   const {count,error:fe}=await db.from("project_portal_files").select("id",{count:"exact",head:true}).match({...scope,product_slot:b.slot});if(fe)throw fe;if(count)return json({error:"O produto tem arquivos vinculados. Remova os arquivos antes de excluir a ficha."},409);
   const {data,error}=await db.from("project_portal_product_slots").delete().match(match).select("id").maybeSingle();if(error)throw error;if(!data)return json({error:"O produto foi alterado durante a exclusão. Atualize a página."},409);return json({ok:true});
  }
  let payload;
  if(action==="product-details"){
   let details;try{details=productDetails(b,current.product_data||{});}catch(e){return json({error:(e as Error).message},400);}
   payload={product_data:details,completed:false,updated_at:new Date().toISOString()};
  }else{
   if(typeof b.completed!=="boolean")return json({error:"Estado da ficha inválido"},400);
   if(b.completed){
    if(!String(current.product_data?.model||'').trim())return json({error:"Guarde o nome do produto antes de concluir a ficha."},400);
    const {count,error:fe}=await db.from("project_portal_files").select("id",{head:true,count:"exact"}).match({...scope,product_slot:b.slot}).like("mime_type","image/%");if(fe)throw fe;if(!count)return json({error:"Adicione ao menos uma fotografia antes de concluir a ficha."},400);
   }
   payload={completed:b.completed,updated_at:new Date().toISOString()};
  }
  const {data,error}=await db.from("project_portal_product_slots").update(payload).match(match).select("*").maybeSingle();if(error)throw error;if(!data)return json({error:"A ficha mudou durante o salvamento. Atualize antes de tentar novamente."},409);return json({ok:true,product:data});
 }
 if(req.method==="POST"&&action==="message"&&link.allow_messages){
  const b=await req.json(),body=String(b.body||"").trim(),channel=String(b.channel||"geral");
  if(!body||body.length>4000||!["geral","cronograma","materiais","aprovacoes"].includes(channel))return json({error:"Mensagem inválida"},400);
  const {error}=await db.from("project_portal_messages").insert({...scope,body,channel,user_id:null,guest_link_id:link.id});
  if(error)throw error;return json({ok:true},201);
 }
 return json({error:"Operação não permitida"},405);
 }catch(e){console.error("project-guest",e);return json({error:"Falha no acesso"},500)}});

