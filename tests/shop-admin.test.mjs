import assert from "node:assert/strict";
import test from "node:test";
import { catalogOverview, draftOverview, shopAdminAccess } from "../frontend/src/features/shop-admin/model.mjs";

const user = { id:"member",tenant_id:"tenant-a",role:"member",effective_permissions:{"services.read":true} };

test("shop admin requires accessible tenant context and the existing catalog permission",()=>{
  assert.deepEqual(shopAdminAccess(user),{catalog:true,orders:false,writable:false,demands:false,demandsWritable:false,portfolio:false,portfolioWritable:false});
  assert.deepEqual(shopAdminAccess({...user,effective_permissions:{"services.read":true,"clients.read":true,"services.write":true}}),{catalog:true,orders:true,writable:true,demands:false,demandsWritable:false,portfolio:true,portfolioWritable:false});
  for(const u of [{...user,tenant_id:null},{...user,role:"client",is_super_admin:true},{...user,demo_active:true},{...user,subscription_required:true},{...user,effective_permissions:{"clients.read":true}}]) {
    assert.deepEqual(shopAdminAccess(u),{catalog:false,orders:false,writable:false,demands:false,demandsWritable:false,portfolio:false,portfolioWritable:false});
  }
});

test("dashboard counts selected offers only and distinguishes bad data from zero",()=>{
  assert.deepEqual(catalogOverview([{id:"x",active:true},{id:"y",active:false},{id:"z",active:true}],{service_ids:["x","y","x"]}),{active:1,paused:1});
  assert.deepEqual(catalogOverview([],{service_ids:[]}),{active:0,paused:0});
  assert.throws(()=>catalogOverview([],{}));
});

test("draft count and completed preparation are distinct, without inventing sales",()=>{
  assert.deepEqual(draftOverview({orders:[{onboarding_contact:true,onboarding_brief:true,onboarding_scope:true},{onboarding_contact:true}]}),{visible:2,complete:1});
  assert.deepEqual(draftOverview({orders:[]}),{visible:0,complete:0});
  assert.throws(()=>draftOverview({}));
});
