import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";
import { privateProjectFilePath,publicProposalStatuses } from "../_shared/portal-policy.mjs";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization,content-type","Access-Control-Allow-Methods":"GET,POST,PATCH,DELETE,OPTIONS"};
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"private, no-store"}});
const db=createClient(Deno.env.get("SUPABASE_URL")!,Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,{auth:{persistSession:false,autoRefreshToken:false}});
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 try{
 const token=(req.headers.get("authorization")||"").replace(/^Bearer /i,"");
 const {data:{user},error:authError}=await db.auth.getUser(token);
 if(authError||!user)return json({error:"Sessão inválida"},401);
 const url=new URL(req.url),projectId=url.searchParams.get("project_id")||"";
 if(!uuid.test(projectId))return json({error:"Projeto inválido"},400);
 const {data:project,error:projectError}=await db.from("projects").select("id,tenant_id,client_id,name,status,start_date,end_date").eq("id",projectId).maybeSingle();
 if(projectError)throw projectError;
 if(!project||!project.client_id)return json({error:"Projeto sem cliente vinculado"},404);
 const {data:memberships,error:memberError}=await db.from("tenant_memberships").select("role,is_active").eq("user_id",user.id).eq("tenant_id",project.tenant_id).eq("is_active",true);
 if(memberError)throw memberError;
 const member=(memberships||[]).find((m:any)=>m.role!=="client");
 const {data:links,error:linkError}=await db.from("client_user_links").select("id,permissions").eq("user_id",user.id).eq("tenant_id",project.tenant_id).eq("client_id",project.client_id).eq("is_active",true);
 if(linkError)throw linkError;
 const isClient=(memberships||[]).some((m:any)=>m.role==="client")&&(links||[]).some((link:any)=>link.permissions?.["portal.projects.read"]===true);
 const canEditTasks=(memberships||[]).some((m:any)=>["owner","admin","manager"].includes(m.role));
 const canReadTasks=!!member||(isClient&&(links||[]).some((link:any)=>link.permissions?.["portal.tasks.read"]===true));
 if(!member&&!isClient)return json({error:"Acesso negado ao projeto"},403);
 const {data:clientRecord,error:clientError}=await db.from("clients").select("id").eq("id",project.client_id).eq("tenant_id",project.tenant_id).maybeSingle();
 if(clientError)throw clientError;
 if(!clientRecord)return json({error:"Vínculo ao cadastro não confirmado"},404);
 const scope={tenant_id:project.tenant_id,client_id:project.client_id,project_id:project.id};
 const kind=url.searchParams.get("kind")||"overview";
 const table=kind==="stages"?"project_portal_stages":kind==="messages"?"project_portal_messages":kind==="files"?"project_portal_files":"";
 if(req.method==="GET"){
  if(kind==="commercial"){
   const canReadCommercial=(memberships||[]).some((m:any)=>["owner","admin","manager"].includes(m.role))||(isClient&&(links||[]).some((link:any)=>link.permissions?.["portal.proposals.read"]===true));
   if(!canReadCommercial)return json({error:"Seu acesso não permite consultar documentos comerciais"},403);
   const commercialScope={tenant_id:project.tenant_id,client_id:project.client_id};
   const [proposals,contracts]=await Promise.all([
    db.from("proposals").select("id,number,title,document_kind,status,valid_until,total,currency,installments,scope,approved_at,accepted_at,signed_at").match(commercialScope).is("archived_at",null).in("status",publicProposalStatuses).order("created_at",{ascending:false}),
    db.from("commercial_contracts").select("id,proposal_id,contract_number,version,title,status,scope,items,total,effective_start,effective_end,signed_at,source_snapshot").match(commercialScope).is("archived_at",null).in("status",["active","signed"]).order("version",{ascending:false})
   ]);
   if(proposals.error||contracts.error)throw proposals.error||contracts.error;
   const proposalRows=proposals.data||[],contractRows=contracts.data||[];
   const proposalIds=proposalRows.map(p=>p.id),contractIds=contractRows.map(c=>c.id);
   const [items,services]=await Promise.all([
    proposalIds.length?db.from("proposal_items").select("id,proposal_id,description,quantity,total,sort_order").eq("tenant_id",project.tenant_id).in("proposal_id",proposalIds).order("sort_order"):Promise.resolve({data:[],error:null}),
    contractIds.length?db.from("contract_services").select("id,contract_id,service_name,service_type,domain").eq("tenant_id",project.tenant_id).in("contract_id",contractIds):Promise.resolve({data:[],error:null})
   ]);
   if(items.error||services.error)throw items.error||services.error;
   const itemFields=(item:any)=>({description:String(item?.description||""),quantity:item?.quantity??null,total:item?.total??null});
   const seen=new Set<string>();
   const documents:any[]=[];
   for(const contract of contractRows){
    const key=contract.proposal_id||contract.id;
    if(seen.has(key))continue;seen.add(key);
    const linked=proposalRows.find(p=>p.id===contract.proposal_id);
    const contractItems=Array.isArray(contract.items)?contract.items.map(itemFields):[];
    const linkedServices=(services.data||[]).filter(x=>x.contract_id===contract.id).map(x=>({description:x.service_name,service_type:x.service_type,domain:x.domain}));
    documents.push({id:contract.id,kind:"contract",number:contract.contract_number,title:contract.title,status:contract.status,scope:contract.scope,total:contract.total,currency:contract.source_snapshot?.proposal?.currency||null,installments:contract.source_snapshot?.proposal?.installments||null,effective_start:contract.effective_start,effective_end:contract.effective_end,source_proposal:linked?{number:linked.number,kind:linked.document_kind}:null,items:contractItems,services:linkedServices});
   }
   for(const proposal of proposalRows){
    if(seen.has(proposal.id))continue;
    documents.push({id:proposal.id,kind:proposal.document_kind==="budget"?"budget":"proposal",number:proposal.number,title:proposal.title,status:proposal.status,scope:proposal.scope,total:proposal.total,currency:proposal.currency,installments:proposal.installments,valid_until:proposal.valid_until,items:(items.data||[]).filter(x=>x.proposal_id===proposal.id).map(itemFields),services:[]});
   }
   return json({project_id:project.id,tenant_id:project.tenant_id,client_id:project.client_id,documents});
  }
  if(kind==="overview"){
   const [stages,messages,files,tasks,products]=await Promise.all([
    ...["project_portal_stages","project_portal_messages","project_portal_files"].map(t=>db.from(t).select("*").match(scope).order(t==="project_portal_stages"?"sort_order":"created_at",{ascending:true}).limit(200)),
    db.from("project_portal_tasks").select("id,title,category,assignee,due_date,status,sort_order").match(scope).order("sort_order"),
    db.from("project_portal_product_slots").select("id,completed").match(scope).order("slot")
   ]);
   if(stages.error||messages.error||files.error||tasks.error||products.error)throw stages.error||messages.error||files.error||tasks.error||products.error;
   const ownsPath=(f:any)=>privateProjectFilePath(f.storage_path,scope.tenant_id,scope.client_id,scope.project_id);
   const signed=await Promise.all((files.data||[]).filter((f:any)=>!!member||ownsPath(f)).map(async(f:any)=>{
    const url=ownsPath(f)?(await db.storage.from("project-portal-files").createSignedUrl(f.storage_path,300)).data?.signedUrl||null:null;
    return member?{...f,url}:{id:f.id,filename:f.filename,mime_type:f.mime_type,size_bytes:f.size_bytes,created_at:f.created_at,url};
   }));
   const publicStages=(stages.data||[]).map((s:any)=>({id:s.id,title:s.title,description:s.description,due_date:s.due_date,status:s.status,sort_order:s.sort_order}));
   const publicMessages=(messages.data||[]).map((m:any)=>({id:m.id,body:m.body,channel:m.channel,created_at:m.created_at}));
   return json({project,can_manage:!!member,can_edit_tasks:canEditTasks,stages:member?stages.data:publicStages,messages:member?messages.data:publicMessages,files:signed,tasks:canReadTasks?tasks.data:[],products:products.data});
  }
  return json({error:"Rota não encontrada"},404);
 }
 if(req.method==="POST"){
  if(kind==="messages"){
   const body=await req.json(),value=String(body.body||"").trim();
   const channel=String(body.channel||"geral");if(!["geral","cronograma","materiais","aprovacoes"].includes(channel))return json({error:"Canal inválido"},400);
   if(!value||value.length>4000)return json({error:"Mensagem deve ter entre 1 e 4000 caracteres"},400);
   const {data,error}=await db.from(table).insert({...scope,user_id:user.id,body:value,channel}).select("*").single();if(error)throw error;return json(member?data:{id:data.id,body:data.body,channel:data.channel,created_at:data.created_at},201);
  }
  if(kind==="stages"){
   if(!member)return json({error:"Somente a equipe pode alterar etapas"},403);
   const body=await req.json(),title=String(body.title||"").trim();
   if(!title||title.length>180)return json({error:"Título inválido"},400);
   const {data,error}=await db.from(table).insert({...scope,title,description:String(body.description||"").slice(0,3000),due_date:body.due_date||null,sort_order:Number.isInteger(body.sort_order)?body.sort_order:0}).select("*").single();if(error)throw error;return json(data,201);
  }
  if(kind==="files"){
   const body=await req.json(),name=String(body.filename||"").slice(0,200),mime=String(body.mime_type||""),raw=String(body.base64||"");
   if(!name||!["image/jpeg","image/png","image/webp","application/pdf","text/plain"].includes(mime)||raw.length>7200000)return json({error:"Arquivo inválido ou superior a 5 MB"},400);
   const bytes=Uint8Array.from(atob(raw),c=>c.charCodeAt(0));
   if(bytes.length>5242880)return json({error:"Limite de 5 MB"},400);
   const path=scope.tenant_id+"/"+scope.client_id+"/"+scope.project_id+"/"+crypto.randomUUID();
   const upload=await db.storage.from("project-portal-files").upload(path,bytes,{contentType:mime,upsert:false});
   if(upload.error)throw upload.error;
   const {data,error}=await db.from(table).insert({...scope,user_id:user.id,storage_path:path,filename:name,mime_type:mime,size_bytes:bytes.length}).select("*").single();
   if(error){await db.storage.from("project-portal-files").remove([path]);throw error;}
   return json(member?data:{id:data.id,filename:data.filename,mime_type:data.mime_type,size_bytes:data.size_bytes},201);
  }
 }
 if(req.method==="PATCH"&&kind==="tasks"){
  if(!canEditTasks)return json({error:"Somente a equipe autorizada pode alterar o checklist"},403);
  const body=await req.json(),id=String(body.id||""),status=String(body.status||"");
  if(!uuid.test(id)||!["pending","in_progress","editing","in_review","done","approved"].includes(status))return json({error:"Tarefa ou estado inválido"},400);
  const {data,error}=await db.from("project_portal_tasks").update({status,updated_at:new Date().toISOString()}).match({...scope,id}).select("id,status").maybeSingle();
  if(error)throw error;
  return data?json(data):json({error:"Tarefa não encontrada"},404);
 }
 if(req.method==="PATCH"&&kind==="stages"&&member){
  const body=await req.json(),id=String(body.id||""),status=String(body.status||"");
  if(!uuid.test(id)||!["pending","in_progress","review","done"].includes(status))return json({error:"Etapa ou estado inválido"},400);
  const {data,error}=await db.from(table).update({status,updated_at:new Date().toISOString()}).match({...scope,id}).select("*").maybeSingle();if(error)throw error;
  return data?json(data):json({error:"Etapa não encontrada"},404);
 }
 return json({error:"Operação não permitida"},405);
 }catch(e){console.error("project-collaboration-api",e);return json({error:"Falha ao processar solicitação"},500);}
});
