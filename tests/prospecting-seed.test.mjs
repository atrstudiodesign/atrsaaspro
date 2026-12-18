import {test} from "node:test";
import assert from "node:assert/strict";
import {normalizeProspectingSeed} from "../frontend/src/features/prospecting/seed.mjs";
import {prospectingAllowed} from "../frontend/src/features/prospecting/access.mjs";
const raw=()=>({
 settings:{baselineDate:"2026-12-17",baselineFollowers:304,sprintStart:"2026-12-18",sprintEnd:"2026-12-24",goalTarget:5},
 leads:Array.from({length:9},(_,i)=>({name:"Synthetic "+i,handle:"@fixture"+i,stage:"a_contatar",nextDate:"2026-12-18"})),
 posts:Array.from({length:10},(_,i)=>({title:"Fixture "+i,date:"2026-12-17",views:i})),
 scheduledPosts:Array.from({length:4},(_,i)=>({title:"Fixture "+i,date:"2026-12-19",time:"10:00",status:i===0?"agendado":"cancelar_no_app"})),
 sprintDays:Array.from({length:7},(_,i)=>({title:"Fixture "+i,date:"2026-12-"+(18+i),plan:"Planning fixture"})),
 metrics:[{date:"2026-12-17",followers:304,views:null,dmsSent:0,dmsReplied:0,euQuero:0,newLeads:0}],
});
test("normalize the private source without defaulting missing numbers or inserting invented scripts",()=>{
 const {records,version}=normalizeProspectingSeed(raw());
 assert.equal(version,"atr-studio-2026-12-17-v1");
 assert.deepEqual(Object.fromEntries(Object.entries(records).map(([k,v])=>[k,v.length])),{baseline:1,goals:1,leads:9,posts:10,schedules:4,tasks:0,scripts:0,sprint:7,metrics:1,products:5});
 assert.equal(records.metrics[0].views,null);
 assert.equal(records.baseline[0].views30,737);
 assert.equal(records.posts[0].likes,null);
 assert.equal(records.schedules[1].status,"cancelar_no_app");
 assert.equal(records.schedules[0].format,"reel");
 assert.equal(records.goals[0].combined,5);
 assert.equal(records.products[0].price,"R$ 39,90/mês com fidelidade");
 assert.equal(records.products[2].price,"A partir de R$ 29,90/mês");
 assert.deepEqual(normalizeProspectingSeed(raw()).records,records);
});
test("truncated and unrelated imports fail",()=>{
 const input=raw();input.leads.pop();assert.throws(()=>normalizeProspectingSeed(input));
 assert.throws(()=>normalizeProspectingSeed({}));
});
test("CRM pilot is off by default and isolated from clients, demo, and other tenants",()=>{
 const config={enabled:"true",tenantId:"tenant-a"};
 const user={id:"u",tenant_id:"tenant-a",role:"employee",effective_permissions:{"crm.read":true}};
 assert.equal(prospectingAllowed(user,config),true);
 for(const patch of [{tenant_id:"tenant-b",is_super_admin:true},{role:"client",is_super_admin:true},{demo_active:true},{effective_permissions:{}}]){
  assert.equal(prospectingAllowed({...user,...patch},config),false);
 }
 assert.equal(prospectingAllowed(user,{...config,enabled:"false"}),false);
});
