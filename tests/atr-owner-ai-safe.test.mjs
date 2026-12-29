import test from "node:test";
import assert from "node:assert/strict";
import safe from "../frontend/server/assistant-ai/safe-owner.cjs";
const owner={user:{id:"3137dca3-ea84-4ef8-a78e-f8390800a843",email:"tramposshop@gmail.com"},tid:"d400a7f3-caa7-49f8-821d-0ead9302612b",profile:{is_super_admin:true},tenant:{status:"active"}};
test("manual owner AI exact tenant, identity, and active state",()=>{
 assert.equal(safe.isAtrAiOwner(owner),true);
 for(const v of [{...owner,tid:"other"},{...owner,user:{...owner.user,id:"other"}},{...owner,profile:{is_super_admin:false}},{...owner,tenant:{status:"suspended"}}])assert.equal(safe.isAtrAiOwner(v),false);
});
test("owner payload excludes free-text, PII and financial values",()=>{
 const input=safe.ownerAggregateInput("financeiro, Ana ana@example.org", {finance:[{id:"client-private",amount:9123456,client:"Ana",email:"ana@example.org"}],clients:[{name:"Ana"}]});
 assert.deepEqual(input,{topic:"financeiro",counts:{finance:1}});
 assert.equal(safe.ownerAggregateInput("cliente Ana",{}),null);
 assert.equal(safe.ownerAggregateInput("/criar lead Ana",{}),null);
 assert.equal(safe.ownerAggregateInput("ana@example.org",{}),null);
});

test("Mr ATR declines stale/mismatched tenant and unconfirmed writes before any persistence",()=>{
 const request={mr_atr:true,confirmed:true};
 assert.equal(safe.mrAtrRequestGate(owner,request,"/criar tarefa teste"),null);
 assert.equal(safe.mrAtrRequestGate({...owner,tid:"another"},request,"financeiro").status,403);
 assert.equal(safe.mrAtrRequestGate({...owner,role:"client"},request,"financeiro").status,403);
 assert.equal(safe.mrAtrRequestGate(owner,{mr_atr:true},"/criar cobrança teste").status,409);
 assert.equal(safe.mrAtrRequestGate(owner,{mr_atr:true},"financeiro"),null);
 assert.equal(safe.mrAtrRequestGate({...owner,tid:"other"},{},"financeiro"),null);
});
