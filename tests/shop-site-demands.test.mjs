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

test("optional intake stores currency as integer cents and does not invent a value",async()=>{
  const {estimateInCents,originName}=await import("../frontend/src/features/shop-demands/model.mjs");
  assert.equal(estimateInCents(""),null);
  assert.equal(estimateInCents("0"),0);
  assert.equal(estimateInCents("1500,50"),150050);
  assert.equal(estimateInCents("1500.5"),150050);
  for(const bad of ["-10","2.345,00","2.555","1e3","9999999999","100,2x"])assert.throws(()=>estimateInCents(bad));
  assert.equal(originName("site"),"Site");
  assert.equal(originName(null),"Não informada");
});

test("moving a demand reuses the atomic stage history and expected revision",async()=>{
  const {moveDemandPayload}=await import("../frontend/src/features/shop-demands/model.mjs");
  const row={id:"request-a",revision:3,status:"new"};
  assert.deepEqual(moveDemandPayload(row,"review"),{revision:3,status:"review",note:""});
  assert.equal(moveDemandPayload(row,"new"),null);
  assert.equal(moveDemandPayload(row,"unexpected"),null);
  assert.equal(moveDemandPayload({...row,revision:null},"review"),null);
});
