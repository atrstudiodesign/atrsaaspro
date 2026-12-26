import { PRODUCTS, EXTRA_SERVICES, fail, text, isAuthorized, normalizeProspect, productCatalog, sanitizeUpdate, discover, verifySignature } from './core.mjs';
import { verifyProspect, auditFingerprint } from './verification.mjs';
import { sourceSearch, osmSearch, placesSearch, inspectPlace, auditWithAi, intelligenceError } from './intelligence.mjs';
import { connectionState, connectionSecrets, connectionPayload, testConnection } from './connections.mjs';
import { createHmac, createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { engajarEventKind, forwardEngajarWebhook } from './engajar-webhook.mjs';

export function verifyResendWebhook(raw,headers,secret){
  const id=String(headers['svix-id']||''),timestamp=String(headers['svix-timestamp']||''),signature=String(headers['svix-signature']||'');
  if(!id||!/^[0-9]{10,13}$/.test(timestamp)||!signature||!String(secret||'').startsWith('whsec_'))return false;
  const ts=Number(timestamp),now=Math.floor(Date.now()/1000);
  if(!Number.isFinite(ts)||Math.abs(now-ts)>300)return false;
  let key;try{key=Buffer.from(String(secret).slice(6),'base64');}catch{return false;}
  if(!key.length)return false;
  const expected=createHmac('sha256',key).update(`${id}.${timestamp}.${raw}`).digest('base64');
  return signature.split(/\s+/).some(part=>{
    const value=part.startsWith('v1,')?part.slice(3):'';
    if(!value)return false;
    const a=Buffer.from(value),b=Buffer.from(expected);
    return a.length===b.length&&timingSafeEqual(a,b);
  });
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const uuid = value => { if (!UUID.test(String(value))) fail('Identificador inválido.'); return value; };
const enc = encodeURIComponent;
const unsubscribeHash = token => createHash('sha256').update(String(token || '')).digest('hex');
async function bodyOf(req) {
  if (typeof req.body === 'string') {
    if (Buffer.byteLength(req.body) > 65536) fail('Solicitação muito grande.', 413);
    return req.body;
  }
  if (req.body && typeof req.body === 'object') return JSON.stringify(req.body);
  const chunks = []; let size = 0;
  for await (const chunk of req) {
    const buffer = Buffer.from(chunk); size += buffer.length;
    if (size > 65536) fail('Solicitação muito grande.', 413);
    chunks.push(buffer);
  }
  return Buffer.concat(chunks).toString('utf8');
}
export function createHandler({ env = process.env, fetchImpl = fetch, verify = verifyProspect, aiAudit = auditWithAi, nativeSearch = sourceSearch } = {}) {
  async function db(path, method = 'GET', payload, token) {
    const base = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
    const service = env.SUPABASE_SERVICE_ROLE_KEY || env.SUPABASE_SECRET_KEY;
    if (!base || !service) fail('Integração do módulo com o banco ainda não configurada.', 503);
    const response = await fetchImpl(`${base}${path}`, {
      method, signal: AbortSignal.timeout(12000), headers: {
        apikey: service, Authorization: `Bearer ${token || service}`, 'Content-Type': 'application/json', Prefer: 'return=representation',
      }, ...(payload === undefined ? {} : { body: JSON.stringify(payload) }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      if (path === '/auth/v1/user') fail('Sessão inválida ou expirada.', 401);
      if (['42P01', 'PGRST202', 'PGRST205'].includes(data?.code)) fail('Estrutura do caçador pendente de instalação no banco.', 503);
      if (data?.message === 'hunter_daily_limit') fail('Limite diário de buscas atingido.', 429);
      if (data?.message === 'hunter_audit_daily_limit') fail('Limite diário de auditorias atingido.',429);
      if (data?.message === 'hunter_audit_running') fail('Esta empresa já está em auditoria. Aguarde a conclusão.',409);
      if (data?.message === 'hunter_audit_outdated') fail('Os dados mudaram. Execute uma nova auditoria.',409);
      if (data?.message === 'hunter_data_not_verified') fail('Corrobore os dados em uma auditoria antes de encaminhar ao comercial.',409);
      if (data?.message === 'hunter_not_qualified') fail('Registre necessidade, prazo, preço aceito e pedido explícito antes de encaminhar.', 409);
      if (data?.message === 'hunter_not_found') fail('Empresa não encontrada.', 404);
      if (data?.message === 'hunter_signal_blocked') fail('A ficha não aceita acompanhamento automático neste estado.', 409);
      if (data?.message === 'hunter_event_conflict') fail('Evento de integração já utilizado em outra ficha.', 409);
      if (data?.message === 'hunter_already_handed_off') fail('Oportunidade já encaminhada. Atualize a negociação no CRM.', 409);
      if (data?.message === 'hunter_duplicate') fail('Empresa já cadastrada. Atualize a ficha existente.', 409);
      if (data?.code === '23505') fail('Este registro já existe.', 409);
      if (data?.code === '42501') fail('Acesso exclusivo do super admin da ATR Studio.', 403);
      fail('Não foi possível concluir a operação no banco.', 502);
    }
    return data;
  }
  const rpc = (name, payload) => db(`/rest/v1/rpc/${name}`, 'POST', payload);
  async function context(req) {
    const auth = String(req.headers.authorization || '');
    if (!auth.startsWith('Bearer ') || !auth.slice(7)) fail('Não autenticado.', 401);
    const user = await db('/auth/v1/user', 'GET', undefined, auth.slice(7));
    if (!user?.id) fail('Sessão inválida.', 401);
    const profiles = await db(`/rest/v1/profiles?id=eq.${enc(user.id)}&select=id,tenant_id,active_tenant_id,is_super_admin,role,name`);
    const profile = profiles?.[0];
    if (profile?.is_super_admin !== true || profile.role === 'client') fail('Acesso exclusivo do super admin da ATR Studio.', 403);
    const configs = await db('/rest/v1/atr_hunter_config?singleton=eq.true&select=*');
    const config = configs?.[0];
    if (!config?.tenant_id) fail('Empresa proprietária do módulo ainda não configurada.', 503);
    if (!isAuthorized(profile, config, profile.active_tenant_id || profile.tenant_id)) fail('Ative a empresa ATR Studio para acessar o caçador.', 403);
    return { user, profile, config, tid: config.tenant_id };
  }
  async function getProspect(ctx, id) {
    const rows = await db(`/rest/v1/atr_hunter_prospects?id=eq.${uuid(id)}&tenant_id=eq.${ctx.tid}&select=*`);
    if (!rows?.[0]) fail('Empresa não encontrada.', 404);
    return rows[0];
  }
  async function auditRecord(ctx,prospect,state,useAi=false) {
    const run=await rpc('atr_hunter_begin_audit',{p_actor:ctx.user.id,p_id:prospect.id,p_fingerprint:auditFingerprint(prospect),p_using_ai:useAi});
    let report;
    try {
      report=await verify(prospect);
      if (useAi) {
        if (!state.safe.ai_ready) report.ai={status:'not_configured',error:'Conecte a IA no painel. As verificações técnicas foram executadas.'};
        else {
          try { const secrets=await connectionSecrets(state,rpc,env);report.ai=await aiAudit(prospect,report,{model:state.model,gatewayKey:secrets.gatewayKey,geminiKey:secrets.geminiKey,aiProvider:state.aiProvider}); }
          catch(error) {report.ai={status:'failed',error:intelligenceError(error)};}
        }
      }
    } catch(error) {report={version:1,fingerprint:auditFingerprint(prospect),state:'unverified',checked_at:new Date().toISOString(),checks:[],evidence:[],suggestions:[],opportunities:[],error:text(error.message,300),ai:{status:'not_executed'}};}
    return rpc('atr_hunter_finish_audit',{p_actor:ctx.user.id,p_run:run.id,p_report:report});
  }
  function prospectingRank(candidate, prospect, product, niche) {
    const report=prospect?.validation || {};
    const services=[], reasons=[];
    let score=0;
    const addService=(code,reason)=>{if(code&&!services.includes(code))services.push(code);if(reason&&!reasons.includes(reason))reasons.push(reason);};
    if(candidate.business_status==='CLOSED_PERMANENTLY') return {potential_score:0,potential_level:'descartar',potential_services:[],potential_reasons:['Cadastro marcado como fechado permanentemente.'],analysis_state:'closed'};
    score+=10;
    if(Number.isFinite(candidate.distance_km)) score+=candidate.distance_km<=5?10:candidate.distance_km<=10?8:candidate.distance_km<=25?5:2;
    if(!candidate.website){
      score+=35;
      addService('website','Google Places não informou site; confirmar em fonte independente antes da abordagem.');
      addService('seo','Presença digital merece verificação antes da prospecção.');
    } else score+=5;
    if(prospect){
      if(prospect.data_quality==='verified') score+=10;
      const opportunities=Array.isArray(report.opportunities)?report.opportunities:[];
      for(const opportunity of opportunities.slice(0,4)){
        score+=12;
        addService(opportunity.code, text(opportunity.reason,220));
      }
      const signals=Array.isArray(report.product_signals)?report.product_signals:[];
      if(signals.length){score+=Math.min(15,signals.length*5);reasons.push(`Sinais do segmento observados no site: ${signals.map(s=>s.label||s.code).slice(0,3).join(', ')}.`);}
      if(report.ai?.status==='completed') score+=5;
    }
    const rating=Number(candidate.rating),reviews=Number(candidate.review_count)||0;
    const local_rank=Number.isFinite(rating)&&rating>=4.5&&reviews>100?'alto':Number.isFinite(rating)&&rating>=3.8?'médio':'baixo';
    if(Number.isFinite(rating)){
      reasons.push(`Google: nota ${rating.toFixed(1)} com ${reviews} avaliação(ões); ranking local ${local_rank}.`);
    }
    score=Math.max(0,Math.min(100,score));
    const temperature=score>=60?'quente':score>=30?'médio':'frio';
    return {
      potential_score:score,
      potential_level:score>=70?'alto':score>=45?'médio':'baixo',
      temperature,
      local_rank,
      google_rating:Number.isFinite(rating)?rating:null,
      google_review_count:reviews,
      potential_services:services,
      potential_reasons:reasons.slice(0,5),
      analysis_state:prospect?'validated':'transient',
      prospect_id:prospect?.id || null,
      data_quality:prospect?.data_quality || null,
      target_profile:`${niche} · solução ${product.name}`,
      qualification_questions:Array.isArray(report.qualification_questions)?report.qualification_questions.slice(0,3):[]
    };
  }
  return async function handler(req, res) {
    let searchStage = '';
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    try {
      const url = new URL(req.url, 'https://saas.atrstudio.com.br');
      const path = text(url.searchParams.get('path') || '/overview', 300).replace(/\/+$/, '') || '/overview';
      let body = {}, raw = '';
      if (['POST', 'PATCH', 'PUT'].includes(req.method)) {
        raw = await bodyOf(req);
        try { body = JSON.parse(raw || '{}'); } catch { fail('JSON inválido.'); }
        if (!body || typeof body !== 'object' || Array.isArray(body)) fail('Corpo da solicitação inválido.');
      }
      if (path === '/unsubscribe' && ['GET','POST'].includes(req.method)) {
        const token=text(url.searchParams.get('token') || body.token,200);
        if(!/^[A-Za-z0-9_-]{30,200}$/.test(token)) fail('Link de descadastro inválido.',400);
        const hash=unsubscribeHash(token);
        const rows=await db(`/rest/v1/atr_hunter_events?external_event_id=eq.${enc(`unsubscribe:${hash}`)}&select=tenant_id,prospect_id&limit=1`);
        const origin=rows?.[0];
        if(!origin?.tenant_id || !origin?.prospect_id) fail('Link de descadastro inválido ou expirado.',404);
        const evidence=`Opt-out solicitado pelo destinatário em ${new Date().toISOString()} via link one-click.`;
        await db(`/rest/v1/atr_hunter_prospects?id=eq.${enc(origin.prospect_id)}&tenant_id=eq.${enc(origin.tenant_id)}`,'PATCH',{contact_permission:'denied',permission_evidence:evidence});
        try{
          await db('/rest/v1/atr_hunter_events','POST',{tenant_id:origin.tenant_id,prospect_id:origin.prospect_id,actor_id:null,event_type:'Opt-out de e-mail solicitado',external_event_id:`unsubscribe-confirmed:${hash}`,details:{channel:'email',status:'unsubscribed',source:'one-click'}});
        }catch(error){if(Number(error.status)!==409)throw error;}
        res.setHeader('Content-Type','text/plain; charset=utf-8');
        return res.status(200).send('Descadastro confirmado. Este contato não receberá novos e-mails comerciais pelo Caçador ATR Studio.');
      }
      if (path === '/resend-webhook' && req.method === 'POST') {
        const integrations=await db('/rest/v1/platform_integrations?provider=eq.lead_hunter&select=secret_refs');
        const secretRef=integrations?.[0]?.secret_refs?.resend_webhook_secret;
        if(!secretRef) fail('Webhook Resend ainda não configurado.',503);
        const webhookSecret=String(await rpc('read_integration_secret',{secret_name:secretRef}) || '');
        if(!verifyResendWebhook(raw,req.headers,webhookSecret)) fail('Assinatura Resend inválida.',401);
        const eventType=text(body.type,80),emailId=text(body?.data?.email_id,300),svixId=text(req.headers['svix-id'],200);
        if(!eventType.startsWith('email.')||!emailId||!svixId) return res.status(200).json({ok:true,ignored:true});
        const engajarKind=engajarEventKind(body);
        // Replies are scoped to the dedicated Engajar reply aliases. The same signed
        // Resend payload reaches the independently verified Edge Function unchanged.
        if(engajarKind==='inbound'){
          if(!await forwardEngajarWebhook(raw,req.headers,fetchImpl)) fail('Recebimento Engajar temporariamente indisponível.',503);
          return res.status(200).json({ok:true,engajar:true});
        }
        let origin=await db(`/rest/v1/atr_hunter_events?external_event_id=eq.${enc(`resend:${emailId}`)}&select=tenant_id,prospect_id,details&limit=1`);
        if(!origin?.[0]) origin=await db(`/rest/v1/atr_hunter_events?external_event_id=eq.${enc(`resend-test:${emailId}`)}&select=tenant_id,prospect_id,details&limit=1`);
        const base=origin?.[0];
        if(!base?.tenant_id){
          if(engajarKind==='outbound'){
            if(!await forwardEngajarWebhook(raw,req.headers,fetchImpl)) fail('Recebimento Engajar temporariamente indisponível.',503);
            return res.status(200).json({ok:true,engajar:true});
          }
          return res.status(200).json({ok:true,ignored:true});
        }
        let leadId=text(base.details?.lead_id,80);
        if(!leadId && base.prospect_id){
          const linked=await db(`/rest/v1/atr_hunter_prospects?id=eq.${enc(base.prospect_id)}&tenant_id=eq.${enc(base.tenant_id)}&select=lead_id`);
          leadId=text(linked?.[0]?.lead_id,80);
        }
        const labels={
          'email.sent':'E-mail enviado pelo provedor',
          'email.delivered':'E-mail entregue',
          'email.delivery_delayed':'E-mail com entrega atrasada',
          'email.bounced':'E-mail rejeitado / bounce',
          'email.complained':'E-mail marcado como spam',
          'email.failed':'Falha no envio de e-mail',
          'email.suppressed':'E-mail suprimido pelo provedor',
          'email.opened':'E-mail aberto',
          'email.clicked':'Link do e-mail clicado'
        };
        const eventLabel=labels[eventType] || `Evento Resend · ${eventType}`;
        const details={
          channel:'email',provider:'resend',provider_message_id:emailId,status:eventType.replace(/^email\./,''),
          lead_id:leadId || null,
          recipient:Array.isArray(body?.data?.to)?body.data.to[0]||'':'',
          subject:text(body?.data?.subject,180),message_id:text(body?.data?.message_id,300),
          bounce:body?.data?.bounce || null,provider_event_at:text(body.created_at,80),created_at:text(body.created_at,80)
        };
        try{
          await db('/rest/v1/atr_hunter_events','POST',{tenant_id:base.tenant_id,prospect_id:base.prospect_id,actor_id:null,event_type:eventLabel,external_event_id:`resend-webhook:${svixId}`,details});
        }catch(error){if(Number(error.status)===409)return res.status(200).json({ok:true,duplicate:true});throw error;}
        return res.status(200).json({ok:true});
      }
      if (path === '/webhook' && req.method === 'POST') {
        const valid=await rpc('atr_hunter_verify_webhook_signature',{p_raw:raw,p_timestamp:String(req.headers['x-hunter-timestamp']||''),p_signature:String(req.headers['x-hunter-signature']||'')});
        if (valid!==true) fail('Assinatura de integração inválida.', 401);
        const eventId = text(body.event_id, 160);
        if (!/^[a-zA-Z0-9:_-]{8,160}$/.test(eventId)) fail('Identificador único do evento obrigatório.');
        const changes = sanitizeUpdate({ qualification: body.qualification });
        const result = await rpc('atr_hunter_apply_signal', { p_id: uuid(body.prospect_id), p_event_id: eventId, p_changes: changes });
        return res.status(200).json(result);
      }
      const ctx = await context(req);
      const products = productCatalog(ctx.config.products?.length ? ctx.config.products : PRODUCTS);
      if (path === '/access' && req.method === 'GET') return res.status(200).json({ allowed: true });
      const state=await connectionState(ctx,db,env);
      const providerConfigured=state.ready;
      if (path === '/overview' && req.method === 'GET') return res.status(200).json({
        products, extras: EXTRA_SERVICES, provider_configured: providerConfigured,
        webhook_configured: state.safe.hunter_webhook_configured===true, daily_search_limit: ctx.config.daily_search_limit,
        connections:state.safe,audit_required:ctx.config.audit_required===true,
      });
      if (path==='/connections' && req.method==='GET') return res.status(200).json(state.safe);
      if (path==='/connections' && req.method==='PUT') {
        const payload=connectionPayload(body);
        await rpc('atr_hunter_save_connections',{p_actor:ctx.user.id,p_config:payload.config,p_secrets:payload.secrets});
        const next=await connectionState(ctx,db,env);return res.status(200).json(next.safe);
      }
      if (path==='/connections/resend-test' && req.method==='POST') {
        if(!state.safe.email_ready) fail('Configure a chave e o remetente do Resend antes do teste.',503);
        const secrets=await connectionSecrets(state,rpc,env);
        const fromName=text(state.safe.resend_from_name || 'ATR Studio',120).replace(/[<>\r\n]/g,'');
        const fromEmail=text(state.safe.resend_from_email,254);
        const response=await fetchImpl('https://api.resend.com/emails',{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
          headers:{Authorization:`Bearer ${secrets.resendKey}`,'Content-Type':'application/json','Idempotency-Key':`hunter-resend-test-${new Date().toISOString().slice(0,13)}`},
          body:JSON.stringify({from:`${fromName} <${fromEmail}>`,to:['delivered@resend.dev'],subject:'Teste Resend · ATR Studio',text:'Teste automático do Caçador de Leads ATR Studio.'})
        });
        const result=await response.json().catch(()=>({}));
        if(!response.ok) fail(text(result?.message || result?.error || 'O Resend recusou o teste.',300),response.status>=400&&response.status<600?response.status:502);
        const providerId=text(result?.id,300);
        if(!providerId) fail('O Resend não confirmou o teste.',502);
        await db('/rest/v1/atr_hunter_events','POST',{tenant_id:ctx.tid,prospect_id:null,actor_id:ctx.user.id,event_type:'Teste Resend aceito pelo provedor',external_event_id:`resend-test:${providerId}`,details:{channel:'email',provider:'resend',provider_message_id:providerId,to:'delivered@resend.dev',from:fromEmail,status:'accepted'}});
        return res.status(200).json({ok:true,message_id:providerId,to:'delivered@resend.dev'});
      }
      if (path==='/connections/resend-webhook' && req.method==='POST') {
        const secrets=await connectionSecrets(state,rpc,env);
        if(!secrets.resendKey) fail('Credencial Resend não configurada.',503);
        if(state.safe.resend_webhook_configured) return res.status(200).json({ok:true,already_configured:true,webhook_id:state.safe.resend_webhook_id});
        const endpoint='https://saas.atrstudio.com.br/api/lead-hunter?path=/resend-webhook';
        const response=await fetchImpl('https://api.resend.com/webhooks',{
          method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
          headers:{Authorization:`Bearer ${secrets.resendKey}`,'Content-Type':'application/json'},
          body:JSON.stringify({endpoint,events:['email.sent','email.delivered','email.delivery_delayed','email.bounced','email.complained','email.failed','email.suppressed','email.opened','email.clicked']})
        });
        const result=await response.json().catch(()=>({}));
        if(!response.ok) fail(text(result?.message || result?.error || 'O Resend recusou a criação do webhook. Se a API Key for apenas de envio, crie o webhook no painel e salve o signing secret.',400),response.status>=400&&response.status<600?response.status:502);
        const webhookId=text(result?.id,160),signingSecret=String(result?.signing_secret || '');
        if(!webhookId||!signingSecret.startsWith('whsec_')) fail('O Resend não retornou os dados completos do webhook.',502);
        await rpc('atr_hunter_save_connections',{p_actor:ctx.user.id,p_config:{free_mode:state.safe.free_mode===true,search_provider:state.provider,ai_provider:state.aiProvider,model:state.model,auto_validate:state.safe.auto_validate,auto_ai:state.safe.auto_ai,resend_from_email:state.safe.resend_from_email,resend_from_name:state.safe.resend_from_name,resend_webhook_id:webhookId},p_secrets:{resend_webhook_secret:signingSecret}});
        return res.status(201).json({ok:true,webhook_id:webhookId,endpoint});
      }
      if (path==='/connections/test' && req.method==='POST') {
        await rpc('atr_hunter_claim_search',{p_actor:ctx.user.id,p_product:'connection-test',p_niche:'Teste de integração',p_region:'ATR Studio'});
        const secrets=await connectionSecrets(state,rpc,env);
        return res.status(200).json(await testConnection(state,secrets,{fetchImpl}));
      }
      if (path === '/catalog' && req.method === 'PUT') {
        const catalog = productCatalog(body.products);
        await db(`/rest/v1/atr_hunter_config?singleton=eq.true&tenant_id=eq.${ctx.tid}`, 'PATCH', { products: catalog });
        return res.status(200).json({ products: catalog });
      }
      if (path === '/search' && req.method === 'POST') {
        const product = products.find(p => p.code === body.product_code);
        const niche = text(body.niche, 100), region = text(body.region, 160), radiusKm = [0,5,10,25,50].includes(Number(body.radius_km)) ? Number(body.radius_km) : 0;
        const center = body.center && Number.isFinite(Number(body.center.latitude)) && Number.isFinite(Number(body.center.longitude)) ? {latitude:Number(body.center.latitude),longitude:Number(body.center.longitude)} : null;
        if (!product || !product.niches.includes(niche) || !region) fail('Selecione produto, nicho e região.');
        if (!providerConfigured) { searchStage = 'connection_required'; fail('Conecte uma fonte no painel do caçador.',503); }
        // Claim the quota atomically before the external request; failed calls also consume quota.
        searchStage = 'quota';
        await rpc('atr_hunter_claim_search', { p_actor: ctx.user.id, p_product: product.code, p_niche: niche, p_region: region });
        searchStage = 'provider_unavailable';
        let result,autoImported=[],autoAudits=[];
        const priorIds = new Set(), importedIds = new Set();
        let priorCountKnown = true;
        async function importSearchRows(rows) {
          if (!rows.length) return [];
          searchStage = 'storage_unavailable';
          const keys = [...new Set(rows.map(row => row.dedupe_key).filter(key => /^[a-f0-9]{64}$/.test(key)))];
          if (!keys.length) priorCountKnown = false;
          else try {
            const prior = await db(`/rest/v1/atr_hunter_prospects?tenant_id=eq.${enc(ctx.tid)}&dedupe_key=in.(${keys.join(',')})&select=id`);
            if (!Array.isArray(prior)) priorCountKnown = false;
            else for (const row of prior) if (row.id && !importedIds.has(row.id)) priorIds.add(row.id);
          } catch { priorCountKnown = false; }
          const saved = await rpc('atr_hunter_import', { p_actor: ctx.user.id, p_rows: rows });
          for (const row of saved) if (row.id) importedIds.add(row.id);
          return saved;
        }
        if(state.provider==='places'){
          const secrets=await connectionSecrets(state,rpc,env);
          try{
            result=await placesSearch({key:secrets.placesKey,niche,region,cursor:body.cursor,radiusKm,center,limit:20,fetchImpl});
          } catch(error) {
            const message=String(error?.providerMessage || error?.message || '');
            const googleBlocked=[401,403].includes(Number(error.statusCode || error.status))
              || /billing|permission_denied|caller does not have permission|request_denied/i.test(message);
            if(!googleBlocked || !state.safe.ai_ready || !state.gateway_auth) fail(intelligenceError(error),error.statusCode || error.status || 502);
            try {
              result=await nativeSearch({provider:'gateway',key:'',gatewayKey:secrets.gatewayKey,model:state.model,product,niche,region,limit:10,fetchImpl});
              result={...result,fallback_reason:'google_places_unavailable',requested_radius_km:radiusKm};
            } catch(fallbackError) {
              fail(intelligenceError(fallbackError),fallbackError.statusCode || fallbackError.status || 502);
            }
          }
          const ranked=[];
          let analyzed=0,aiUsed=0;
          for(const candidate of result.candidates || []){
            let prospect=null,analysisError='';
            if(candidate.website && candidate.business_status!=='CLOSED_PERMANENTLY' && analyzed<3){
              analyzed++;
              try{
                const rows=await inspectPlace({placeId:candidate.place_id,key:secrets.placesKey,geminiKey:secrets.geminiKey,gatewayKey:secrets.gatewayKey,model:state.model,product,niche,region,fetchImpl});
                const saved=await importSearchRows(rows);
                if(saved?.[0]){
                  const useAi=state.safe.auto_ai&&state.safe.ai_ready&&aiUsed<2;if(useAi)aiUsed++;
                  prospect=state.safe.auto_validate?await auditRecord(ctx,saved[0],state,useAi):saved[0];
                  autoImported.push(prospect);
                  autoAudits.push({id:prospect.id,state:prospect.validation?.state || prospect.data_quality || 'unverified'});
                }
              }catch(error){analysisError=text(error.message,240);}
            }
            ranked.push({...candidate,...prospectingRank(candidate,prospect,product,niche),analysis_error:analysisError});
          }
          result.candidates=ranked.sort((a,b)=>(b.potential_score||0)-(a.potential_score||0));
        }
        else if (state.provider==='osm') {
          try { result=await osmSearch({product,niche,region,radiusKm,limit:20,fetchImpl}); }
          catch(error) { fail(intelligenceError(error),error.statusCode || error.status || 502); }
        }
        else if (state.provider==='custom') result=await discover({url:env.HUNTER_DISCOVERY_URL,key:env.HUNTER_DISCOVERY_KEY,product,niche,region,cursor:body.cursor,fetchImpl});
        else {
          const secrets=await connectionSecrets(state,rpc,env);
          try {result=await nativeSearch({provider:state.provider,key:secrets.tavilyKey,gatewayKey:secrets.gatewayKey,model:state.model,product,niche,region,limit:5,fetchImpl});}
          catch(error) {fail(intelligenceError(error),error.status || 502);}
        }
        const imported = await importSearchRows(result.rows);
        const audits=[...autoAudits],auditBudget=state.safe.auto_ai&&state.safe.ai_ready?2:5;
        if (state.safe.auto_validate) for (const p of imported.slice(0,auditBudget)) {
          try {const updated=await auditRecord(ctx,p,state,state.safe.auto_ai);audits.push({id:p.id,state:updated.validation?.state || 'unverified'});}
          catch(error) {audits.push({id:p.id,state:'failed',error:text(error.message,300)});}
        }
        const results=[...autoImported,...imported].filter((item,index,all)=>item?.id&&all.findIndex(x=>x?.id===item.id)===index);
        return res.status(200).json({results,previously_saved:priorCountKnown ? results.filter(row => priorIds.has(row.id)).length : null,candidates:result.candidates || [],next_cursor:result.next_cursor || '',provider:result.provider,excluded:result.excluded || 0,audits,audits_pending:state.safe.auto_validate?Math.max(0,imported.length-auditBudget):imported.length,auto_analyzed:autoImported.length,center:result.center || null,radius_km:result.radius_km || radiusKm,fallback_reason:result.fallback_reason || '',requested_radius_km:result.requested_radius_km ?? radiusKm});
      }
      if(path==='/places/inspect' && req.method==='POST'){
        const product=products.find(p=>p.code===body.product_code),niche=text(body.niche,100),region=text(body.region,160);
        if(!product || !product.niches.includes(niche) || !region)fail('Selecione produto, nicho e região.');
        await rpc('atr_hunter_claim_search',{p_actor:ctx.user.id,p_product:product.code,p_niche:niche,p_region:region});
        const secrets=await connectionSecrets(state,rpc,env);
        let rows;try{rows=await inspectPlace({placeId:body.place_id,key:secrets.placesKey,geminiKey:secrets.geminiKey,gatewayKey:secrets.gatewayKey,model:state.model,product,niche,region,fetchImpl});}catch(error){if(error.status)throw error;fail(intelligenceError(error),502);}
        const imported=await rpc('atr_hunter_import',{p_actor:ctx.user.id,p_rows:rows});
        const results=[];for(const p of imported){try{results.push(await auditRecord(ctx,p,state,state.safe.auto_ai));}catch{results.push({...p,audit_error:'Auditoria pendente. Abra a ficha para validar.'});}}
        return res.status(201).json({results});
      }
      if (path==='/audits/batch' && req.method==='POST') {
        const ids=Array.isArray(body.ids)?[...new Set(body.ids)]:[];
        if (!ids.length || ids.length>(body.use_ai===true?3:5)) fail('Selecione até cinco empresas por lote técnico ou três com IA.');
        const results=[];
        for (const id of ids) {const p=await getProspect(ctx,uuid(id));try {const updated=await auditRecord(ctx,p,state,body.use_ai===true);results.push({id:p.id,state:updated.validation?.state || 'unverified'});}catch(error){results.push({id:p.id,state:'failed',error:text(error.message,300)});}}
        return res.status(200).json({results});
      }
      if (path === '/prospects' && req.method === 'POST') {
        const product = products.find(p => p.code === body.product_code);
        if (!product || !product.niches.includes(body.niche)) fail('Selecione um produto e nicho válidos.');
        const row = normalizeProspect(body, product.code, body.niche, text(body.city, 160));
        const data = await rpc('atr_hunter_import', { p_actor: ctx.user.id, p_rows: [row] });
        if(state.safe.auto_validate&&data?.[0]){try{return res.status(201).json(await auditRecord(ctx,data[0],state,state.safe.auto_ai));}catch(error){return res.status(201).json({...data[0],audit_error:text(error.message,300)});}}
        return res.status(201).json(data?.[0]);
      }
      if (path === '/prospects/map' && req.method === 'GET') {
        let filter = `tenant_id=eq.${ctx.tid}&archived=eq.${url.searchParams.get('archived') === 'true'}&latitude=not.is.null&longitude=not.is.null&order=updated_at.desc&limit=1000`;
        const product = url.searchParams.get('product');
        if (product) { if (!products.some(p => p.code === product)) fail('Produto inválido.'); filter += `&product_codes=cs.${enc(`{${product}}`)}`; }
        const status = url.searchParams.get('status');
        if (status) { if (!['found','contacted','qualifying','qualified','discarded','handed_off'].includes(status)) fail('Situação inválida.'); filter += `&status=eq.${status}`; }
        const quality=url.searchParams.get('quality');if(quality){if(!['pending','verified','conflict','unverified'].includes(quality))fail('Qualidade inválida.');filter+=`&data_quality=eq.${quality}`;}
        const rows = await db(`/rest/v1/atr_hunter_prospects?${filter}&select=id,name,city,niche,latitude,longitude,status,data_quality,product_codes,updated_at`);
        return res.status(200).json({ results: rows, truncated: rows.length >= 1000 });
      }
      if (path === '/prospects' && req.method === 'GET') {
        const page = Math.min(1000, Math.max(0, Math.trunc(Number(url.searchParams.get('page')) || 0)));
        let filter = `tenant_id=eq.${ctx.tid}&archived=eq.${url.searchParams.get('archived') === 'true'}&order=updated_at.desc&limit=51&offset=${page * 50}`;
        const product = url.searchParams.get('product');
        if (product) { if (!products.some(p => p.code === product)) fail('Produto inválido.'); filter += `&product_codes=cs.${enc(`{${product}}`)}`; }
        const status = url.searchParams.get('status');
        if (status) { if (!['found','contacted','qualifying','qualified','discarded','handed_off'].includes(status)) fail('Situação inválida.'); filter += `&status=eq.${status}`; }
        const quality=url.searchParams.get('quality');if(quality){if(!['pending','verified','conflict','unverified'].includes(quality))fail('Qualidade inválida.');filter+=`&data_quality=eq.${quality}`;}
        const rows = await db(`/rest/v1/atr_hunter_prospects?${filter}&select=*`);
        return res.status(200).json({ results: rows.slice(0,50), has_more: rows.length > 50, page });
      }
      const match = path.match(/^\/prospects\/([^/]+)(?:\/(events|promote|audit|apply-suggestion|contact-event|email-send))?$/);
      if (match) {
        const prospect = await getProspect(ctx, match[1]);
        if (match[2]==='audit' && req.method==='POST') return res.status(200).json(await auditRecord(ctx,prospect,state,body.use_ai===true));
        if (match[2]==='apply-suggestion' && req.method==='POST') {
          const index=Number(body.index),report=prospect.validation;
          if (!Number.isInteger(index) || index<0 || !report?.audit_id || report.audit_id!==body.audit_id || report.fingerprint!==auditFingerprint(prospect)) fail('Sugestão desatualizada. Execute uma nova auditoria.',409);
          const suggestion=report.suggestions?.[index];
          if (!suggestion || !['phone','email','tax_id'].includes(suggestion.field) || !suggestion.evidence_ids?.length) fail('Sugestão sem evidência válida.');
          const normalized=normalizeProspect({...prospect,[suggestion.field]:suggestion.value},prospect.product_codes[0],prospect.niche,prospect.city,prospect.provider);
          const data=await rpc('atr_hunter_apply_suggestion',{p_actor:ctx.user.id,p_id:prospect.id,p_audit:report.audit_id,p_index:index,p_dedupe:normalized.dedupe_key});
          return res.status(200).json(data);
        }
        if (!match[2] && req.method === 'GET') return res.status(200).json(prospect);
        if (!match[2] && req.method === 'PATCH') {
          const changes = sanitizeUpdate(body);
          const result = await rpc('atr_hunter_update', { p_actor: ctx.user.id, p_id: prospect.id, p_changes: changes });
          return res.status(200).json(result);
        }
        if (match[2] === 'events' && req.method === 'GET') {
          const rows = await db(`/rest/v1/atr_hunter_events?tenant_id=eq.${ctx.tid}&prospect_id=eq.${prospect.id}&order=created_at.desc&limit=100&select=id,event_type,created_at,details`);
          return res.status(200).json(rows);
        }
        if (match[2] === 'contact-event' && req.method === 'POST') {
          if (prospect.archived || prospect.status !== 'handed_off' || prospect.contact_permission !== 'granted') fail('O contato só pode ser registrado após encaminhamento e autorização comprovada.',409);
          const channel=text(body.channel,40), providerMessageId=text(body.provider_message_id,300), conversationId=text(body.conversation_id,200);
          if (channel !== 'whatsapp' || !providerMessageId || !conversationId) fail('Confirmação do provedor incompleta.');
          const externalEventId=`whatsapp:${providerMessageId}`;
          try {
            await db('/rest/v1/atr_hunter_events','POST',{tenant_id:ctx.tid,prospect_id:prospect.id,actor_id:ctx.user.id,event_type:'WhatsApp aceito pelo provedor',external_event_id:externalEventId,details:{channel:'whatsapp',provider_message_id:providerMessageId,conversation_id:conversationId,status:'sent',confirmed_by:'meta_cloud'}});
          } catch(error) {
            if (Number(error.status)===409) return res.status(200).json({ok:true,duplicate:true});
            throw error;
          }
          return res.status(201).json({ok:true,duplicate:false});
        }
        if (match[2] === 'email-send' && req.method === 'POST') {
          if (prospect.archived || prospect.status !== 'handed_off' || prospect.contact_permission !== 'granted') fail('O e-mail só pode ser enviado após encaminhamento e autorização comprovada.',409);
          if (!prospect.email) fail('Esta empresa não possui e-mail comercial validado na ficha.',409);
          const subject=text(body.subject,180), message=text(body.message,8000);
          if (!subject || !message) fail('Informe assunto e mensagem.');
          if (!state.safe.email_ready) fail('Configure o provedor de e-mail do Caçador antes do envio.',503);
          const secrets=await connectionSecrets(state,rpc,env);
          if(!secrets.resendKey) fail('Credencial de e-mail não configurada.',503);
          const fromName=text(state.safe.resend_from_name || 'ATR Studio',120).replace(/[<>\r\n]/g,'');
          const fromEmail=text(state.safe.resend_from_email,254);
          const unsubscribeToken=randomBytes(32).toString('base64url'),unsubscribeDigest=unsubscribeHash(unsubscribeToken);
          const unsubscribeUrl=`https://saas.atrstudio.com.br/api/lead-hunter?path=/unsubscribe&token=${encodeURIComponent(unsubscribeToken)}`;
          await db('/rest/v1/atr_hunter_events','POST',{tenant_id:ctx.tid,prospect_id:prospect.id,actor_id:ctx.user.id,event_type:'Opt-out de e-mail preparado',external_event_id:`unsubscribe:${unsubscribeDigest}`,details:{channel:'email',status:'prepared'}});
          const outbound=`${message}\n\n---\nNão deseja receber novos e-mails comerciais? Descadastre-se: ${unsubscribeUrl}`;
          const response=await fetchImpl('https://api.resend.com/emails',{
            method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),
            headers:{Authorization:`Bearer ${secrets.resendKey}`,'Content-Type':'application/json'},
            body:JSON.stringify({from:`${fromName} <${fromEmail}>`,to:[prospect.email],subject,text:outbound,headers:{'List-Unsubscribe':`<${unsubscribeUrl}>`,'List-Unsubscribe-Post':'List-Unsubscribe=One-Click'}})
          });
          const result=await response.json().catch(()=>({}));
          if(!response.ok) fail(text(result?.message || result?.error || 'O provedor recusou o envio do e-mail.',300), response.status>=400&&response.status<600?response.status:502);
          const providerId=text(result?.id,300);
          if(!providerId) fail('O provedor não confirmou o identificador do envio.',502);
          try{
            await db('/rest/v1/atr_hunter_events','POST',{tenant_id:ctx.tid,prospect_id:prospect.id,actor_id:ctx.user.id,event_type:'E-mail aceito pelo provedor',external_event_id:`resend:${providerId}`,details:{channel:'email',provider:'resend',provider_message_id:providerId,lead_id:prospect.lead_id || null,accepted_at:new Date().toISOString(),to:prospect.email,subject,status:'accepted'}});
          }catch(error){if(Number(error.status)===409)return res.status(200).json({ok:true,duplicate:true,message_id:providerId});throw error;}
          return res.status(201).json({ok:true,duplicate:false,message_id:providerId});
        }
        if (match[2] === 'promote' && req.method === 'POST') {
          const result = await rpc('atr_hunter_promote', { p_actor: ctx.user.id, p_id: prospect.id });
          return res.status(200).json(result);
        }
      }
      fail('Rota não encontrada.', 404);
    } catch (error) {
      const status = Number(error.status) || 500;
      const code = searchStage === 'quota' ? (status === 429 ? 'daily_limit' : 'storage_unavailable')
        : searchStage === 'provider_unavailable' && status === 429 ? 'provider_rate_limit' : searchStage;
      return res.status(status).json({ error: status === 500 ? 'Não foi possível concluir a solicitação.' : error.message, ...(code ? {code} : {}) });
    }
  };
}
