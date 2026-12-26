import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {engajarEventKind,forwardEngajarWebhook} from '../lead-hunter/engajar-webhook.mjs';
import {createHandler} from '../lead-hunter/handler.mjs';
const id='11111111-1111-4111-8111-111111111111';
const alias='engajar-a-'+id+'@reply.atrstudio.com.br';
const inbound={type:'email.received',data:{email_id:'inbound-fixture',from:'Owner <owner@example.com>',to:[alias]}};
const headers={'svix-id':'msg_fixture','svix-timestamp':String(Math.floor(Date.now()/1000))};
const bytes=Buffer.from('01234567890123456789012345678901');
const secret='whsec_'+bytes.toString('base64');
function sign(raw){return {...headers,'svix-signature':'v1,'+createHmac('sha256',bytes).update(headers['svix-id']+'.'+headers['svix-timestamp']+'.'+raw).digest('base64')};}
function res(){return {code:0,body:null,setHeader(){},status(n){this.code=n;return this},json(x){this.body=x;return this},send(x){this.body=x;return this}};}
test('only dedicated reply aliases or known Engajar signals are forwarded',()=>{
 assert.equal(engajarEventKind(inbound),'inbound');
 for(const to of ['engajar-a-'+id+'@reply.atrstudio.com.br.evil.test','test@reply.atrstudio.com.br','engajar-a-'+id+'@saas.atrstudio.com.br'])assert.equal(engajarEventKind({...inbound,data:{...inbound.data,to:[to]}}),null);
 assert.equal(engajarEventKind({type:'email.bounced',data:{from:'ATR <comercial@saas.atrstudio.com.br>'}}),'outbound');
 assert.equal(engajarEventKind({type:'email.opened',data:{from:'comercial@saas.atrstudio.com.br'}}),null);
 assert.equal(engajarEventKind({type:'email.delivered',data:{from:'other@saas.atrstudio.com.br'}}),null);
});
test('relay preserves raw signed body, rejects failure, and never redirects',async()=>{
 const raw=JSON.stringify(inbound),h=sign(raw);let called=0;
 const ok=await forwardEngajarWebhook(raw,h,async(url,init)=>{called++;assert.match(url,/^https:\/\/yieztrbgvkzfcghaqfcs\.supabase\.co\/functions\/v1\/engajar-api\?/);assert.equal(init.body,raw);for(const k of Object.keys(h))assert.equal(init.headers[k],h[k]);assert.equal(init.redirect,'error');return Response.json({ok:true});});
 assert.equal(ok,true);assert.equal(called,1);
 assert.equal(await forwardEngajarWebhook(raw,h,async()=>Response.json({error:'no'},{status:401})),false);
 assert.equal(await forwardEngajarWebhook(raw,{},async()=>{throw Error('must not call')}),false);
});
test('shared receiver verifies signatures before routing and retries unavailable Engajar',async()=>{
 const raw=JSON.stringify(inbound);let forwarded=0;
 const handler=createHandler({env:{SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'fixture'},fetchImpl:async(url,init)=>{
 if(url.includes('/platform_integrations?provider=eq.lead_hunter'))return Response.json([{secret_refs:{resend_webhook_secret:'fixture'}}]);
 if(url.includes('/rpc/read_integration_secret'))return Response.json(secret);
 if(url.includes('/functions/v1/engajar-api?')){forwarded++;assert.equal(init.body,raw);return Response.json({ok:true});}
 throw Error('Unexpected: '+url);
 }});
 const req={method:'POST',url:'/api/lead-hunter?path=/resend-webhook',body:raw};
 let r=res();await handler({...req,headers:{...sign(raw),'svix-signature':'v1,invalid'}},r);assert.equal(r.code,401);assert.equal(forwarded,0);
 r=res();await handler({...req,headers:sign(raw)},r);assert.equal(r.code,200);assert.equal(r.body.engajar,true);assert.equal(forwarded,1);
 const failing=createHandler({env:{SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'fixture'},fetchImpl:async(url)=>url.includes('/platform_integrations?')?Response.json([{secret_refs:{resend_webhook_secret:'fixture'}}]):url.includes('/rpc/read_integration_secret')?Response.json(secret):Response.json({error:'temporary'},{status:503})});
 r=res();await failing({...req,headers:sign(raw)},r);assert.equal(r.code,503);
});
test('known Caçador events retain their original path; unknown matching sender goes to Engajar',async()=>{
 const event={type:'email.delivered',data:{email_id:'delivery-fixture',from:'ATR <comercial@saas.atrstudio.com.br>',to:['owner@example.com']}};
 const raw=JSON.stringify(event), req={method:'POST',url:'/api/lead-hunter?path=/resend-webhook',body:raw,headers:sign(raw)};
 for(const known of [true,false]){
  let forwarded=0,inserted=0;
  const handler=createHandler({env:{SUPABASE_URL:'https://db.example',SUPABASE_SERVICE_ROLE_KEY:'fixture'},fetchImpl:async(url,init)=>{
   if(url.includes('/platform_integrations?provider=eq.lead_hunter'))return Response.json([{secret_refs:{resend_webhook_secret:'fixture'}}]);
   if(url.includes('/rpc/read_integration_secret'))return Response.json(secret);
   if(url.includes('atr_hunter_events?external_event_id='))return Response.json(known?[{tenant_id:id,prospect_id:null,details:{lead_id:id}}]:[]);
   if(url.endsWith('/rest/v1/atr_hunter_events')){inserted++;return Response.json([{}],{status:201});}
   if(url.includes('/functions/v1/engajar-api?')){forwarded++;return Response.json({ok:true});}
   throw Error('Unexpected '+url);
  }});
  const r=res();await handler(req,r);assert.equal(r.code,200);
  assert.equal(inserted,known?1:0);assert.equal(forwarded,known?0:1);
 }
});
