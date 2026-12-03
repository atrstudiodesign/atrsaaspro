import assert from "node:assert/strict";
import test from "node:test";
import {operationsShortcuts} from "../frontend/src/features/operations-dashboard/shortcut-model.mjs";

const u={role:"member",effective_permissions:{"clients.read":true,"tasks.read":true}};
test("shared shortcuts do not expose unauthorized modules or appear in the private portal",()=>{
  assert.deepEqual(operationsShortcuts(u,"/app/tarefas",false).map(i=>i.id),["dashboard","clients","maintenance","team","settings"]);
  assert.deepEqual(operationsShortcuts({...u,role:"client",is_super_admin:true},"/app",true),[]);
  assert.deepEqual(operationsShortcuts({...u,subscription_required:true},"/app",true),[]);
  assert.equal(operationsShortcuts({...u,is_super_admin:true},"/app/auditor-site",false).find(i=>i.id==="auditor").current,"page");
});
test("the active module and its parent group are distinct from the dashboard",()=>{
  const forPath=(p,home=false)=>operationsShortcuts({...u,effective_permissions:{...u.effective_permissions,"crm.read":true}},p,home);
  assert.equal(forPath("/app/conta-google").find(i=>i.id==="google").current,"page");
  assert.equal(forPath("/app/campanhas").find(i=>i.id==="google").current,"location");
  assert.equal(forPath("/app/projetos").find(i=>i.id==="maintenance").current,"location");
  assert.equal(forPath("/app",true).find(i=>i.id==="dashboard").current,"page");
  assert.equal(forPath("/app",false).find(i=>i.id==="dashboard").current,undefined);
  assert.equal(forPath("/app/financeiro").some(i=>i.current),false);
});
