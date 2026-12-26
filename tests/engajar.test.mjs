import test from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {engajarAccess} from '../frontend/src/features/engajar/access.mjs';
import {OWNER,OWNER_ID,TENANT,ownerAllowed,template,makeMessage,allowedLink,verifyWebhook,signalType} from '../supabase/functions/engajar-api/model.mjs';
const u={id:OWNER_ID,email:OWNER,email_confirmed_at:'2026-01-01'},p={id:OWNER_ID,email:OWNER,tenant_id:TENANT,active_tenant_id:TENANT,is_super_admin:true,role:'admin'},t={id:TENANT,status:'active'};
test('exact owner, exact active tenant, no client, no impersonation',()=>{
 assert.equal(ownerAllowed(u,p,t),true); assert.equal(engajarAccess({...p,tenant:t}),true);
 for(const patch of [{id:'other'},{email:'other@example.com'},{is_super_admin:false},{role:'client'},{tenant_id:'other'},{active_tenant_id:'other'}]){
 assert.equal(ownerAllowed(u,{...p,...patch},t),false);assert.equal(engajarAccess({...p,...patch,tenant:t}),false);}
 assert.equal(ownerAllowed({...u,email_confirmed_at:null},p,t),false);
 assert.equal(ownerAllowed(u,p,{...t,status:'suspended'}),false);
 assert.equal(engajarAccess({...p,tenant:{...t,status:'suspended'}}),false);
});
test('templates allow only known variables and official HTTPS links',()=>{
 assert.throws(()=>template({name:'a',subject:'a\nb',body:'b'}));
 assert.throws(()=>template({name:'a',subject:'a',body:'{{password}}'}));
 assert.throws(()=>template({name:'a',subject:'a',body:'b',link:'https://atrstudio.com.br.attacker.net/'}));
 assert.equal(allowedLink('https://evil.com@atrstudio.com.br/'),null);
 assert.equal(allowedLink('https://atrstudio.com.br/seo'),'https://atrstudio.com.br/seo');
 const result=template({name:'a',subject:'Olá {{nome}}',body:'Olá {{empresa}}'});assert.equal(result.body,'Olá {{empresa}}');
});
test('separate tracking consent, no PII in token links, optout always present',()=>{
 const e={name:'<script>',company:'ATR',token:'token-e',email:'test@example.com'},m={sender_name:'ATR Studio',sender:'comercial@atrstudio.com.br',inbound_domain:'example.resend.app'},a={token:'token-a',link:'https://atrstudio.com.br/seo',tracking_consent:false},s={subject:'Oi {{nome}}',body:'Olá {{nome}}'};
 const untracked=makeMessage(e,m,a,s,'https://example.com/engajar');
 assert.ok(!untracked.html.includes('<script>'));assert.ok(untracked.html.includes('&lt;script&gt;'));
 assert.ok(!untracked.html.includes('action=open'));assert.ok(untracked.html.includes(a.link));assert.ok(untracked.headers['List-Unsubscribe'].includes('action=optout'));assert.equal(untracked.headers['List-Unsubscribe-Post'],'List-Unsubscribe=One-Click');assert.equal(untracked.reply_to,'engajar-token-e@example.resend.app');
 const tracked=makeMessage(e,m,{...a,tracking_consent:true},s,'https://example.com/engajar');
 assert.match(tracked.html,/action=open/);assert.match(tracked.html,/action=click/);assert.ok(!tracked.html.includes(e.email));
});
test('Svix signatures validate raw body and reject tamper, stale and invalid secret',async()=>{
 const secretBytes=Buffer.from('a-test-secret-only'),secret='whsec_'+secretBytes.toString('base64'),id='msg_test',ts=String(Math.floor(Date.now()/1000)),raw='{"type":"email.received"}',sig=createHmac('sha256',secretBytes).update(id+'.'+ts+'.'+raw).digest('base64');
 const headers=new Headers({'svix-id':id,'svix-timestamp':ts,'svix-signature':'v1,'+sig});
 assert.equal(await verifyWebhook(raw,headers,secret),true);assert.equal(await verifyWebhook(raw+' ',headers,secret),false);
 assert.equal(await verifyWebhook(raw,headers,secret,Date.now()+600000),false);assert.equal(await verifyWebhook(raw,headers,'invalid'),false);
 assert.equal(signalType('email.bounced'),'bounced');assert.equal(signalType('email.complained'),'complaint');assert.equal(signalType('email.opened'),null);
});
import {phoneNumber,linkedinUrl,aiRequest,aiOutput} from '../supabase/functions/engajar-api/model.mjs';
test('channel contact validation blocks arbitrary links and invalid numbers',()=>{
 assert.equal(phoneNumber('+5511999999999'),'+5511999999999');
 assert.equal(phoneNumber('javascript:alert(1)'),null);
 assert.equal(linkedinUrl('https://www.linkedin.com/in/test?tracking=abc'),'https://www.linkedin.com/in/test');
 assert.equal(linkedinUrl('https://linkedin.com.evil.test/in/test'),null);
 assert.equal(linkedinUrl('https://www.linkedin.com/login'),null);
});
test('AI explicit request and fixed fields only; draft validated, no contact PII',()=>{
 assert.equal(aiRequest({mode:'draft',product:'ATR OS',purpose:'Apresentação autorizada'}),null);
 assert.deepEqual(aiRequest({confirm:true,mode:'audit',email:'private@example.com'}),{mode:'audit'});
 assert.equal(aiRequest({confirm:true,mode:'draft',product:'other',purpose:'Apresentação autorizada'}),null);
 assert.equal(aiOutput('{"subject":"Oi","body":"{{private}}"}','draft'),null);
 assert.ok(aiOutput('{"subject":"Olá {{nome}}","body":"Podemos conversar?"}','draft'));
 assert.deepEqual(aiOutput('{"recommendations":["Revise a reputação"]}','audit'),{recommendations:['Revise a reputação']});
});
test('new reply routing links a reply to a specific attempt / variant',()=>{
 const e={name:'Test',company:'Test',token:'enrollment',email:'test@example.com'},m={sender_name:'ATR',sender:'x@atrstudio.com.br',inbound_domain:'example.resend.app'},a={token:'attempt',variant:'B',tracking_consent:false},s={subject:'Olá',body:'Texto'};
 assert.equal(makeMessage(e,m,a,s,'https://example.test').reply_to,'engajar-a-attempt@example.resend.app');
});
