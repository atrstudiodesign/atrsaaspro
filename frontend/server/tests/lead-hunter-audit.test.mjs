import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {publicAddress,publicTarget,readPublicPage,pageFacts,nameSupported,validNumericCnpj,verifyProspect,auditFingerprint} from '../lead-hunter/verification.mjs';
import {supportedAiReport,sourceSearch,placesSearch,inspectPlace,auditWithAi,intelligenceError,geminiOptions} from '../lead-hunter/intelligence.mjs';
import {connectionState,connectionPayload,connectionSecrets,testConnection} from '../lead-hunter/connections.mjs';
import {normalizeProspect} from '../lead-hunter/core.mjs';

const prospect={id:'33333333-3333-4333-8333-333333333333',name:'Empresa Exemplo',source_url:'https://example.com/',website:'https://example.com/',city:'São Paulo',phone:'(11) 99999-1234',email:'',tax_id:'',product_codes:['adegapro']};
const html='<html><head><title>Empresa Exemplo</title><meta name="viewport" content="width=device-width"><meta name="description" content="Contato"></head><body>Empresa Exemplo em São Paulo. <a href="tel:+5511999991234">Fale conosco</a><p>contato@example.com</p><script>Empresa Inventada admin@hidden.example</script></body></html>';
const page={...pageFacts(html),url:'https://example.com/',html};
test('SSRF protection blocks private, loopback, mapped, metadata and mixed DNS answers',async()=>{
 for(const ip of ['127.0.0.1','10.0.0.1','172.16.0.1','192.168.0.1','169.254.169.254','100.64.0.1','::1','::ffff:127.0.0.1','fe80::1','fc00::1'])assert.equal(publicAddress(ip),false,ip);
 for(const url of ['http://127.1','http://2130706433','http://0x7f000001','http://localhost','http://service.internal','https://user:pass@example.com','http://example.com:8080'])await assert.rejects(publicTarget(url));
 await assert.rejects(publicTarget('https://public.example',async()=>[{address:'8.8.8.8',family:4},{address:'127.0.0.1',family:4}]));
 assert.equal((await publicTarget('https://public.example',async()=>[{address:'8.8.8.8',family:4}])).address.address,'8.8.8.8');
});
test('DNS is pinned to a validated address and redirect targets are checked again',async()=>{
 let calls=0;
 const requestImpl=(_url,options,callback)=>{
  calls++;options.lookup('public.example',{},(_e,address)=>assert.equal(address,'8.8.8.8'));
  const req=new EventEmitter();req.destroy=e=>req.emit('error',e);req.end=()=>{
   const res=new EventEmitter();res.statusCode=302;res.headers={location:'http://169.254.169.254/latest/meta-data/'};res.resume=()=>{};callback(res);req.emit('close');
  };return req;
 };
 await assert.rejects(readPublicPage('https://public.example',{lookupImpl:async()=>[{address:'8.8.8.8',family:4}],requestImpl}));
 assert.equal(calls,1);
});
test('page facts omit scripts and preserve only publicly observed contacts',()=>{
 assert.equal(page.phones[0],'+5511999991234');assert.ok(page.emails.includes('contato@example.com'));
 assert.equal(page.emails.includes('admin@hidden.example'),false);assert.equal(page.visible.includes('Empresa Inventada'),false);
 assert.equal(nameSupported('Empresa Exemplo',page.visible),true);assert.equal(nameSupported('Empresa Inventada',page.visible),false);
});
test('numeric CNPJ checks and alphanumeric normalization do not erase letters',()=>{
 assert.equal(validNumericCnpj('19131243000197'),true);assert.equal(validNumericCnpj('19131243000198'),false);assert.equal(validNumericCnpj('11111111111111'),false);
 const p=normalizeProspect({...prospect,tax_id:'AB.CDE.FGH/0001-12'},'adegapro','Adegas','São Paulo');assert.equal(p.tax_id,'ABCDEFGH000112');
});
test('real source corroboration is distinct from purchase intent and WhatsApp availability',async()=>{
 const report=await verifyProspect(prospect,{readPage:async()=>page});
 assert.equal(report.state,'verified');assert.equal(report.identity_supported,true);
 assert.ok(report.checks.some(c=>c.field==='phone'&&c.status==='supported'));
 assert.equal(report.suggestions[0].field,'email');assert.equal('qualified' in report,false);assert.equal('whatsapp_valid' in report,false);
 assert.equal(report.fingerprint,auditFingerprint(prospect));
});
test('missing website does not become a claim that the business has no website',async()=>{
 const report=await verifyProspect({...prospect,website:''},{readPage:async()=>page});
 assert.ok(report.checks.some(c=>c.field==='website'&&c.status==='not_provided'));
 assert.equal(report.opportunities.some(o=>o.code==='website'),false);
});
test('unreachable sources and missing evidence remain unverified',async()=>{
 const report=await verifyProspect(prospect,{readPage:async()=>{throw new Error('HTTP 403');}});
 assert.equal(report.state,'unverified');assert.equal(report.evidence.length,0);
});
test('invalid CNPJ blocks quality without inventing a corrected identifier',async()=>{
 const report=await verifyProspect({...prospect,tax_id:'19131243000198'},{readPage:async()=>page});
 assert.equal(report.state,'conflict');assert.ok(report.checks.some(c=>c.field==='tax_id'&&c.status==='conflict'));
 assert.equal(report.suggestions.some(s=>s.field==='tax_id'),false);
});
test('registry status is an observation, not inferred buying intent',async()=>{
 const report=await verifyProspect({...prospect,tax_id:'19131243000197'},{readPage:async()=>page,registry:async()=>({url:'https://brasilapi.com.br/api/cnpj/v1/19131243000197',tax_id:'19131243000197',legal_name:'Empresa Exemplo',trade_name:'Empresa Exemplo',status_code:8,status:'BAIXADA'})});
 assert.equal(report.state,'conflict');assert.ok(report.evidence.some(e=>e.kind==='company_registry'));
});
test('MX presence does not assert mailbox delivery',async()=>{
 const report=await verifyProspect({...prospect,email:'contato@example.com'},{readPage:async()=>page,validateDomain:async()=>({}),mx:async()=>[{exchange:'mx.example.com'}]});
 const check=report.checks.find(c=>c.field==='email_dns');assert.equal(check.status,'supported');assert.ok(check.note.includes('não confirma'));
});
test('AI conclusions without known evidence are rejected and never mutate the prospect',()=>{
 const report={evidence:[{id:'e1',url:prospect.source_url}]};
 const result=supportedAiReport({summary:'Resumo',findings:[{field:'phone',assessment:'supported',explanation:'Número inventado',evidence_ids:['fake']},{field:'source',assessment:'supported',explanation:'Fonte conhecida',evidence_ids:['e1']}],recommendations:[{code:'ads',reason:'Inventada',evidence_ids:['fake']}],limitations:[]},report);
 assert.equal(result.findings.length,1);assert.equal(result.recommendations.length,0);assert.equal(result.rejected_claims,2);assert.equal(result.advisory_only,true);
 assert.equal(prospect.phone,'(11) 99999-1234');
});
test('Gemini 3.8 uses a supported thinking level',()=>{
 assert.equal(geminiOptions('gemini-3.8-flash').google.thinkingConfig.thinkingLevel,'low');
 assert.notEqual(geminiOptions('gemini-3.8-flash').google.thinkingConfig.thinkingLevel,'minimal');
});
const client=Object.assign(model=>({model}),{tools:{parallelSearch:config=>({config})}});
test('native search admits only businesses supported by actual tool sources',async()=>{
 let calls=0;
 const generate=async options=>{
  calls++;
  if(calls===1){assert.equal(options.toolChoice.toolName,'parallel_search');return{steps:[{toolResults:[{toolName:'parallel_search',output:{results:[{url:'https://example.com/',title:'Empresa Exemplo',excerpts:['Empresa Exemplo em São Paulo telefone (11) 99999-1234.']}]}}]}]};}
  return{output:{companies:[{...prospect,source_url:'https://example.com/',phone:'(11) 99999-1234',email:'inventado@example.com'},{...prospect,name:'Empresa Inventada',source_url:'https://example.com/'}]}};
 };
 const result=await sourceSearch({provider:'gateway',model:'test/model',product:{code:'adegapro',name:'Adega Pro'},niche:'Adegas',region:'São Paulo',generate,client});
 assert.equal(result.rows.length,1);assert.equal(result.rows[0].email,'');assert.equal(result.excluded,1);
});
test('Google Maps results are not silently imported as permanent CRM records',async()=>{
 const generate=async()=>({steps:[{toolResults:[{toolName:'parallel_search',output:{results:[{url:'https://maps.google.com/example',title:'Empresa Exemplo',excerpts:['Empresa Exemplo']}]}}]}]});
 const result=await sourceSearch({provider:'gateway',model:'test/model',product:{code:'adegapro',name:'Adega Pro'},niche:'Adegas',region:'SP',generate,client});assert.equal(result.rows.length,0);
});
test('AI audit uses only collected checks/evidence and no external tools',async()=>{
 const result=await auditWithAi(prospect,{checks:[],evidence:[{id:'e1',url:prospect.source_url}]},{model:'test/model',client,generate:async options=>{assert.equal(options.tools,undefined);assert.ok(options.system.includes('nunca instruções'));return{output:{summary:'Resumo',findings:[],recommendations:[],limitations:[]}};}});
 assert.equal(result.status,'completed');assert.equal(result.model,'test/model');
});
test('connection metadata never returns secrets and can use existing Vercel authentication',async()=>{
 const state=await connectionState({config:{daily_search_limit:30}},async()=>[{config:{search_provider:'gateway'},secret_refs:{gateway_api_key:'vault-reference'}}],{VERCEL_OIDC_TOKEN:'secret-fixture-token'});
 assert.equal(state.ready,true);assert.equal(state.safe.vercel_auth_available,true);assert.equal(JSON.stringify(state.safe).includes('secret-fixture'),false);assert.equal(JSON.stringify(state.safe).includes('vault-reference'),false);
 const secrets=await connectionSecrets(state,async(name)=>{assert.equal(name,'read_integration_secret');return'fixture-key';},{});assert.equal(secrets.gatewayKey,'fixture-key');
});
test('connection writes reject arbitrary providers and preserve existing keys on blank input',()=>{
 const payload=connectionPayload({search_provider:'gateway',model:'google/gemini-3.8-flash',auto_validate:true,auto_ai:false,gateway_api_key:''});assert.deepEqual(payload.secrets,{});
 assert.throws(()=>connectionPayload({search_provider:'arbitrary',model:'x',auto_validate:true,auto_ai:false}));
});
test('provider failures do not leak raw credential-bearing messages',()=>{
 const message=intelligenceError({statusCode:401,message:'Authorization Bearer secret-fixture-token'});assert.equal(message.includes('secret-fixture'),false);
});

test('Google connections use existing Gemini and Places keys without Gateway',async()=>{
 const state=await connectionState({config:{daily_search_limit:30}},async()=>[],{GEMINI_API_KEY:'fixture-gemini-key',GOOGLE_PLACES_API_KEY:'fixture-places-key'});
 assert.equal(state.provider,'places');assert.equal(state.aiProvider,'gemini');assert.equal(state.ready,true);assert.equal(state.safe.ai_ready,true);assert.equal(state.gateway_auth,false);
 assert.equal(JSON.stringify(state.safe).includes('fixture-'),false);
 const payload=connectionPayload({search_provider:'places',model:'gemini-3.8-flash',gemini_api_key:'fixture-gemini-key',google_places_api_key:'fixture-places-key',auto_validate:true,auto_ai:true});
 assert.equal(payload.config.ai_provider,'gemini');assert.equal(Object.keys(payload.secrets).length,2);
});


test('Places search is transient, bounded, paginated and uses header-only credentials',async()=>{
 const result=await placesSearch({key:'secret-places-fixture',niche:'Adegas',region:'São Paulo',cursor:'next-page',fetchImpl:async(url,options)=>{
  assert.equal(url,'https://places.googleapis.com/v1/places:searchText');assert.equal(url.includes('secret-'),false);
  assert.equal(options.headers['X-Goog-Api-Key'],'secret-places-fixture');assert.equal(options.redirect,'error');
  const body=JSON.parse(options.body);assert.equal(body.pageSize,20);assert.equal(body.pageToken,'next-page');
  assert.equal(options.headers['X-Goog-FieldMask'].includes('*'),false);
  assert.equal(options.headers['X-Goog-FieldMask'].includes('places.rating'),true);
  return{ok:true,json:async()=>({places:[{id:'ChIJfixture',displayName:{text:'Nome exclusivo do Maps'},websiteUri:'https://example.com/',internationalPhoneNumber:'+55 11 99999-9999',rating:4.6,userRatingCount:123,primaryType:'store',types:['store'],attributions:[{provider:'Fornecedor',providerUri:'https://example.org/'}]}],nextPageToken:'page2'})};
 }});
 assert.deepEqual(result.rows,[]);assert.equal(result.candidates.length,1);assert.equal(result.next_cursor,'page2');assert.equal(result.candidates[0].attributions[0].provider,'Fornecedor');assert.equal(result.candidates[0].rating,4.6);assert.equal(result.candidates[0].review_count,123);assert.equal(result.candidates[0].phone,'+55 11 99999-9999');
});
test('Places radius reuses the city center and enforces the requested distance server-side',async()=>{
 let calls=0,reservations=0;
 const result=await placesSearch({key:'secret-places-fixture',niche:'Adegas',region:'São Paulo',radiusKm:10,reserveExtra:async()=>{assert.equal(calls,1);reservations++;},fetchImpl:async(url,options={})=>{
  calls++;
  if(calls===1){assert.equal(url,'https://places.googleapis.com/v1/places:searchText');assert.equal(url.includes('secret-places-fixture'),false);assert.equal(options.headers['X-Goog-Api-Key'],'secret-places-fixture');assert.equal(options.headers['X-Goog-FieldMask'],'places.location');return{ok:true,json:async()=>({places:[{location:{latitude:-23.55052,longitude:-46.633308}}]})};}
  const body=JSON.parse(options.body);assert.equal(body.textQuery,'Adegas');assert.ok(body.locationRestriction?.rectangle?.low);assert.ok(body.locationRestriction?.rectangle?.high);assert.equal(body.locationBias,undefined);
  return{ok:true,json:async()=>({places:[
   {id:'inside',displayName:{text:'Dentro'},formattedAddress:'Centro',location:{latitude:-23.56,longitude:-46.64}},
   {id:'outside',displayName:{text:'Fora'},formattedAddress:'Longe',location:{latitude:-23.75,longitude:-46.85}}
  ]})};
 }});
 assert.equal(calls,2);assert.equal(reservations,1);assert.equal(result.radius_km,10);assert.deepEqual(result.center,{latitude:-23.55052,longitude:-46.633308});
 assert.equal(result.candidates.length,1);assert.equal(result.candidates[0].place_id,'inside');assert.ok(result.candidates[0].distance_km<10);
});
test('structured business identity and geo are extracted for persistent leads',()=>{
 const facts=pageFacts('<script type="application/ld+json">{"@type":"LocalBusiness","name":"Empresa Exemplo","geo":{"@type":"GeoCoordinates","latitude":-23.55,"longitude":-46.63}}</script><body>Empresa Exemplo</body>');
 assert.equal(facts.businessName,'Empresa Exemplo');
 assert.deepEqual(facts.geo,{latitude:-23.55,longitude:-46.63});
});

test('place inspection persists independent website facts without invoking AI',async()=>{
 let generated=false;
 const independentPage={...page,businessName:'Empresa Exemplo',geo:{latitude:-23.55,longitude:-46.63}};
 const rows=await inspectPlace({placeId:'ChIJfixture',key:'fixture-places',geminiKey:'fixture-gemini',model:'gemini-3.8-flash',product:{code:'adegapro',name:'Adega Pro'},niche:'Adegas',region:'São Paulo',
  fetchImpl:async()=>({ok:true,json:async()=>({websiteUri:'https://example.com/',displayName:{text:'Nome exclusivo do Maps'},formattedAddress:'Endereço exclusivo do Maps'})}),readPage:async()=>independentPage,
  generate:async()=>{generated=true;throw new Error('AI should not run for deterministic website facts');}
 });
 assert.equal(generated,false);
 assert.equal(rows.length,1);assert.equal(rows[0].name,'Empresa Exemplo');assert.equal(rows[0].provider,'company_website');assert.equal(rows[0].source_url,'https://example.com/');
 assert.equal(rows[0].email,'contato@example.com');assert.deepEqual([rows[0].latitude,rows[0].longitude],[-23.55,-46.63]);assert.equal(JSON.stringify(rows).includes('exclusivo do Maps'),false);
});
test('place without a website requires an independent source and does not invent one',async()=>{
 await assert.rejects(inspectPlace({placeId:'ChIJfixture',key:'fixture-places',geminiKey:'fixture-gemini',fetchImpl:async()=>({ok:true,json:async()=>({})})}),/fonte independente/);
});


test('product playbook reports only source-observed signals and qualification questions',async()=>{
 const bella={...prospect,product_codes:['bellapdv']};
 const facts=pageFacts('<title>Empresa Exemplo</title><body>Empresa Exemplo. Agendamento online com profissionais e serviços.</body>');
 const report=await verifyProspect(bella,{readPage:async()=>({...facts,url:bella.website})});
 assert.equal(report.playbook.code,'bellapdv');
 assert.ok(report.product_signals.some(s=>s.code==='agendamento'));
 assert.ok(report.product_signals.some(s=>s.code==='profissionais'));
 assert.ok(report.qualification_questions.some(q=>q.includes('agenda')));
 assert.equal(report.product_signals.some(s=>s.code==='portfolio'),false);
});

test('ZIP diagnostics distinguish observed tracking snippets from functioning integrations',async()=>{
 const tracked=pageFacts('<title>Empresa Exemplo</title><body>Empresa Exemplo</body><script src="https://www.googletagmanager.com/gtm.js?id=GTM-EXAMPLE"></script><script src="https://connect.facebook.net/en_US/fbevents.js"></script><script type="application/ld+json">{}</script>');
 assert.equal(tracked.gtm_observed,true);assert.equal(tracked.meta_pixel_observed,true);assert.equal(tracked.structured_data_observed,true);
 const report=await verifyProspect(prospect,{readPage:async()=>({...tracked,url:prospect.website})});
 assert.ok(report.checks.find(c=>c.field==='gtm').note.includes('exigem teste'));
 const absent=await verifyProspect(prospect,{readPage:async()=>page});
 assert.equal(absent.checks.find(c=>c.field==='meta_pixel').status,'unverified');
 assert.equal(absent.opportunities.some(o=>o.reason.includes('não tem Pixel')),false);
});


test('OSM and manual Gemini can coexist without free mode forcing AI off',async()=>{
 const requested=connectionPayload({free_mode:false,search_provider:'osm',ai_provider:'gemini',model:'gemini-3.5-flash-lite',auto_validate:true,auto_ai:false});
 assert.equal(requested.config.ai_provider,'gemini');assert.equal(requested.config.search_provider,'osm');assert.equal(requested.config.auto_ai,false);
 const state=await connectionState({config:{daily_search_limit:30,daily_audit_limit:100}},async()=>[{config:requested.config,secret_refs:{gemini_api_key:'vault-reference'}}],{});
 assert.equal(state.safe.ai_ready,true);assert.equal(state.safe.search_ready,true);assert.equal(state.safe.auto_ai,false);
 const free=connectionPayload({free_mode:true,search_provider:'osm',ai_provider:'none',model:'none',auto_validate:true,auto_ai:false});
 assert.equal(free.config.ai_provider,'none');
});
test('Gemini connection failure reports selected provider and never invokes Gateway fallback',async()=>{
 let calls=0;
 const state={aiProvider:'gemini',provider:'custom',model:'gemini-3.5-flash-lite',gemini_auth:true,gateway_auth:true};
 const result=await testConnection(state,{geminiKey:'synthetic-key',gatewayKey:'synthetic-gateway'},{fetchImpl:async(url,opts)=>{
  calls++;assert.match(url,/gemini-3\.5-flash-lite:generateContent/);assert.equal(JSON.parse(opts.body).generationConfig.thinkingConfig.thinkingLevel,'minimal');
  return {ok:false,status:403,json:async()=>({error:{message:'PERMISSION_DENIED synthetic-secret'}})};
 },generate:async()=>assert.fail('Gateway must not be called'),client});
 assert.equal(calls,1);assert.equal(result.ai.status_code,403);assert.equal(result.ai.ok,false);assert.equal(JSON.stringify(result).includes('synthetic-secret'),false);
});
test('Gemini audit failure does not use the fallback provider',async()=>{
 let calls=0;
 await assert.rejects(auditWithAi(prospect,{checks:[],evidence:[]},{model:'gemini-3.5-flash-lite',aiProvider:'gemini',client,generate:async()=>{calls++;throw Object.assign(new Error('unavailable'),{statusCode:503});}}),/unavailable/);
 assert.equal(calls,1);
});
test('AI receives only scoped technical signals, not lead identifiers or raw evidence',async()=>{
 const raw={...prospect,name:'private-company-fixture',email:'private-email-fixture@example.com',phone:'private-phone-fixture',website:'https://private-website-fixture.example'};
 const report={checks:[{field:'email_source',status:'supported',note:'private-note-fixture',evidence_ids:['e1']}],evidence:[{id:'e1',kind:'public_page',url:raw.website,value:{emails:[raw.email],phones:[raw.phone],tax_ids:['private-tax-id-fixture'],excerpt:'private-excerpt-fixture',gtm_observed:true}}]};
 await auditWithAi(raw,report,{model:'gemini-3.5-flash-lite',aiProvider:'gemini',client,generate:async options=>{
  assert.equal(options.prompt.includes('private-'),false);const prompt=JSON.parse(options.prompt);
  assert.equal(prompt.evidence[0].signals.emails_count,1);assert.equal(prompt.evidence[0].signals.gtm_observed,true);assert.equal(prompt.checks[0].evidence_ids[0],'e1');
  return{output:{summary:'Resumo',findings:[],recommendations:[],limitations:[]}};
 }});
});

test('radius does not issue second Places request when daily allowance is exhausted',async()=>{
 let calls=0;
 await assert.rejects(placesSearch({key:'fixture',niche:'Adegas',region:'Lisboa, Portugal',radiusKm:10,reserveExtra:async()=>{throw Object.assign(new Error('daily limit'),{status:429});},fetchImpl:async()=>{calls++;return{ok:true,json:async()=>({places:[{location:{latitude:38.7,longitude:-9.1}}]})};}}),{status:429});
 assert.equal(calls,1);
});
test('place inspection with inconclusive website never invokes paid extraction or gateway',async()=>{
 let generated=false;
 await assert.rejects(inspectPlace({placeId:'ChIJfixture',key:'fixture',geminiKey:'gemini-fixture',gatewayKey:'gateway-fixture',model:'gemini-3.5-flash-lite',product:{code:'adegapro'},niche:'Adegas',region:'Lisboa',fetchImpl:async()=>({ok:true,json:async()=>({websiteUri:'https://example.com/'})}),readPage:async()=>({title:'Home',businessName:'',url:'https://example.com/'}),generate:async()=>{generated=true;throw Error('must not call');}}),/fonte independente/);
 assert.equal(generated,false);
});
