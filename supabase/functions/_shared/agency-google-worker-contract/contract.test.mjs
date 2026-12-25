import test from "node:test";
import assert from "node:assert/strict";
import {runGoogleMarketingWorker as run} from "./contract.mjs";
const tenantId="11111111-1111-1111-1111-111111111111", settings={enabled:true,tenantId};
const token="a".repeat(43), req={method:"POST",search:"",hasBody:false,bearer:token};
const now=Date.parse("2026-12-18T06:30:00Z");
const claim={tenantId,runDay:"2026-12-18",id:"claim",analyticsId:"12345",adsId:"1234567890"};
test("worker fails closed before a claim in default-off, bad input and bad credential cases",async()=>{
 let checks=0; const deps={authorizeDedicatedVaultCredential:async()=>{checks++;return false},claim:()=>assert.fail("must not claim")};
 assert.equal((await run(req,{tenantId},deps)).status,404);
 assert.equal((await run({...req,search:"?tenant=untrusted"},settings,deps)).status,404);
 assert.equal((await run({...req,bearer:"user-jwt"},settings,deps)).status,401);
 assert.equal((await run(req,settings,deps)).status,401);
 assert.equal(checks,1);
});
test("collector stays within saved targets, distinguishes failures and never returns private metrics",async()=>{
 const called=[];
 const deps={now:()=>now,authorizeDedicatedVaultCredential:async()=>true,
 claim:async(id,d)=>{assert.equal(id,tenantId);assert.equal(d,"2026-12-18");return claim},
 refreshExistingGoogleAuthorization:async()=>({faux:"oauth"}),
 collectReadOnly:async({name,id,period})=>{called.push([name,id]);assert.equal(period.end,"2026-12-17");if(name==="ads")throw Error("provider token must not escape");return {status:"ok",property:id,sessions:0};},
 finish:async({snapshots,audit})=>{assert.equal(snapshots.analytics.sessions,0);assert.equal(Object.hasOwn(snapshots,"ads"),false);assert.deepEqual(audit,{analytics:"ok",ads:"provider_unavailable"});return true;}
 };
 assert.deepEqual(await run(req,settings,deps),{status:204});
 assert.deepEqual(called,[["analytics","12345"],["ads","1234567890"]]);
});
test("wrong-tenant claims and disconnected authorization cannot fetch a provider",async()=>{
 const d={now:()=>now,authorizeDedicatedVaultCredential:async()=>true,
 claim:async()=>({...claim,tenantId:"other"}), refreshExistingGoogleAuthorization:async()=>null,
 collectReadOnly:()=>assert.fail("must not query provider"),finish:async()=>false};
 assert.equal((await run(req,settings,d)).status,503);
 d.claim=async()=>claim; assert.equal((await run(req,settings,d)).status,409);
});
