import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import vm from 'node:vm';
const original=readFileSync(new URL('../../../supabase/functions/growth-admin-api/index.ts',import.meta.url),'utf8').replace(/^import .*;\n/gm,'');
function setup({authenticated=true,member=true,role='owner',manage=true,clientTenant='active',siteTenant='active'}={}){
 let handler;const calls=[];
 const client={auth:{getUser:async()=>({data:{user:authenticated?{id:'user'}:null},error:null})},rpc:async(name)=>({data:name==='current_tenant_id'?'active':manage}),from(table){
  const filters=[],q={select:()=>q,eq:(k,v)=>{filters.push([k,v]);return q;},order:()=>q,insert:(data)=>{calls.push({op:'insert',table,data,filters});return q;},update:(data)=>{calls.push({op:'update',table,data,filters});return q;},delete:()=>{calls.push({op:'delete',table,filters});return q;},single:async()=>result(true),maybeSingle:async()=>result(true),then:(yes,no)=>Promise.resolve(result(false)).then(yes,no)};
  function result(single){
   const payload=calls.findLast(c=>c.table===table&&c.data)?.data||{};
   if(table==='profiles')return {data:{id:'user',is_super_admin:false,role:'member'},error:null};
   if(table==='tenant_memberships')return {data:member?{role,is_active:true}:null,error:null};
   if(table==='clients')return {data:clientTenant==='active'?{id:'client'}:null,error:null};
   if(table==='seo_sites'){
    calls.push({op:'query',table,filters:[...filters]});
    if(filters.some(([k,v])=>k==='tenant_id'&&v!==siteTenant))return {data:single?null:[],error:null};
    const site={id:'site',tenant_id:'active',name:'Site',domain:'https://example.com/',status:'active',updated_at:'2026-01-01',...payload};return {data:single?site:[site],error:null};
   }
   return {data:null,error:null};
  }
  return q;
 }};
 const context={Request,Response,Headers,URL,URLSearchParams,Date,console,createClient:()=>client,Deno:{env:{get:()=>''},serve:fn=>{handler=fn;}},technicalAudit:async()=>({version:1,status:'complete',checked_at:'2026-01-02',score:80,issues:[]}),googleAudit:async()=>({checked_at:'2026-01-02',sources:{}}),editableSite:(body)=>Object.fromEntries(Object.entries(body).filter(([k])=>['name','domain','client_id','status','ga4_property','gsc_property','target_keywords'].includes(k)))};
 vm.runInNewContext(stripTypeScriptTypes(original),context);
 return {calls,request:(method,path,body)=>handler(new Request('https://edge.example?path='+encodeURIComponent(path),{method,headers:{Authorization:'Bearer token','Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})}))};
}
test('SEO rejects anonymous, absent membership, client and unauthorized writes',async()=>{
 for(const cfg of [{authenticated:false},{member:false},{role:'client'}])assert.equal((await setup(cfg).request('GET','seo-sites')).status,401);
 assert.equal((await setup({manage:false}).request('POST','seo-sites/site/audit',{})).status,403);
});
test('SEO reads and audits are scoped to active tenant; foreign sites cannot be audited',async()=>{
 const own=setup();assert.equal((await own.request('GET','seo-sites')).status,200);assert(own.calls.some(c=>c.filters.some(([k,v])=>k==='tenant_id'&&v==='active')));
 const other=setup({siteTenant:'other'});assert.equal((await other.request('POST','seo-sites/site/audit',{})).status,404);assert(!other.calls.some(c=>c.op==='update'));
 const actual=setup();assert.equal((await actual.request('POST','seo-sites/site/audit',{})).status,200);const write=actual.calls.find(c=>c.op==='update');assert(write.filters.some(([k,v])=>k==='tenant_id'&&v==='active'));assert(write.filters.some(([k,v])=>k==='updated_at'&&v==='2026-01-01'));assert.equal(write.data.audit_score,80);
});
test('cross-tenant client links rejected and manually submitted metrics ignored',async()=>{
 assert.equal((await setup({clientTenant:'other'}).request('POST','seo-sites',{name:'Site',domain:'https://example.com/',client_id:'foreign'})).status,400);
 const s=setup();assert.equal((await s.request('PUT','seo-sites/site',{name:'Updated',audit_score:100,indexed_pages:999,technical_audit:{version:1,status:'complete'}})).status,200);
 const p=s.calls.find(c=>c.op==='update').data;assert.equal(p.name,'Updated');assert(!('audit_score'in p));assert(!('indexed_pages'in p));assert(!('technical_audit'in p));
});
