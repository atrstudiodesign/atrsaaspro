import test from "node:test";
import assert from "node:assert/strict";
import { shopCatalogRows,shopSelectionsFromResponse } from "../frontend/src/features/service-catalog/shop-model.mjs";
test("the shop has its own selection but reads the canonical service status and price",()=>{
 const rows=shopCatalogRows([{id:"a",active:true,base_price:199},{id:"b",active:false},{id:"c",active:true},{id:"d",active:false}],["a","b","absent"]);
 assert.deepEqual(rows.available,[{id:"a",active:true,base_price:199}]);
 assert.deepEqual(rows.paused.map(x=>x.id),["b"]);
 assert.deepEqual(rows.candidates.map(x=>x.id),["c"]);
});
test("an invalid or partial response never appears as an empty confirmed shop list",()=>{
 assert.throws(()=>shopSelectionsFromResponse({}));
 assert.throws(()=>shopSelectionsFromResponse({service_ids:[null]}));
 assert.deepEqual(shopSelectionsFromResponse({service_ids:[]}),[]);
 assert.deepEqual(shopSelectionsFromResponse({service_ids:["abc","abc"]}),["abc"]);
});
