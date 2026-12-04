import assert from "node:assert/strict";
import test from "node:test";
import { checkShopSource, healthSources } from "../frontend/src/features/shop-health/model.mjs";
import { shopAdminAccess } from "../frontend/src/features/shop-admin/model.mjs";

test("only the existing authorized Shop modules are queried",()=>{
 const user={id:"u",tenant_id:"t",role:"member",effective_permissions:{"services.read":true,"crm.read":true}};
 assert.deepEqual(healthSources(shopAdminAccess(user)).map(s=>s.key),["catalog","demands"]);
 assert.equal(healthSources(shopAdminAccess({...user,role:"client"})).length,0);
 assert.deepEqual(healthSources(shopAdminAccess({...user,is_super_admin:true})).map(s=>s.key),["catalog","orders","demands","portfolio"]);
});
test("successful empty readings are valid but malformed responses are not",async()=>{
 const [catalog,orders]=healthSources({catalog:true,orders:true});
 let tick=0;
 const read=async path=>path==="/services"?[]:{service_ids:[]};
 assert.deepEqual(await checkShopSource(catalog,read,()=>tick++*12),{state:"confirmed",elapsed:12});
 assert.deepEqual(await checkShopSource(catalog,async()=>[]),{state:"invalid"});
 assert.deepEqual(await checkShopSource(orders,async()=>({orders:[]}),()=>0),{state:"confirmed",elapsed:0});
});
test("health status separates denied and unavailable without exposing error payloads",async()=>{
 const [source]=healthSources({demands:true});
 for(const status of [401,403,500,undefined]){
   const response=await checkShopSource(source,async()=>{throw {response:{status,data:"sensitive"}}});
   assert.deepEqual(response,{state:status===401||status===403?"restricted":"unavailable"});
 }
});
