import test from "node:test";
import assert from "node:assert/strict";
import { integrationStates,barSamples } from "../frontend/src/features/integration-health/model.mjs";
import { summarizeWorkflows } from "../frontend/api/release-health.mjs";

test("not loaded or configured are never marked operational",()=>{
 let s=integrationStates({integrations:{asaas:{api_key_configured:true}},google:{sources:{analytics:{ready:true},business_profile:{authorized:true,configured:false}}}});
 assert.equal(s.supabase,"unknown");assert.equal(s.asaas,"configured");assert.equal(s.whatsapp,"unknown");
 assert.deepEqual(s.google,{analytics:"configured",search_console:"unknown",ads:"unknown",business_profile:"warn"});
});
test("real time samples keep a zero measurement and do not fabricate a missing sample",()=>{
 assert.deepEqual(barSamples([{elapsed:0},{elapsed:22,failed:true},{elapsed:null}]).map(x=>x.elapsed),[0,22]);
});
test("release checks are from the same deployed commit and push only; absent is unconfirmed",()=>{
 const sha="a".repeat(40), run={head_sha:sha,event:"push",name:"ATR SAAS Quality",status:"completed",conclusion:"success"};
 assert.equal(summarizeWorkflows({workflow_runs:[{...run,head_sha:"b"},{...run,event:"pull_request"}]},sha).state,"unknown");
 assert.equal(summarizeWorkflows({workflow_runs:[run]},sha).state,"ok");
 assert.equal(summarizeWorkflows({workflow_runs:[{...run,name:"ATR SAAS Edge Quality",conclusion:"failure"},run]},sha).state,"bad");
 assert.equal(summarizeWorkflows({workflow_runs:[{...run,status:"in_progress"}]},sha).state,"pending");
});
test("release endpoint sends only normalized statuses and never queries a different repository",async t=>{
 const {default:handler}=await import("../frontend/api/release-health.mjs");
 const keys=["VERCEL","VERCEL_ENV","VERCEL_GIT_COMMIT_SHA","VERCEL_GIT_REPO_OWNER","VERCEL_GIT_REPO_SLUG"];
 const prev=Object.fromEntries(keys.map(k=>[k,process.env[k]]));
 t.after(()=>{for(const k of keys){if(prev[k]===undefined)delete process.env[k]; else process.env[k]=prev[k];}});
 Object.assign(process.env,{VERCEL:"1",VERCEL_ENV:"production",VERCEL_GIT_COMMIT_SHA:"b".repeat(40),VERCEL_GIT_REPO_OWNER:"different-team",VERCEL_GIT_REPO_SLUG:"atrsaaspro"});
 let payload,requests=0;
 t.mock.method(globalThis,"fetch",async (url)=>{
  requests++;assert.equal(new URL(url).origin,"https://api.github.com");
  return new Response(JSON.stringify({workflow_runs:[{head_sha:"b".repeat(40),event:"push",name:"ATR SAAS Quality",status:"completed",conclusion:"success",actor:{login:"not-for-response"}}]}));
 });
 const res={setHeader(){},status(code){assert.equal(code,200);return this;},json(x){payload=x;return this;}};
 await handler({method:"GET"},res);assert.equal(requests,0);assert.equal(payload.deployment.sha,null);
 process.env.VERCEL_GIT_REPO_OWNER="atrstudiodesign";
 await handler({method:"GET"},res);assert.equal(requests,1);assert.equal(payload.git.state,"ok");
 assert.doesNotMatch(JSON.stringify(payload),/not-for-response/);
});
