import test from "node:test";
import assert from "node:assert/strict";
import { integrationStates,barSamples,googleHealth,scopedHealth,requestFailure,stampBrazil } from "../frontend/src/features/integration-health/model.mjs";
import { summarizeWorkflows } from "../frontend/api/release-health.mjs";

test("not loaded or configured are never marked operational",()=>{
 let s=integrationStates({integrations:{asaas:{api_key_configured:true,webhook_token_configured:true}},google:{sources:{analytics:{ready:true,configured:true},business_profile:{authorized:true,configured:false}}}});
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

const now=Date.parse("2026-12-26T16:30:00Z");
const collection={status:"ok",synced_at:"2026-12-26T16:00:00Z",period_start:"2026-11-25",period_end:"2026-12-24",reported_through:"2026-12-24",daily_count:30,currency:"BRL"};
const source={configured:true,ready:true,last_collection:collection};
test("Google source health distinguishes evidence, missing data, late data, failures and partial data",()=>{
 assert.equal(googleHealth("analytics",source,now).state,"ok");
 assert.equal(googleHealth("analytics",{...source,last_collection:{...collection,synced_at:"2026-12-24T00:00:00Z"}},now).state,"stale");
 assert.equal(googleHealth("ads",{...source,last_collection:{...collection,daily_count:0,currency:null}},now).state,"empty");
 assert.equal(googleHealth("ads",{...source,last_collection:{...collection,currency:null}},now).state,"unknown");
 assert.equal(googleHealth("search_console",{...source,last_collection:{...collection,reported_through:"2026-12-23"}},now).state,"partial");
 assert.equal(googleHealth("analytics",{...source,last_attempt:{status:"oauth_error",completed_at:"2026-12-26T16:15:00Z"}},now).state,"bad");
 assert.equal(googleHealth("analytics",{...source,last_attempt:{status:"error",completed_at:"2026-12-25T16:15:00Z"}},now).state,"ok");
 assert.equal(googleHealth("analytics",{...source,last_collection:null},now).state,"configured");
 assert.equal(googleHealth("business_profile",{authorized:true,configured:false},now).state,"warn");
 assert.equal(googleHealth("business_profile",{authorized:true,configured:true},now).state,"configured");
 assert.equal(googleHealth("analytics",{...source,last_collection:{...collection,daily_count:null}},now).state,"unknown");
});
test("configuration flags cannot establish successful provider operations",()=>{
 const x=integrationStates({integrations:{asaas:{status:"configured",api_key_configured:true},email:{status:"configured",api_key_configured:true,config:{from:"test@example.com"}},meta_ads:{status:"revoked",credentials_configured:true},whatsapp:{status:"disconnected",access_token_configured:true,verify_token_configured:true,app_secret_configured:true}}});
 assert.equal(x.asaas,"warn");assert.equal(x.email,"configured");assert.equal(x.meta,"bad");assert.equal(x.whatsapp,"warn");
});
test("only verified active tenant can expose private health results",()=>{
 const results=[{id:"tenant",value:{id:"A"}},{id:"google",value:{account:"A"}},{id:"health",value:{ok:true}}];
 assert.equal(scopedHealth(results,"A").google.account,"A");
 assert.equal(scopedHealth(results,"B").google,undefined);
 assert.equal(scopedHealth(results,null).tenant,undefined);
 assert.equal(scopedHealth(results,"B").health.ok,true);
});
test("access denial and rate limit are not depicted as provider failures; timestamp is in Brasilia",()=>{
 assert.equal(requestFailure({response:{status:403}}),"blocked");assert.equal(requestFailure({status:401}),"blocked");assert.equal(requestFailure({status:429}),"limited");assert.equal(requestFailure({status:500}),"bad");
 assert.match(stampBrazil("2026-12-26T16:30:00Z"),/13:30:00/);
 assert.equal(stampBrazil("not-a-date"),null);
});
