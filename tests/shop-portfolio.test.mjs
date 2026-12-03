import test from "node:test";
import assert from "node:assert/strict";
import {portfolioPayload,portfolioRows} from "../frontend/src/features/shop-portfolio/model.mjs";
import {shopAdminAccess} from "../frontend/src/features/shop-admin/model.mjs";
test("the editorial portfolio has the same read scope as catalog and clients; writing is separate",()=>{
  const r={id:"a",tenant_id:"one",role:"member",effective_permissions:{"services.read":true,"clients.read":true}};
  assert.equal(shopAdminAccess(r).portfolio,true);
  assert.equal(shopAdminAccess(r).portfolioWritable,false);
  assert.equal(shopAdminAccess({...r,role:"client"}).portfolio,false);
  assert.equal(shopAdminAccess({...r,effective_permissions:{...r.effective_permissions,"clients.write":true}}).portfolioWritable,true);
});
test("state filters, accent insensitive search and portfolio fields",()=>{
  const rows=[{name:"Ótica",active:true,featured:true,region:"Paraná"},{name:"Site",active:false}];
  assert.deepEqual(portfolioRows(rows,"parana","featured"),[rows[0]]);
  assert.deepEqual(portfolioRows(rows,"otica","inactive"),[]);
  assert.deepEqual(portfolioRows(rows,"","inactive"),[rows[1]]);
  const p=portfolioPayload({name:"  Cliente ",country:"br",sort_order:"5"},false,true);
  assert.deepEqual([p.name,p.country,p.sort_order,p.active,p.featured],["Cliente","BR",5,false,true]);
  for(const order of ["-1","1.5","10000",""])assert.throws(()=>portfolioPayload({sort_order:order},false,false));
});
