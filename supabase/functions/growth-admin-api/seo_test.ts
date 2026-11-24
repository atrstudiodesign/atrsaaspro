import {siteUrl,publicV4,htmlChecks,editableSite,googleAudit,publicFetch} from './seo.ts';
function assert(v:unknown,message='Assertion failed'){if(!v)throw new Error(message);}
function rejects(fn:()=>unknown){let failed=false;try{fn();}catch{failed=true;}assert(failed,'Expected rejection');}
Deno.test('reject unsafe domains and private/reserved IPs',()=>{
 for(const s of ['http://127.0.0.1','https://10.0.0.1','http://[::1]','http://user:pass@example.com','http://example.com:8080','javascript:alert(1)','foo.local','https://example.com/?secret=yes'])rejects(()=>siteUrl(s));
 for(const s of ['127.0.0.1','10.2.3.4','169.254.169.254','172.16.0.1','192.168.1.1','100.64.0.1','224.0.0.1','0.0.0.0'])assert(!publicV4(s),s);
 assert(publicV4('8.8.8.8'));assert(siteUrl('saas.atrstudio.com.br').href==='https://saas.atrstudio.com.br/');
});
Deno.test('manual fields cannot forge server evidence',()=>{
 const p=editableSite({name:' Test ',domain:'example.com',audit_score:100,indexed_pages:999,last_audit_at:'2026-01-01',technical_audit:{status:'complete'},google_data:{},tenant_id:'other'});
 assert(p.name==='Test');for(const k of ['audit_score','indexed_pages','last_audit_at','technical_audit','google_data','tenant_id','client_id'])assert(!(k in p),k);
 rejects(()=>editableSite({ga4_property:'abc'}));rejects(()=>editableSite({status:'madeup'}));
});
Deno.test('checks detect noindex, HTML failures and JS limitations honestly',()=>{
 const html='<html><head><title>Example SEO title here</title><meta name="description" content="A sufficiently long and useful description of this website for the search result snippet."><link rel="canonical" href="https://example.com/"><meta name="viewport" content="width=device-width"></head><body><h1>Example</h1></body></html>';
 const good=htmlChecks(html,'https://example.com/',new Headers(),200);assert(good.every(c=>c.status==='pass'));
 const bad=htmlChecks(html,'http://example.com/',new Headers({'X-Robots-Tag':'noindex'}),403);assert(bad.find(c=>c.id==='robots')?.status==='fail');assert(bad.find(c=>c.id==='http')?.status==='fail');
 const shell=htmlChecks('<div id="root"></div>','https://example.com/',new Headers(),200);assert(shell.find(c=>c.id==='h1')?.status==='not_tested');
});
Deno.test('Google uses active tenant OAuth, exact host and URL inspection; partial API errors remain errors',async()=>{
 const calls:any[]=[],reads:any[]=[];const original=globalThis.fetch;
 const svc={from:(table:string)=>{const filters:any[]=[];const q:any={select:()=>q,eq:(k:string,v:any)=>{filters.push([k,v]);return q;},maybeSingle:async()=>{reads.push({table,filters});return {data:table==='tenant_integrations'?{status:'connected',secret_refs:{refresh_token:'tenant-refresh'}}:{config:{client_id:'id'},secret_refs:{client_secret:'client-secret'}}};}};return q;},rpc:async(_:string,args:any)=>({data:args.secret_name==='tenant-refresh'?'refresh-for-active-tenant':'secret'})};
 globalThis.fetch=(async(input:any,init:any)=>{const url=String(input),body=init?.body instanceof URLSearchParams?Object.fromEntries(init.body):JSON.parse(init.body);calls.push({url,body});if(url.includes('oauth2'))return Response.json({access_token:'fake'});if(url.includes('analyticsdata'))return Response.json({error:{message:'Property access denied'}},{status:403});if(url.includes('urlInspection'))return Response.json({inspectionResult:{indexStatusResult:{verdict:'PASS',coverageState:'Indexed'}}});return Response.json({rows:[{keys:['brand'],clicks:2,impressions:4,ctr:.5,position:1}]});}) as typeof fetch;
 try{const result=await googleAudit(svc,'active-tenant',{domain:'https://saas.example.com',gsc_property:'sc-domain:example.com',ga4_property:'123'});
 assert(reads.find(x=>x.table==='tenant_integrations').filters.some(([k,v]:any)=>k==='tenant_id'&&v==='active-tenant'));
 assert(calls[0].body.refresh_token==='refresh-for-active-tenant');
 assert(calls.find(x=>x.url.includes('analyticsdata')).body.dimensionFilter.filter.stringFilter.value==='saas.example.com');
 const gsc=calls.find(x=>x.url.includes('searchAnalytics'));assert(gsc.body.dimensionFilterGroups[0].filters[0].expression==='^https?://saas\\.example\\.com(?:/|$)');
 assert(result.sources.indexation.verdict==='PASS');assert(result.sources.analytics.status==='error');assert(result.sources.search_console.clicks===2);
 }finally{globalThis.fetch=original;}
});

Deno.test('public HTTP audit blocks private DNS answers and revalidates redirect destinations',async()=>{
 const original=globalThis.fetch;let visitedPrivate=false;
 globalThis.fetch=(async(input:any)=>{const u=new URL(String(input));
 if(u.hostname==='dns.google')return Response.json({Status:0,Answer:u.searchParams.get('type')==='AAAA'?[]:[{type:1,data:u.searchParams.get('name')==='private.example.com'?'10.0.0.1':'8.8.8.8'}]});
 if(u.hostname==='public.example.com')return new Response(null,{status:302,headers:{location:'http://127.0.0.1/admin'}});
 visitedPrivate=true;return new Response('private');
 }) as typeof fetch;
 try{
 for(const host of ['private.example.com','public.example.com']){let failed=false;try{await publicFetch(siteUrl(host));}catch{failed=true;}assert(failed);}
 assert(!visitedPrivate);
 }finally{globalThis.fetch=original;}
});
