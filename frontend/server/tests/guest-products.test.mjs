import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {stripTypeScriptTypes} from 'node:module';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
const root=new URL('../../../supabase/functions/project-guest-api/',import.meta.url);
const source=readFileSync(new URL('index.ts',root),'utf8').replace(/^import .*;\n/gm,'');
const helpers=stripTypeScriptTypes(readFileSync(new URL('products.ts',root),'utf8').replace(/export /g,''));
function setup(){
 const records=[],files=[],link={id:'guest',project_id:'project',tenant_id:'tenant',client_id:'client',expires_at:'2099-01-01'};let handler;
 class Query{
  constructor(table){this.table=table;this.filters=[];this.op='read';this.options={};}
  select(_,options={}){this.options=options;return this}eq(k,v){this.filters.push(r=>r[k]===v);return this}match(obj){for(const [k,v]of Object.entries(obj))this.eq(k,v);return this}is(){return this}gt(){return this}order(k,options={}){this.sort=[k,options.ascending!==false];return this}limit(n){this.max=n;return this}like(k,v){this.filters.push(r=>r[k]?.startsWith(v.replace('%','')));return this}insert(v){this.op='insert';this.payload=v;return this}update(v){this.op='update';this.payload=v;return this}delete(){this.op='delete';return this}
  async result(single=false){
   if(this.table==='project_guest_links')return {data:link,error:null};if(this.table==='projects')return {data:{id:'project',tenant_id:'tenant',client_id:'client'},error:null};
   const list=this.table==='project_portal_files'?files:records;
   let rows=list.filter(r=>this.filters.every(f=>f(r)));
   if(this.sort){const [key,asc]=this.sort;rows.sort((a,b)=>(a[key]-b[key])*(asc?1:-1));}if(this.max)rows=rows.slice(0,this.max);
   if(this.op==='insert'){const row={id:'row-'+(records.length+1),updated_at:'2026-11-26T10:00:00.000Z',...this.payload};list.push(row);rows=[row];}
   if(this.op==='update')for(const r of rows)Object.assign(r,this.payload);
   if(this.op==='delete')for(const r of rows)list.splice(list.indexOf(r),1);
   return {data:this.options.head?null:single?(rows[0]||null):rows,count:rows.length,error:null};
  }
  maybeSingle(){return this.result(true)}single(){return this.result(true)}then(a,b){return this.result().then(a,b)}
 }
 const context=vm.createContext({Request,Response,Headers,URL,TextEncoder,Uint8Array,Date,File,crypto:webcrypto,console,createClient:()=>({from:table=>new Query(table)}),Deno:{env:{get:()=>''},serve:fn=>{handler=fn;}}});
 vm.runInContext(helpers+'\n'+stripTypeScriptTypes(source),context);
 return {records,files,request:async(action,body)=>{const r=await handler(new Request('https://edge.example?token='+'a'.repeat(64)+'&action='+action,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}));return {status:r.status,body:await r.json()};}};
}
const reqId='11111111-1111-4111-8111-111111111111';
test('create accepts price and weight, repeated request is idempotent',async()=>{
 const s=setup(),payload={model:'Mala de teste',price:'49,90',weight:'0,750',request_id:reqId};let r=await s.request('product-create',payload);assert.equal(r.status,201);assert.equal(s.records[0].product_data.price,'49.90');assert.equal(s.records[0].product_data.weight,'0.750');
 r=await s.request('product-create',payload);assert.equal(r.status,200);assert.equal(r.body.already_saved,true);assert.equal(s.records.length,1);
 assert.equal((await s.request('product-create',{model:'Mala',price:'-1'})).status,400);
});
test('edit preserves data and rejects stale edits and foreign project slots',async()=>{
 const s=setup();await s.request('product-create',{model:'Original',sku:'DJ-01',price:'10'});const row=s.records[0],version=row.updated_at;
 let r=await s.request('product-details',{slot:1,price:'29,90',expected_updated_at:version});assert.equal(r.status,200);assert.equal(row.product_data.model,'Original');assert.equal(row.product_data.sku,'DJ-01');assert.equal(row.product_data.price,'29.90');
 assert.equal((await s.request('product-details',{slot:1,model:'Lost edit',expected_updated_at:version})).status,409);assert.equal(row.product_data.model,'Original');
 s.records.push({slot:2,tenant_id:'foreign',project_id:'foreign',client_id:'foreign',product_data:{model:'Other'}});
 assert.equal((await s.request('product-details',{slot:2,model:'Wrong'})).status,404);assert.equal((await s.request('product-delete',{slot:2})).status,404);
});
test('complete requires a stored photo; linked files prevent deletion',async()=>{
 const s=setup();await s.request('product-create',{model:'Mala'});
 assert.equal((await s.request('product',{slot:1,completed:true})).status,400);
 s.files.push({project_id:'project',tenant_id:'tenant',client_id:'client',product_slot:1,mime_type:'image/png'});
 assert.equal((await s.request('product',{slot:1,completed:true})).status,200);assert.equal(s.records[0].completed,true);
 assert.equal((await s.request('product-delete',{slot:1})).status,409);assert.equal(s.records.length,1);
 s.files.length=0;assert.equal((await s.request('product-delete',{slot:1})).status,200);assert.equal(s.records.length,0);
});
