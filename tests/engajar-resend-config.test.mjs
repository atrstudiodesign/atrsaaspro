import test from 'node:test';
import assert from 'node:assert/strict';
import {createHandler} from '../frontend/api/engajar-resend-config.mjs';
const token='01234567-89ab-cdef-0123-456789abcdef'.repeat(2);
const key='re_SYNTHETIC_TEST_NOT_A_REAL_KEY';
const env={VERCEL_ENV:'production',RESEND_API_KEY:key,SUPABASE_SERVICE_ROLE_KEY:'synthetic'};
async function run({authorization=`Bearer ${token}`,host='saas.atrstudio.com.br',environment=env,owner=true,existing=null,method='POST'}={}){
 let status,body;const writes=[],calls=[];
 const handler=createHandler({env:environment,fetcher:async(url,options)=>{const name=url.split('/').pop(),inputs=JSON.parse(options.body);calls.push(name);if(name==='store_integration_secret')writes.push(inputs);return {ok:true,json:async()=>name==='read_integration_secret'?(inputs.secret_name==='atr_engajar_worker_secret'?token:existing):name==='engajar_owner_current'?owner:true};}});
 await handler({method,headers:{host,authorization}},{setHeader(){},status(n){status=n;return this;},json(v){body=v;}});return {status,body,writes,calls};
}
test('only internal worker can provision; never exposes key',async()=>{const r=await run();assert.equal(r.status,200);assert.deepEqual(r.body,{configured:true});assert.deepEqual(r.writes,[{secret_name:'engajar_resend_sending_key',secret_value:key}]);});
test('anonymous, wrong secret, disabled owner, wrong origin and preview fail closed',async()=>{for(const [args,status] of [[{authorization:''},401],[{authorization:`Bearer ${'a'.repeat(72)}`},403],[{owner:false},403],[{host:'unrelated.example'},404],[{environment:{...env,VERCEL_ENV:'preview'}},404],[{method:'GET'},405]]){const r=await run(args);assert.equal(r.status,status);assert.equal(r.writes.length,0);}});
test('idempotent, refuses replacing other key',async()=>{assert.equal((await run({existing:key})).writes.length,0);const r=await run({existing:'re_other'});assert.equal(r.status,409);assert.equal(r.writes.length,0);});
import {scopedAudit,SCOPED_DOMAIN} from '../supabase/functions/engajar-api/scoped-audit.mjs';
test('sending-only verification requires fresh provider proof and matching real DNS records',async()=>{
 const now=Date.parse('2026-12-26T12:00:00Z'),proof={domain:SCOPED_DOMAIN,observed_at:new Date(now-1).toISOString(),domain_verified:true,provider_tracking_off:true,dkim_value:'p='+('A'.repeat(120))};
 const lookup=async(name,type)=>name.startsWith('resend._domainkey.')?[proof.dkim_value]:name.startsWith('send.')?['send.forge.rmta.net.']:name.startsWith('rsend.')?['rsend-sae1.forge.rmta.net.']:['v=DMARC1; p=none'];
 const r=await scopedAudit(proof,'comercial@'+SCOPED_DOMAIN,lookup,now);assert.ok(r.domain_verified&&r.spf&&r.dkim&&r.dmarc&&r.provider_tracking_off);
 assert.equal((await scopedAudit({...proof,observed_at:'2026-01-01'},'comercial@'+SCOPED_DOMAIN,lookup,now)).domain_verified,false);
 assert.equal((await scopedAudit(proof,'other@another.domain',lookup,now)).domain_verified,false);
 assert.equal((await scopedAudit(proof,'comercial@'+SCOPED_DOMAIN,async()=>[],now)).spf,false);
 assert.equal((await scopedAudit({...proof,provider_tracking_off:false},'comercial@'+SCOPED_DOMAIN,lookup,now)).domain_verified,false);
});
