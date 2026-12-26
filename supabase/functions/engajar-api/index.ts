import {createClient} from "npm:@supabase/supabase-js@2.49.4";
import {OWNER,OWNER_ID,TENANT,uuid,email,normalized,domain,ownerAllowed,allowedLink,template,makeMessage,extractAddress,signalType,verifyWebhook,CHANNELS,CONTACT_CHANNELS,phoneNumber,linkedinUrl,aiRequest,aiOutput} from "./model.mjs";
import {SCOPED_KEY,ATTESTATION,scopedAudit} from "./scoped-audit.mjs";
const BASE="https://yieztrbgvkzfcghaqfcs.supabase.co/functions/v1/engajar-api";
const headers={"Access-Control-Allow-Origin":"https://saas.atrstudio.com.br","Access-Control-Allow-Headers":"authorization,apikey,content-type,x-client-info","Access-Control-Allow-Methods":"GET,POST,OPTIONS","Cache-Control":"private, no-store","Referrer-Policy":"no-referrer","X-Content-Type-Options":"nosniff","Vary":"Origin, Authorization"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...headers,"Content-Type":"application/json"}});
const html=(body:string)=>new Response('<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>ATR Studio</title><main style="font:16px system-ui;max-width:34rem;margin:3rem auto;padding:1rem">'+body+'</main></html>',{headers:{...headers,"Content-Type":"text/html; charset=utf-8","Content-Security-Policy":"default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'"}});
const admin=()=>createClient(Deno.env.get("SUPABASE_URL")||"",Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")||"",{auth:{persistSession:false,autoRefreshToken:false}});
type DB=ReturnType<typeof admin>;
const value=(r:any)=>{if(r.error)throw Error("Operação não concluída no banco.");return r.data;};
const read=async(db:DB,name:string)=>String(value(await db.rpc("read_integration_secret",{secret_name:name}))||"");
const store=async(db:DB,name:string,secret:string)=>value(await db.rpc("store_integration_secret",{secret_name:name,secret_value:secret}));
const secretName=(id:string,kind:string)=>"engajar_"+id+"_"+kind;
const eq=(a:string,b:string)=>{if(!a||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0;};
const limited=async(db:DB,key:string,max=30)=>value(await db.rpc("api_rate_allow",{p_bucket_key:key,p_max_hits:max,p_window_seconds:60}))===true;
async function auth(db:DB,req:Request){
 const token=req.headers.get("Authorization")?.match(/^Bearer\s+(\S+)$/i)?.[1];
 if(!token)return 401;
 const {data,error}=await db.auth.getUser(token);if(error||!data.user)return 401;
 if(data.user.id!==OWNER_ID||normalized(data.user.email)!==OWNER)return 403;
 const [p,t]=await Promise.all([db.from("profiles").select("id,email,tenant_id,active_tenant_id,is_super_admin,role").eq("id",OWNER_ID).maybeSingle(),db.from("tenants").select("id,status").eq("id",TENANT).maybeSingle()]);
 return ownerAllowed(data.user,value(p),value(t))&&value(await db.rpc("engajar_owner_current"))===true?200:403;
}
async function provider(key:string,path:string,options:RequestInit={}){
 const response=await fetch("https://api.resend.com"+path,{...options,redirect:"error",signal:AbortSignal.timeout(8000),headers:{Authorization:"Bearer "+key,"Content-Type":"application/json",...options.headers}});
 if(!response.ok)throw Error("Resend não confirmou a operação (HTTP "+response.status+").");
 return await response.json();
}
async function txt(name:string){
 const r=await fetch("https://dns.google/resolve?type=TXT&name="+encodeURIComponent(name),{signal:AbortSignal.timeout(5000),redirect:"error"});
 if(!r.ok)throw Error("Não foi possível consultar DNS.");const body=await r.json();
 return Array.isArray(body.Answer)?body.Answer.filter((x:any)=>x.type===16).map((x:any)=>String(x.data).replace(/"/g,"")):[];
}
async function lookupDNS(name:string,type:string){
 const r=await fetch("https://dns.google/resolve?type="+type+"&name="+encodeURIComponent(name),{signal:AbortSignal.timeout(5000),redirect:"error"});
 if(!r.ok)throw Error("Não foi possível consultar DNS.");const body=await r.json();
 return Array.isArray(body.Answer)?body.Answer.filter((x:any)=>x.type===(type==="TXT"?16:5)).map((x:any)=>String(x.data).replace(/"/g,"")):[];
}
async function auditSender(db:DB,key:string,sender:string){
 const dedicated=await read(db,SCOPED_KEY).catch(()=>"");
 if(dedicated&&eq(key,dedicated)){
  let proof=null;try{proof=JSON.parse(await read(db,ATTESTATION));}catch{}
  return scopedAudit(proof,sender,lookupDNS);
 }

 const host=sender.split("@")[1],list=await provider(key,"/domains?limit=100");
 const match=(list.data||[]).find((d:any)=>d.name===host);
 if(!match||!uuid(match.id))throw Error("Domínio remetente não encontrado na conta Resend.");
 const d=await provider(key,"/domains/"+match.id);
 const records=Array.isArray(d.records)?d.records:[];
 const dkim=records.some((r:any)=>r.status==="verified"&&/dkim/i.test(String(r.record)+" "+String(r.name)));
 const spf=records.some((r:any)=>r.status==="verified"&&/spf/i.test(String(r.record)+" "+String(r.value)));
 const dmarc=(await txt("_dmarc."+host)).some((s:string)=>/^v=DMARC1\b/i.test(s)&&/;\s*p=(none|quarantine|reject)\b/i.test(s))||
  (host.endsWith(".atrstudio.com.br")&&(await txt("_dmarc.atrstudio.com.br")).some((s:string)=>/^v=DMARC1\b/i.test(s)&&/;\s*p=(none|quarantine|reject)\b/i.test(s)));
 return {domain_verified:d.status==="verified",spf,dkim,dmarc,provider_tracking_off:d.open_tracking===false&&d.click_tracking===false};
}
function ready(d:any){return d?.domain_verified===true&&d.spf===true&&d.dkim===true&&d.dmarc===true&&d.provider_tracking_off===true;}
async function signal(db:DB,e:string,a:string|null,key:string,kind:string){return value(await db.rpc("engajar_signal",{p_enrollment:e,p_attempt:a,p_key:key,p_kind:kind}));}
async function worker(db:DB,req:Request){
 const token=req.headers.get("Authorization")?.match(/^Bearer ([a-f0-9-]{72})$/)?.[1]||"";
 if(!token||!eq(token,await read(db,"atr_engajar_worker_secret")))return json({error:"Não autorizado."},401);
 if(!await limited(db,"engajar-worker",4))return json({error:"Limite."},429);
 const claimed=value(await db.rpc("engajar_claim"));if(!claimed)return json({status:"idle"});
 if(claimed.kind==="task")return json({status:"task_created"});
 const {enrollment:e,mailbox:m,attempt:a,step:s}=claimed;
 const finish=async(accepted:boolean,id:string|null)=>value(await db.rpc("engajar_finish",{p_attempt:a.id,p_provider:id,p_accepted:accepted}));
 try{
  const key=await read(db,secretName(m.id,"send"));
  const check=await auditSender(db,key,m.sender);
  if(!ready(check)){value(await db.from("engajar_mailboxes").update({enabled:false,dns:check,verified_at:null,health_reason:"DNS ou configuração de tracking mudou",health_blocked_at:new Date().toISOString()}).eq("id",m.id));await finish(false,null);return json({status:"review"});}
  if(!await read(db,secretName(m.id,"webhook"))||value(await db.rpc("engajar_can_send",{p_attempt:a.id}))!==true){await finish(false,null);return json({status:"review"});}
  const sent=await provider(key,"/emails",{method:"POST",headers:{"Idempotency-Key":"atr-engajar/"+a.id},body:JSON.stringify(makeMessage(e,m,a,s,BASE))});
  if(typeof sent.id!=="string"||sent.id.length>200)throw Error("Identificador de envio ausente.");
  await finish(true,sent.id);return json({status:"accepted"});
 }catch{
  await db.from("engajar_mailboxes").update({enabled:false,health_reason:"Falha de envio ou confirmação no provedor",health_blocked_at:new Date().toISOString()}).eq("id",m.id);
  await finish(false,null).catch(()=>null);return json({status:"review"},502);
 }
}
async function webhook(db:DB,req:Request,url:URL){
 const mid=url.searchParams.get("mailbox");if(!uuid(mid))return json({error:"Não autorizado."},401);
 if((Number(req.headers.get("content-length"))||0)>65536)return json({error:"Tamanho inválido."},413);
 const raw=await req.text();if(raw.length>65536)return json({error:"Tamanho inválido."},413);
 const secret=await read(db,secretName(mid!,"webhook")).catch(()=>"");
 if(!secret||!await verifyWebhook(raw,req.headers,secret))return json({error:"Não autorizado."},401);
 if(!await limited(db,"engajar-webhook:"+mid,120))return json({error:"Limite."},429);
 const event=JSON.parse(raw),d=event?.data||{},k="resend:"+req.headers.get("svix-id");
 const m=value(await db.from("engajar_mailboxes").select("id,sender,inbound_domain,test_token").eq("id",mid).maybeSingle());if(!m)return json({ok:true});
 if(event.type==="email.received"){
  const recipients=Array.isArray(d.to)?d.to.map(extractAddress):[];
  if(recipients.includes("engajar-test-"+m.test_token+"@"+m.inbound_domain)&&extractAddress(d.from)===OWNER){value(await db.from("engajar_mailboxes").update({inbound_verified_at:new Date().toISOString()}).eq("id",mid));return json({ok:true});}
  const alias=recipients.find((v:string)=>v.endsWith("@"+m.inbound_domain)&&v.startsWith("engajar-"));
  if(!alias)return json({ok:true});
  const local=alias.split("@")[0];
  if(local.startsWith("engajar-a-")){
   const token=local.slice(10);if(!uuid(token))return json({ok:true});
   const a=value(await db.from("engajar_attempts").select("id,enrollment_id,engajar_enrollments!inner(email)").eq("token",token).eq("mailbox_id",mid).maybeSingle());
   if(a&&extractAddress(d.from)===a.engajar_enrollments?.email)await signal(db,a.enrollment_id,a.id,k,"replied");return json({ok:true});
  }
  const token=local.slice(8);if(!uuid(token))return json({ok:true});
  const e=value(await db.from("engajar_enrollments").select("id,email,sequence_id").eq("token",token).maybeSingle());
  if(!e||extractAddress(d.from)!==e.email)return json({ok:true});
  const s=value(await db.from("engajar_sequences").select("mailbox_id").eq("id",e.sequence_id).maybeSingle());
  if(s?.mailbox_id===mid)await signal(db,e.id,null,k,"replied");
  return json({ok:true});
 }
 const kind=signalType(event.type);if(!kind||typeof d.email_id!=="string")return json({ok:true});
 const a=value(await db.from("engajar_attempts").select("id,enrollment_id").eq("mailbox_id",mid).eq("provider_id",d.email_id).maybeSingle());
 // Provider can deliver a webhook before the send response is committed; retry rather than lose a bounce.
 if(!a){
  if(extractAddress(d.from)!==m.sender)return json({ok:true});
  const recipients=Array.isArray(d.to)?d.to.map(extractAddress):[];
  const pending=value(await db.from("engajar_attempts").select("enrollment_id,engajar_enrollments!inner(email)").eq("mailbox_id",mid).eq("status","reserved").gt("created_at",new Date(Date.now()-600000).toISOString()).limit(30));
  if(pending.some((x:any)=>recipients.includes(x.engajar_enrollments?.email)))return json({error:"Aguardando confirmação do envio."},503);
  return json({ok:true});
 }
 await signal(db,a.enrollment_id,a.id,k,kind);return json({ok:true});
}
async function publicToken(db:DB,req:Request,url:URL,action:string){
 const token=url.searchParams.get("token");
 if(!uuid(token))return json({error:"Link inválido."},404);
 if(action==="optout"){
  if(req.method==="GET")return html('<h1>Cancelar recebimento</h1><p>Confirme para não receber mais e-mails desta sequência da ATR Studio.</p><form method="post"><button type="submit">Confirmar cancelamento</button></form>');
  if(req.method!=="POST")return json({error:"Método inválido."},405);
  const e=value(await db.from("engajar_enrollments").select("id").eq("token",token).maybeSingle());
  if(e)await signal(db,e.id,null,"optout:"+token,"opted_out");
  return html("<h1>Solicitação concluída</h1><p>Não enviaremos novas mensagens a partir deste registro.</p>");
 }
 if(req.method!=="GET")return json({error:"Método inválido."},405);
 const a=value(await db.from("engajar_attempts").select("id,enrollment_id,link,tracking_consent").eq("token",token).maybeSingle());
 if(a?.tracking_consent&&await limited(db,"engajar-track:"+a.id,10))await signal(db,a.enrollment_id,a.id,action+":"+a.id,action==="open"?"opened":"clicked");
 if(action==="click"){const dest=allowedLink(a?.link);return dest?new Response(null,{status:302,headers:{...headers,Location:dest}}):json({error:"Link inválido."},404);}
 const png=Uint8Array.from(atob("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jR1sAAAAASUVORK5CYII="),c=>c.charCodeAt(0));
 return new Response(png,{headers:{...headers,"Content-Type":"image/png"}});
}
Deno.serve(async req=>{
 const url=new URL(req.url),action=url.searchParams.get("action")||"";
 if(req.method==="OPTIONS")return new Response(null,{status:204,headers});
 try{
  const db=admin();
  if(action==="worker"&&req.method==="POST")return await worker(db,req);
  if(action==="webhook"&&req.method==="POST")return await webhook(db,req,url);
  if(["optout","open","click"].includes(action))return await publicToken(db,req,url,action);
  const allowed=await auth(db,req);if(allowed!==200)return json({error:"Acesso exclusivo do Super Admin ATR."},allowed);
  if(!await limited(db,"engajar-owner:"+OWNER_ID,40))return json({error:"Limite de requisições."},429);
  if(req.method==="GET"){
   const [mailboxes,templates,sequences,enrollments,suppression,metrics,sequence_metrics,capacity,ab,tasks,attempts,aiSettings]=await Promise.all([
    db.from("engajar_mailboxes").select("*").order("created_at",{ascending:false}).limit(20),
    db.from("engajar_templates").select("*").order("created_at",{ascending:false}).limit(100),
    db.from("engajar_sequences").select("*").order("created_at",{ascending:false}).limit(100),
    db.from("engajar_enrollments").select("id,sequence_id,email,name,company,consent_source,consent_at,tracking_consent,status,step_index,due_at,stop_reason,channels,phone,linkedin").order("created_at",{ascending:false}).limit(200),
    db.from("engajar_suppression").select("email,reason,created_at").order("created_at",{ascending:false}).limit(200),
    Promise.all(["accepted","delivered","opened","clicked","replied","bounced","opted_out","complaint","review","task_created","task_done","call_completed","call_connected","meeting"].map(async kind=>{const r=await db.from("engajar_events").select("id",{count:"exact",head:true}).eq("kind",kind);if(r.error)throw Error("Métricas indisponíveis.");return [kind,r.count];})),db.rpc("engajar_sequence_metrics"),db.rpc("engajar_capacity"),db.rpc("engajar_ab_metrics"),db.from("engajar_tasks").select("*,engajar_enrollments!inner(token)").order("due_at",{ascending:true}).limit(200),db.from("engajar_attempts").select("id,enrollment_id,mailbox_id,step_index,variant,status,created_at,engajar_events(kind,created_at)").order("created_at",{ascending:false}).limit(200),db.from("engajar_ai_settings").select("model,enabled,updated_at").eq("singleton",true).maybeSingle()
   ]);
   return json({mailboxes:value(mailboxes).map((m:any)=>({...m,webhook_url:BASE+"?action=webhook&mailbox="+m.id,test_address:"engajar-test-"+m.test_token+"@"+m.inbound_domain})),templates:value(templates),sequences:value(sequences),enrollments:value(enrollments),suppression:value(suppression),metrics:Object.fromEntries(metrics),sequence_metrics:value(sequence_metrics),capacity:value(capacity),ab:value(ab),attempts:value(attempts),ai_settings:value(aiSettings),tasks:value(tasks).map((t:any)=>{const {engajar_enrollments,...safe}=t;return {...safe,manual_optout_url:t.channel==="manual_email"?BASE+"?action=optout&token="+engajar_enrollments.token:null};})});
  }
  if(req.method!=="POST")return json({error:"Método inválido."},405);
  if((Number(req.headers.get("content-length"))||0)>32768)return json({error:"Tamanho inválido."},413);
  const raw=await req.text();if(raw.length>32768)return json({error:"Tamanho inválido."},413);const b=JSON.parse(raw);
  if(action==="mailbox"){
   const sender=normalized(b.sender),inbound=normalized(b.inbound_domain),name=String(b.sender_name||"").trim(),limit=Number(b.daily_limit),keyInput=String(b.credential||"");
   let key=keyInput;
   if(!email(sender)||!domain(inbound)||!name||name.length>80||/[<>\r\n]/.test(name)||!Number.isInteger(limit)||limit<1||limit>20)return json({error:"Informe remetente, domínio de recebimento e limite 1–20."},400);
   if(b.reuse_hunter===true){
    const existing=value(await db.from("platform_integrations").select("config,secret_refs").eq("provider","lead_hunter").maybeSingle());
    if(normalized(existing?.config?.resend_from_email)!==sender||!existing?.secret_refs?.resend_api_key)return json({error:"Esta caixa não corresponde ao remetente atual do Caçador."},409);
    key=await read(db,existing.secret_refs.resend_api_key);
   }
   if(!/^re_[A-Za-z0-9_-]{12,200}$/.test(key))return json({error:"Credencial de envio inválida."},400);
   const id=crypto.randomUUID(),dns=await auditSender(db,key,sender);
   await store(db,secretName(id,"send"),key);
   value(await db.from("engajar_mailboxes").insert({id,sender,sender_name:name,inbound_domain:inbound,daily_limit:limit,dns,verified_at:ready(dns)?new Date().toISOString():null}));
   return json({ok:true});
  }
  if(action==="template"){const data=template(b);if(b.id){if(!uuid(b.id))return json({error:"ID inválido."},400);value(await db.from("engajar_templates").update(data).eq("id",b.id));}else value(await db.from("engajar_templates").insert(data));return json({ok:true});}
  if(action==="sequence"){
   const tz=String(b.timezone||"America/Sao_Paulo"),start=Number(b.start_hour??9),end=Number(b.end_hour??18);
   if(!String(b.name||"").trim()||String(b.name).length>100||!Array.isArray(b.steps)||b.steps.length<1||b.steps.length>20||!["America/Sao_Paulo","Europe/Lisbon","Africa/Luanda"].includes(tz)||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end>24||start>=end)return json({error:"Sequência ou horário inválido."},400);
   const steps=[];let needsMailbox=false;
   for(const [i,step] of b.steps.entries()){
    const channel=step.channel||"email";
    if(!CHANNELS.includes(channel)||!Number.isInteger(step.delay_days)||(i?step.delay_days<1:step.delay_days!==0)||step.delay_days>30)return json({error:"Etapa inválida."},400);
    if(["email","manual_email"].includes(channel)){
     if(!uuid(step.template_id))return json({error:"Selecione um template."},400);
     const t=value(await db.from("engajar_templates").select("subject,body,link").eq("id",step.template_id).single());
     const saved:any={...t,channel,delay_days:step.delay_days};
     if(channel==="email"){needsMailbox=true;if(step.variant_template_id){if(!uuid(step.variant_template_id)||step.variant_template_id===step.template_id)return json({error:"Selecione template B diferente."},400);saved.variant_b=value(await db.from("engajar_templates").select("subject,body,link").eq("id",step.variant_template_id).single());}}
     steps.push(saved);
    }else{
     const instruction=String(step.instruction||"").trim();if(!instruction||instruction.length>2000)return json({error:"Informe a instrução da tarefa."},400);
     steps.push({channel,instruction,delay_days:step.delay_days});
    }
   }
   if(needsMailbox&&!uuid(b.mailbox_id))return json({error:"Etapa automática exige caixa."},400);
   value(await db.from("engajar_sequences").insert({name:String(b.name).trim(),mailbox_id:needsMailbox?b.mailbox_id:null,steps,timezone:tz,start_hour:start,end_hour:end}));return json({ok:true});
  }
  if(action==="enroll"){
   const address=normalized(b.email),name=String(b.name||"").trim(),company=String(b.company||"").trim(),source=String(b.consent_source||"").trim();
   if(!email(address)||!uuid(b.sequence_id)||!name||name.length>100||!company||company.length>120||source.length<10||source.length>500||b.consent_confirmed!==true)return json({error:"Consentimento documentado e dados válidos são obrigatórios."},400);
   if(value(await db.from("engajar_suppression").select("email").eq("email",address).maybeSingle()))return json({error:"Contato suprimido."},409);
   const channels=Array.isArray(b.channels)?[...new Set<string>(b.channels)]:["email"],phone=b.phone?phoneNumber(b.phone):null,linkedin=b.linkedin?linkedinUrl(b.linkedin):null;
   if(!channels.length||channels.some(c=>!CONTACT_CHANNELS.includes(c))||((channels.includes("call")||channels.includes("whatsapp"))&&!phone)||(channels.includes("linkedin")&&!linkedin))return json({error:"Registre canais autorizados e telefone internacional/perfil válido."},400);
   const s=value(await db.from("engajar_sequences").select("steps").eq("id",b.sequence_id).single());
   if(value(await db.rpc("engajar_sequence_eligible",{p_steps:s.steps,p_channels:channels,p_phone:phone,p_linkedin:linkedin}))!==true)return json({error:"A autorização do contato não cobre todos os canais da sequência."},409);
   value(await db.from("engajar_enrollments").insert({sequence_id:b.sequence_id,email:address,name,company,consent_source:source,tracking_consent:b.tracking_consent===true,channels,phone,linkedin}));return json({ok:true});
  }
  if(action==="task-create"){
   const channel=String(b.channel||""),instruction=String(b.instruction||"").trim(),due=Date.parse(b.due_at),priority=b.priority==="high"?"high":"normal";
   if(!uuid(b.enrollment_id)||!CHANNELS.includes(channel)||channel==="email"||!instruction||instruction.length>2000||!Number.isFinite(due)||due>Date.now()+90*86400000)return json({error:"Tarefa inválida."},400);
   return value(await db.rpc("engajar_create_task",{p_enrollment:b.enrollment_id,p_channel:channel,p_instruction:instruction,p_due:new Date(due).toISOString(),p_priority:priority}))?json({ok:true}):json({error:"Tarefa bloqueada por consentimento ou supressão."},409);
  }
  if(action==="task-complete"){
   if(!uuid(b.id)||!["done","no_answer","connected","responded","meeting","not_interested","opt_out"].includes(b.outcome)||String(b.notes||"").length>1000||!Number.isInteger(b.duration_seconds)||b.duration_seconds<0||b.duration_seconds>14400)return json({error:"Resultado inválido."},400);
   return value(await db.rpc("engajar_complete_task",{p_id:b.id,p_outcome:b.outcome,p_notes:String(b.notes||""),p_duration:b.duration_seconds}))===true?json({ok:true}):json({error:"Tarefa pausada, cancelada ou já concluída."},409);
  }
  if(action==="ai-config"){
   if(b.confirm!==true)return json({error:"Confirme a configuração de IA."},400);
   if(b.enabled===false){value(await db.from("engajar_ai_settings").update({enabled:false}).eq("singleton",true));return json({ok:true});}
   const model=String(b.model||"").trim(),credential=String(b.credential||"").trim();
   if(!/^gemini-[a-z0-9.-]{1,55}$/.test(model)||credential.length<20||credential.length>512)return json({error:"Modelo e credencial Gemini inválidos."},400);
   await store(db,"engajar_gemini_api_key",credential);
   value(await db.from("engajar_ai_settings").upsert({singleton:true,model,enabled:true,updated_at:new Date().toISOString()},{onConflict:"singleton"}));return json({ok:true});
  }
  if(action==="ai"){
   const spec=aiRequest(b);if(!spec)return json({error:"Selecione objetivo e confirme a consulta opcional."},400);
   const row=value(await db.from("platform_integrations").select("config,secret_refs").eq("provider","lead_hunter").maybeSingle());
   const own=value(await db.from("engajar_ai_settings").select("model,enabled").eq("singleton",true).maybeSingle());
   if(own&&own.enabled!==true)return json({error:"IA do Engajar desligada."},409);
   const ref=own?.enabled?"engajar_gemini_api_key":row?.secret_refs?.gemini_api_key,model=String(own?.enabled?own.model:row?.config?.model||"");
   if(!ref||!/^gemini-[a-z0-9.-]{1,55}$/i.test(model))return json({error:"Conexão Gemini não configurada. Configure em Engajar ou use a análise local sem IA."},409);
   const key=await read(db,ref);if(!key)return json({error:"Conexão Gemini indisponível."},409);
   if(!await limited(db,"engajar-ai-owner",1)||value(await db.rpc("engajar_reserve_ai"))!==true)return json({error:"Limite de IA: 3 consultas/dia."},429);
   let prompt:string;
   if(spec.mode==="draft")prompt="Escreva um assunto curto e uma mensagem comercial em português, com autorização prévia, sem inventar preço, resultados ou ofertas, sem promessas. Use apenas variáveis {{nome}} e {{empresa}} se necessárias. Produto: "+spec.product+". Objetivo: "+spec.purpose+". Responda JSON {subject,body}.";
   else {const c=value(await db.rpc("engajar_capacity"));const aggregates={fila:c.queued,tarefas:c.pending_tasks,atrasadas:c.overdue_tasks,enviosHoje:c.attempts_today,caixas:c.mailboxes.map((m:any)=>({habilitada:m.enabled,limite:m.ramp_limit,envios7d:m.sent_7d,bounces7d:m.bounces_7d,reclamacoes7d:m.complaints_7d,bloqueada:!!m.health_reason}))};prompt="Analise estes agregados de engajamento, sem inventar dados. Sugira até 5 ações de qualidade e proteção. Não proponha disparos em massa, mensagens falsas ou contornar limites. Responda JSON {recommendations:[string]}. "+JSON.stringify(aggregates);}
   const res=await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(model)+":generateContent",{method:"POST",redirect:"error",signal:AbortSignal.timeout(12000),headers:{"Content-Type":"application/json","x-goog-api-key":key},body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{temperature:0.3,maxOutputTokens:1200,responseMimeType:"application/json"}})});
   if(!res.ok)return json({error:"Gemini recusou a consulta. Nenhuma mensagem foi enviada."},502);
   const r=await res.json(),output=aiOutput((r?.candidates?.[0]?.content?.parts||[]).filter((v:any)=>!v.thought).map((v:any)=>v.text||"").join(""),spec.mode);
   return output?json({mode:spec.mode,output}):json({error:"Resposta da IA não validada."},502);
  }
  if(action==="activate"){if(!uuid(b.id)||b.confirm!==true)return json({error:"Confirme a ativação individual."},400);return value(await db.rpc("engajar_activate",{p_id:b.id}))===true?json({ok:true}):json({error:"Bloqueado: revise supressão, duplicidade, caixa e sequência."},409);}
  if(action==="suppress"){const address=normalized(b.email);if(!email(address))return json({error:"E-mail inválido."},400);value(await db.rpc("engajar_suppress",{p_email:address}));return json({ok:true});}
  if(!uuid(b.id))return json({error:"ID inválido."},400);
  if(action==="pause"){value(await db.from("engajar_enrollments").update({status:"paused",stop_reason:"Pausado manualmente"}).eq("id",b.id).in("status",["queued","sending"]));return json({ok:true});}
  if(action==="sequence-toggle"){value(await db.from("engajar_sequences").update({paused:b.enabled!==true}).eq("id",b.id));return json({ok:true});}
  if(action==="mailbox-webhook"){
   const m=value(await db.from("engajar_mailboxes").select("id").eq("id",b.id).single());
   if(!m||!/^whsec_[A-Za-z0-9+/=]{20,512}$/.test(String(b.signing_secret||"")))return json({error:"Signing secret inválido."},400);
   value(await db.from("engajar_mailboxes").update({enabled:false,inbound_verified_at:null,test_token:crypto.randomUUID()}).eq("id",b.id));
   await store(db,secretName(b.id,"webhook"),b.signing_secret);return json({ok:true});
  }
  if(action==="mailbox-audit"){
   const m=value(await db.from("engajar_mailboxes").select("sender").eq("id",b.id).single());const key=await read(db,secretName(b.id,"send")),dns=await auditSender(db,key,m.sender);
   value(await db.from("engajar_mailboxes").update({dns,verified_at:ready(dns)?new Date().toISOString():null,...(!ready(dns)?{enabled:false}:{})}).eq("id",b.id));return json({ok:true});
  }
  if(action==="mailbox-recover"){
   if(b.confirm!==true)return json({error:"Confirme revisão de reputação."},400);
   const m=value(await db.from("engajar_mailboxes").select("sender").eq("id",b.id).single());const key=await read(db,secretName(b.id,"send")),dns=await auditSender(db,key,m.sender);
   if(!ready(dns))return json({error:"DNS ainda não confirmado."},409);
   value(await db.from("engajar_mailboxes").update({enabled:false,dns,verified_at:new Date().toISOString(),health_reason:null,health_blocked_at:null,ramp_started_at:null}).eq("id",b.id));return json({ok:true});
  }
  if(action==="mailbox-toggle"){
   const m=value(await db.from("engajar_mailboxes").select("dns,verified_at,inbound_verified_at,health_reason,ramp_started_at").eq("id",b.id).single());
   if(b.enabled===true&&(m.health_reason||!ready(m.dns)||!m.inbound_verified_at||!m.verified_at||Date.parse(m.verified_at)<Date.now()-604800000||!await read(db,secretName(b.id,"webhook"))))return json({error:"Valide o DNS e receba a mensagem de teste antes de liberar."},409);
   value(await db.from("engajar_mailboxes").update({enabled:b.enabled===true,...(b.enabled===true&&!m.ramp_started_at?{ramp_started_at:new Date().toISOString()}:{})}).eq("id",b.id));return json({ok:true});
  }
  return json({error:"Ação inválida."},400);
 }catch(e){const message=e instanceof Error?e.message:"";return json({error:/^(Resend não confirmou|Domínio remetente|Não foi possível consultar DNS|Campos do template|Variáveis permitidas)/.test(message)?message:"Não foi possível concluir a operação. Confira os campos e tente novamente."},400);}
});
