import assert from "node:assert/strict";
import test from "node:test";
import { demandSummary, filterDemands, stages } from "../frontend/src/features/shop-demands/model.mjs";
import { shopAdminAccess } from "../frontend/src/features/shop-admin/model.mjs";

test("Demandas visibility and write permissions are separate from the store's catalog",()=>{
  const user={id:"u",tenant_id:"a",role:"manager",effective_permissions:{"crm.read":true,"crm.write":true}};
  assert.equal(shopAdminAccess(user).demands,false);
  const reader={...user,effective_permissions:{"services.read":true,"crm.read":true}};
  assert.equal(shopAdminAccess(reader).demands,true);
  assert.equal(shopAdminAccess(reader).demandsWritable,false);
  const writer={...reader,effective_permissions:{...reader.effective_permissions,"crm.write":true}};
  assert.equal(shopAdminAccess(writer).demandsWritable,true);
  for(const restricted of [{role:"client"},{tenant_id:null},{demo_active:true},{subscription_required:true,subscription_active:false}]){
    assert.equal(shopAdminAccess({...writer,...restricted}).demands,false);
  }
});

test("search and summary keep closed requests out of the open and urgent counts",()=>{
  const rows=[{status:"review",contact_name:"João",urgency:"high"},{status:"done",service_name:"Manutenção",urgency:"high"},
    {status:"lost",description:"atualização",urgency:"high"},{status:"new",contact_name:"Ana"}];
  assert.deepEqual(demandSummary(rows),{open:2,high:1,done:1});
  assert.deepEqual(filterDemands(rows,"","  joao "),[rows[0]]);
  assert.deepEqual(filterDemands(rows,"done","manutencao"),[rows[1]]);
  assert.deepEqual(filterDemands(rows,"review","manutencao"),[]);
  assert.equal(stages.length,7);
});
