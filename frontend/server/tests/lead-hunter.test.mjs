import test from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { isAuthorized, normalizeProspect, qualification, sanitizeUpdate, discover, verifySignature, productCatalog, PRODUCTS } from '../lead-hunter/core.mjs';
import { createHandler, verifyResendWebhook } from '../lead-hunter/handler.mjs';

test('Resend webhook verifier accepts a valid Svix signature and rejects tampering',()=>{
  const raw='{"type":"email.delivered","data":{"email_id":"email_123"}}';
  const id='msg_123456789',timestamp=String(Math.floor(Date.now()/1000));
  const secretBytes=Buffer.from('01234567890123456789012345678901');
  const secret='whsec_'+secretBytes.toString('base64');
  const signature=createHmac('sha256',secretBytes).update(`${id}.${timestamp}.${raw}`).digest('base64');
  assert.equal(verifyResendWebhook(raw,{'svix-id':id,'svix-timestamp':timestamp,'svix-signature':`v1,${signature}`},secret),true);
  assert.equal(verifyResendWebhook(raw+'x',{'svix-id':id,'svix-timestamp':timestamp,'svix-signature':`v1,${signature}`},secret),false);
});

test('Vercel entry loads as native ESM and rejects anonymous requests', async () => {
  const entry = await import('../../api/lead-hunter.mjs');
  assert.equal(entry.config.api.bodyParser, false);
  const res = response();
  await entry.default({ method: 'GET', url: '/api/lead-hunter?path=/access', headers: {} }, res);
  assert.equal(res.code, 401);
});

const tenant = '11111111-1111-4111-8111-111111111111';
const actor = '22222222-2222-4222-8222-222222222222';
const profile = { id: actor, tenant_id: tenant, active_tenant_id: tenant, role: 'admin', is_super_admin: true };
const config = { tenant_id: tenant, products: PRODUCTS, daily_search_limit: 30 };
const raw = { name: 'Fixture business', city: 'São Paulo', source_url: 'https://example.com/business', phone: '(11) 99999-1234' };
const goodQualification = { need: 'Organizar estoque', timeframe: 'Este mês', evidence: 'Contato solicitou demonstração e confirmou preço viável.', requested_action: 'demo', product_fit: true, price_accepted: true, quoted_price: 149 };
test('tenant admins, client roles and super admins of other companies are denied', () => {
  assert.equal(isAuthorized(profile, config, tenant), true);
  for (const p of [{ ...profile, is_super_admin: false }, { ...profile, role: 'client' }, { ...profile, tenant_id: 'other' }]) assert.equal(isAuthorized(p, config, tenant), false);
  assert.equal(isAuthorized(profile, config, 'another-active-company'), false);
  assert.equal(isAuthorized(profile, {}, tenant), false);
});
test('qualification requires a positive quoted price when price was accepted', () => {
  assert.equal(qualification(goodQualification).qualified,true);
  assert.equal(qualification(goodQualification).quoted_price,149);
  assert.equal(qualification({...goodQualification,quoted_price:0}).qualified,false);
  assert.equal(qualification({...goodQualification,quoted_price:'abc'}).qualified,false);
});

test('provider cannot assert consent, WhatsApp verification or purchase intent', () => {
  const row = normalizeProspect({ ...raw, status: 'qualified', whatsapp: true, contact_permission: 'granted', qualification: goodQualification }, 'adegapro', 'Adegas', 'São Paulo');
  assert.equal(row.website_status, 'not_located');
  for (const key of ['status', 'whatsapp', 'contact_permission', 'qualification']) assert.equal(key in row, false);
});
test('phone formatting, country prefix and repeated discovery preserve identity', () => {
  const a = normalizeProspect(raw, 'adegapro', 'Adegas', 'SP');
  const b = normalizeProspect({ ...raw, phone: '+55 11 99999-1234' }, 'atr-saas', 'Varejo', 'SP');
  assert.equal(a.dedupe_key, b.dedupe_key);
});
test('reject missing provenance, javascript URLs, invalid email and missing region', () => {
  for (const row of [{ ...raw, source_url: '' }, { ...raw, website: 'javascript:alert(1)' }, { ...raw, email: 'bad' }, { ...raw, city: '' }]) assert.throws(() => normalizeProspect(row, 'adegapro', 'Adegas', ''));
});
test('every qualification criterion is required; a score is never probability', () => {
  assert.equal(qualification(goodQualification).qualified, true);
  assert.equal(qualification(goodQualification).score, 100);
  for (const key of Object.keys(goodQualification)) assert.equal(qualification({ ...goodQualification, [key]: typeof goodQualification[key] === 'boolean' ? false : '' }).qualified, false);
  assert.equal(qualification({ qualified: true, score: 100 }).qualified, false);
});
test('updates reject privilege, ownership and direct qualified-status injection', () => {
  assert.throws(() => sanitizeUpdate({ tenant_id: 'other', is_super_admin: true }));
  assert.throws(() => sanitizeUpdate({ status: 'qualified' }));
  assert.throws(() => sanitizeUpdate({ contact_permission: 'granted' }));
  assert.throws(() => sanitizeUpdate({ qualification: null }));
  assert.throws(() => sanitizeUpdate({ extras: [{ code: 'website', reason: '' }] }));
  assert.deepEqual(sanitizeUpdate({ notes: 'hello', tenant_id: 'other' }), { notes: 'hello' });
});
test('catalog validates identifiers, duplicates and niches', () => {
  assert.equal(productCatalog(PRODUCTS).length, PRODUCTS.length);
  assert.throws(() => productCatalog([...PRODUCTS, PRODUCTS[0]]));
  assert.throws(() => productCatalog([{ code: '../admin', name: 'bad', niches: ['x'] }]));
});
test('discovery requires a configured provider and explicit storage permission', async () => {
  const args = { product: PRODUCTS[0], niche: 'Adegas', region: 'São Paulo', url: 'https://provider.example/search', key: 'test-key' };
  await assert.rejects(discover({ ...args, key: '' }), { status: 503 });
  await assert.rejects(discover({ ...args, fetchImpl: async () => Response.json({ provider: 'fixture', results: [raw] }) }), { status: 502 });
  const result = await discover({ ...args, fetchImpl: async (_url, init) => {
    assert.equal(init.redirect, 'error'); assert.equal(JSON.parse(init.body).limit, 20);
    return Response.json({ provider: 'fixture', storage_allowed: true, results: [raw], next_cursor: 'opaque' });
  } });
  assert.equal(result.rows.length, 1); assert.equal(result.next_cursor, 'opaque');
});
test('oversized streamed provider responses are rejected', async () => {
  await assert.rejects(discover({ url: 'https://provider.example/search', key: 'x', product: PRODUCTS[0], niche: 'Adegas', region: 'SP', fetchImpl: async () => new Response('x'.repeat(1_000_001)) }), { status: 502 });
});
test('webhook signatures bind timestamp and exact payload and reject expired requests', () => {
  const secret = 'test-secret', timestamp = String(Math.floor(Date.now() / 1000)), body = '{"event_id":"signal-1"}';
  const signature = createHmac('sha256', secret).update(`${timestamp}.${body}`).digest('hex');
  assert.equal(verifySignature(body, timestamp, signature, secret), true);
  assert.equal(verifySignature(body + ' ', timestamp, signature, secret), false);
  assert.equal(verifySignature(body, timestamp, signature, secret, Date.now() + 360000), false);
  assert.equal(verifySignature(body, timestamp, signature, ''), false);
});

function response() { return { code: 200, headers: {}, setHeader(k,v) { this.headers[k] = v; }, status(n) { this.code = n; return this; }, json(v) { this.data = v; return this; }, send(v) { this.data = v; return this; } }; }
function mockServer(overrides = {}) {
  const calls = [];
  const fetchImpl = async (url, init) => {
    calls.push({ url, init });
    if (url.endsWith('/auth/v1/user')) return Response.json({ id: actor });
    if (url.includes('/profiles?')) return Response.json([overrides.profile || profile]);
    if (url.includes('/atr_hunter_config?')) return Response.json([config]);
    if (url.includes('/platform_integrations?')) return Response.json(overrides.integrations || []);
    if (url.includes('/atr_hunter_prospects?')) return Response.json([]);
    if (overrides.fetchImpl) return overrides.fetchImpl(url, init);
    throw new Error(`Unexpected test request ${url}`);
  };
  return { calls, handler: createHandler({ env: { SUPABASE_URL: 'https://database.example', SUPABASE_SERVICE_ROLE_KEY: 'test-service', ...overrides.env }, fetchImpl, nativeSearch:overrides.nativeSearch }) };
}
test('anonymous API callers are denied before database configuration is consulted', async () => {
  const res = response(); await createHandler({ env: {}, fetchImpl: () => { throw new Error('Must not fetch'); } })({ method: 'GET', url: '/api/lead-hunter?path=/prospects', headers: {} }, res);
  assert.equal(res.code, 401); assert.equal(res.headers['Cache-Control'], 'private, no-store');
});
test('authenticated tenant admins cannot list data or trigger paid discovery', async () => {
  for (const path of ['/prospects','/search','/catalog']) {
    const { handler, calls } = mockServer({ profile: { ...profile, is_super_admin: false } });
    const res = response(); await handler({ method: 'GET', url: `/api/lead-hunter?path=${path}`, headers: { authorization: 'Bearer test' } }, res);
    assert.equal(res.code, 403); assert.equal(calls.length, 2);
  }
});
test('super admin switched to another company is denied server-side', async () => {
  const { handler } = mockServer({ profile: { ...profile, active_tenant_id: 'another-company' } }), res = response();
  await handler({ method: 'GET', url: '/api/lead-hunter?path=/access', headers: { authorization: 'Bearer test' } }, res);
  assert.equal(res.code, 403);
});
test('product filtering uses PostgREST array containment and fixed owner scope', async () => {
  const { handler, calls } = mockServer(), res = response();
  await handler({ method: 'GET', url: '/api/lead-hunter?path=/prospects&product=adegapro', headers: { authorization: 'Bearer test' } }, res);
  assert.equal(res.code, 200); const url = decodeURIComponent(calls.at(-1).url);
  assert.ok(url.includes('product_codes=cs.{adegapro}')); assert.ok(url.includes(`tenant_id=eq.${tenant}`));
});
test('unconfigured provider reports unavailable rather than an empty successful search', async () => {
  const { handler } = mockServer(), res = response();
  await handler({ method: 'POST', url: '/api/lead-hunter?path=/search', headers: { authorization: 'Bearer test' }, body: JSON.stringify({ product_code: 'adegapro', niche: 'Adegas', region: 'SP' }) }, res);
  assert.equal(res.code, 503);
  assert.equal(res.data.code, 'connection_required');
});
test('signed streamed callbacks use database signature verification and preserve UTF-8 split boundaries', async () => {
  const raw = JSON.stringify({ event_id: 'event-fixture-01', prospect_id: actor, qualification: { ...goodQualification, need: 'Gestão de estoque' } });
  const bytes = Buffer.from(raw), split = bytes.indexOf(Buffer.from('ã')) + 1;
  const timestamp = String(Math.floor(Date.now() / 1000)), signature = 'a'.repeat(64);
  const req = { method: 'POST', url: '/api/lead-hunter?path=/webhook', headers: { 'x-hunter-timestamp': timestamp, 'x-hunter-signature': signature },
    async *[Symbol.asyncIterator]() { yield bytes.subarray(0,split); yield bytes.subarray(split); } };
  let applied;
  const handler = createHandler({ env: { SUPABASE_URL: 'https://database.example', SUPABASE_SERVICE_ROLE_KEY: 'fixture-key' }, fetchImpl: async (url, init) => {
    if(url.includes('/rpc/atr_hunter_verify_webhook_signature')) { const payload=JSON.parse(init.body); assert.equal(payload.p_raw,raw); return Response.json(true); }
    if(url.includes('/rpc/atr_hunter_apply_signal')) { applied=JSON.parse(init.body); return Response.json({ ok: true, status: 'handed_off' }); }
    throw new Error(`Unexpected test request ${url}`);
  } });
  const res = response(); await handler(req,res);
  assert.equal(res.code,200); assert.equal(applied.p_changes.qualification.need,'Gestão de estoque');
});

test('public one-click unsubscribe denies future contact and records an event', async()=>{
  const token='A'.repeat(43);
  const calls=[];
  const handler=createHandler({env:{SUPABASE_URL:'https://database.example',SUPABASE_SERVICE_ROLE_KEY:'fixture-key'},fetchImpl:async(url,init={})=>{
    calls.push({url,init});
    if(url.includes('/atr_hunter_events?external_event_id=eq.')) return Response.json([{tenant_id:tenant,prospect_id:actor}]);
    if(url.includes('/atr_hunter_prospects?')) return Response.json([{id:actor,contact_permission:'denied'}]);
    if(url.endsWith('/rest/v1/atr_hunter_events')) return Response.json([{id:'event'}],{status:201});
    throw new Error(`Unexpected test request ${url}`);
  }});
  const res=response();
  await handler({method:'GET',url:`/api/lead-hunter?path=/unsubscribe&token=${token}`,headers:{}},res);
  assert.equal(res.code,200);
  const patch=calls.find(x=>x.url.includes('/atr_hunter_prospects?'));
  assert.equal(patch.init.method,'PATCH');
  const payload=JSON.parse(patch.init.body);
  assert.equal(payload.contact_permission,'denied');
  assert.match(payload.permission_evidence,/Opt-out solicitado/);
});

test('Resend accepted email event records the CRM lead and provider acceptance', async () => {
  const prospectId='33333333-3333-4333-8333-333333333333';
  const leadId='44444444-4444-4444-8444-444444444444';
  const prospect={id:prospectId,tenant_id:tenant,name:'Empresa Exemplo',status:'handed_off',archived:false,contact_permission:'granted',email:'contato@empresa.example',lead_id:leadId};
  const events=[];
  const handler=createHandler({env:{SUPABASE_URL:'https://database.example',SUPABASE_SERVICE_ROLE_KEY:'fixture-key'},fetchImpl:async(url,init={})=>{
    if(url.endsWith('/auth/v1/user'))return Response.json({id:actor});
    if(url.includes('/profiles?'))return Response.json([profile]);
    if(url.includes('/atr_hunter_config?'))return Response.json([config]);
    if(url.includes('/platform_integrations?'))return Response.json([{config:{resend_from_email:'comercial@saas.atrstudio.com.br',resend_from_name:'ATR Studio'},secret_refs:{resend_api_key:'resend-key-ref'}}]);
    if(url.includes('/atr_hunter_prospects?'))return Response.json([prospect]);
    if(url.includes('/rpc/read_integration_secret'))return Response.json('fixture-resend-key');
    if(url==='https://api.resend.com/emails')return Response.json({id:'msg_fixture_123'});
    if(url.endsWith('/rest/v1/atr_hunter_events')){events.push(JSON.parse(init.body));return Response.json([{id:'event-fixture'}],{status:201});}
    throw new Error(`Unexpected request ${url}`);
  }});
  const res=response();
  await handler({method:'POST',url:`/api/lead-hunter?path=/prospects/${prospectId}/email-send`,headers:{authorization:'Bearer fixture-token'},body:JSON.stringify({subject:'Assunto',message:'Mensagem revisada'})},res);
  assert.equal(res.code,201);
  const event=events.find(item=>item.event_type==='E-mail aceito pelo provedor');
  assert.ok(event);
  assert.equal(event.prospect_id,prospectId);
  assert.equal(event.details.lead_id,leadId);
  assert.equal(event.details.provider_message_id,'msg_fixture_123');
  assert.equal(event.details.status,'accepted');
  assert.ok(event.details.accepted_at);
});

test('Resend webhook preserves the lead reference and provider event timestamp', async () => {
  const prospectId='33333333-3333-4333-8333-333333333333';
  const leadId='44444444-4444-4444-8444-444444444444';
  const providerId='msg_fixture_456';
  const raw=JSON.stringify({type:'email.delivered',created_at:'2026-11-11T18:00:00.000Z',data:{email_id:providerId,to:['contato@empresa.example'],subject:'Assunto'}});
  const svixId='msg_1234567890';
  const timestamp=String(Math.floor(Date.now()/1000));
  const secretBytes=Buffer.from('01234567890123456789012345678901');
  const secret='whsec_'+secretBytes.toString('base64');
  const signature=createHmac('sha256',secretBytes).update(`${svixId}.${timestamp}.${raw}`).digest('base64');
  let inserted;
  const handler=createHandler({env:{SUPABASE_URL:'https://database.example',SUPABASE_SERVICE_ROLE_KEY:'fixture-key'},fetchImpl:async(url,init={})=>{
    if(url.includes('/platform_integrations?provider=eq.lead_hunter'))return Response.json([{secret_refs:{resend_webhook_secret:'resend-webhook-ref'}}]);
    if(url.includes('/rpc/read_integration_secret'))return Response.json(secret);
    if(url.includes('/atr_hunter_events?external_event_id=eq.resend%3A'))return Response.json([{tenant_id:tenant,prospect_id:prospectId,details:{lead_id:leadId}}]);
    if(url.endsWith('/rest/v1/atr_hunter_events')){inserted=JSON.parse(init.body);return Response.json([{id:'event-fixture'}],{status:201});}
    throw new Error(`Unexpected request ${url}`);
  }});
  const res=response();
  await handler({method:'POST',url:'/api/lead-hunter?path=/resend-webhook',headers:{'svix-id':svixId,'svix-timestamp':timestamp,'svix-signature':`v1,${signature}`},body:raw},res);
  assert.equal(res.code,200);
  assert.equal(inserted.prospect_id,prospectId);
  assert.equal(inserted.details.lead_id,leadId);
  assert.equal(inserted.details.provider_message_id,providerId);
  assert.equal(inserted.details.status,'delivered');
  assert.equal(inserted.details.provider_event_at,'2026-11-11T18:00:00.000Z');
});

test('search distinguishes previously stored fichas using a tenant-scoped lookup', async () => {
  const row={id:'existing-fixture'};
  const handler=createHandler({env:{SUPABASE_URL:'https://database.example',SUPABASE_SERVICE_ROLE_KEY:'fixture',
    HUNTER_DISCOVERY_URL:'https://provider.example/search',HUNTER_DISCOVERY_KEY:'fixture'},
    fetchImpl:async(url,init)=>{
      url=String(url);
      if(url.endsWith('/auth/v1/user')) return Response.json({id:actor});
      if(url.includes('/profiles?')) return Response.json([profile]);
      if(url.includes('/atr_hunter_config?')) return Response.json([config]);
      if(url.includes('/platform_integrations?')) return Response.json([{config:{auto_validate:false}}]);
      if(url.includes('/rpc/atr_hunter_claim_search')) return Response.json(true);
      if(url==='https://provider.example/search') return Response.json({storage_allowed:true,provider:'custom',results:[
        {source_id:'enterprise-fixture',name:'Empresa fixture',city:'SP',source_url:'https://source.example/fixture'}]});
      if(url.includes('/atr_hunter_prospects?')) {
        assert.match(url,new RegExp('tenant_id=eq.'+tenant));
        assert.match(url,/dedupe_key=in\.\([a-f0-9]{64}\)&select=id$/);
        return Response.json([row]);
      }
      if(url.includes('/rpc/atr_hunter_import')) return Response.json([row]);
      throw new Error(`Unexpected request ${url}`);
    }});
  const res=response();
  await handler({method:'POST',url:'/api/lead-hunter?path=/search',headers:{authorization:'Bearer fixture'},
    body:{product_code:'adegapro',niche:'Adegas',region:'SP'}},res);
  assert.equal(res.code,200);
  assert.equal(res.data.previously_saved,1);
  assert.equal(res.data.results.length,1);
});

test('Google 403 fails explicitly without fallback or automatic import',async()=>{
 let attempted=0, fallback=0;
 const {handler,calls}=mockServer({env:{GOOGLE_PLACES_API_KEY:'fixture',GEMINI_API_KEY:'gemini-fixture',AI_GATEWAY_API_KEY:'gateway-fixture'},integrations:[{config:{search_provider:'places',ai_provider:'gemini',model:'gemini-3.5-flash-lite',auto_ai:false}}],nativeSearch:async()=>{fallback++;throw Error('must not invoke alternate provider');},fetchImpl:async(url)=>{
  if(url.includes('/rpc/atr_hunter_claim_search'))return Response.json(null);
  if(url==='https://places.googleapis.com/v1/places:searchText'){attempted++;return Response.json({error:{message:'The caller does not have permission'}},{status:403});}
  throw Error('unexpected fixture request');
 }});
 const res=response();await handler({method:'POST',url:'/api/lead-hunter?path=/search',headers:{authorization:'Bearer test'},body:JSON.stringify({product_code:'adegapro',niche:'Adegas',region:'SP'})},res);
 assert.equal(res.code,403);assert.equal(attempted,1);assert.equal(fallback,0);assert.match(res.data.error,/OpenStreetMap/);assert.equal(calls.some(x=>x.url.includes('/rpc/atr_hunter_import')),false);
});
test('Google results remain transient; no automatic details, import, or AI',async()=>{
 let attempted=0;
 const {handler,calls}=mockServer({env:{GOOGLE_PLACES_API_KEY:'fixture',GEMINI_API_KEY:'gemini-fixture'},integrations:[{config:{search_provider:'places',ai_provider:'gemini',model:'gemini-3.5-flash-lite',auto_validate:true,auto_ai:true}}],fetchImpl:async(url)=>{
  if(url.includes('/rpc/atr_hunter_claim_search'))return Response.json(null);
  if(url==='https://places.googleapis.com/v1/places:searchText'){attempted++;return Response.json({places:[{id:'fixture-abcd',displayName:{text:'Fixture'},websiteUri:'https://example.com',businessStatus:'OPERATIONAL'}]});}
  throw Error('unexpected fixture request');
 }});
 const res=response();await handler({method:'POST',url:'/api/lead-hunter?path=/search',headers:{authorization:'Bearer test'},body:JSON.stringify({product_code:'adegapro',niche:'Adegas',region:'SP'})},res);
 assert.equal(res.code,200);assert.equal(attempted,1);assert.deepEqual(res.data.results,[]);assert.equal(res.data.candidates.length,1);assert.equal(calls.some(x=>x.url.includes('/rpc/atr_hunter_import')),false);
});
