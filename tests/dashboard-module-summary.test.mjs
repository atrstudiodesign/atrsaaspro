import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { moduleStats, moduleTab, moduleTabs, readModuleStats } from "../frontend/src/features/operations-dashboard/module-summary.mjs";

const today="2026-12-05";
const values=(id,data)=>readModuleStats(moduleStats[id],data,today)?.map(row=>row.value);

test("dashboard includes all configured menu sections without assuming domain visibility",()=>{
  const layout=readFileSync(new URL("../frontend/src/components/AppLayout.jsx",import.meta.url),"utf8");
  const ids=[...layout.split("const launcherGroups")[0].matchAll(/to:"\/app\/[^"]+",label:"[^"]+",icon:\w+,id:"([^"]+)"/g)].map(match=>match[1]);
  assert(ids.length>25);
  for(const id of ids) assert(moduleTabs.some(([key])=>key===moduleTab(id)),id);
  const digest=readFileSync(new URL("../frontend/src/features/operations-dashboard/ModuleDigest.jsx",import.meta.url),"utf8");
  assert.match(digest,/useOutletContext\(\)/);
  assert.match(digest,/!path\|\|!selected/);
  assert.match(digest,/controller\.abort\(\)/);
  assert.match(digest,/remote\?\.tenant===tenant/);
});

test("unknown sources are not displayed as confirmed zeros",()=>{
  assert.equal(values("financeiro",null),undefined);
  assert.equal(values("tarefas",{items:[]}),undefined);
  assert.deepEqual(values("tarefas",[]),[0,0]);
  assert.equal(values("tarefas",[null]),undefined);
  assert.deepEqual(values("social-studio",{items:[{}]}),[1]);
});

test("stage, deadline and status filters reflect the source module",()=>{
  assert.deepEqual(values("crm",[{stage:"contato"},{stage:"venda"},{stage:"perdido"},{}]),[1,1]);
  const tasks=[{status:"todo",due_date:"2026-12-04"},{status:"todo",due_date:"2026-12-05",niche_data:{follow_up:true}},{status:"todo",due_date:"2026-12-12"},{status:"done",due_date:"2026-12-06"}];
  assert.deepEqual(values("tarefas",tasks),[3,1]);
  assert.deepEqual(values("followup",tasks),[1]);
  assert.deepEqual(values("agenda",tasks),[2]);
  assert.deepEqual(values("atendimento",[{status:"aberto",priority:"critica"},{status:"resolvido",priority:"critica"}]),[1,1]);
});

test("shop and social summaries keep their additional authorization",()=>{
  const user={id:"operator",tenant_id:"tenant",effective_permissions:{"services.read":true}};
  assert.equal(moduleStats["atr-shop"].authorize(user),false);
  assert.equal(moduleStats["atr-shop"].authorize({...user,effective_permissions:{"services.read":true,"clients.read":true}}),true);
  assert.equal(moduleStats["social-studio"].authorize({...user,is_super_admin:true,email:"operator@example.test"}),false);
});

test("agenda task summary includes D+7 and excludes overdue, invalid and completed items",()=>{
  const rows=[
    {due_date:"2026-12-04"},
    {due_date:"2026-12-05"},
    {due_date:"2026-12-11"},
    {due_date:"2026-12-12T23:00:00Z"},
    {due_date:"2026-12-13"},
    {due_date:"2026-12-0x"},
    {due_date:"2026-12-10",status:"done"},
    {},
  ];
  assert.deepEqual(values("agenda",rows),[3]);
});

test("capacity follows its source grouping for blank names and closed statuses",()=>{
  const rows=[
    {assignee:"  "}, {assignee:null}, {assignee:" Ana "},
    {assignee:"",status:"concluido"}, {assignee:"Ana",status:" Completed "},
    {assignee:"Ana",status:"done"},
  ];
  assert.deepEqual(values("capacidade",rows),[2,1]);
});
