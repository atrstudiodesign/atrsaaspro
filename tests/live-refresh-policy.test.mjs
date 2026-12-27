import test from "node:test";
import assert from "node:assert/strict";
import { LIVE_REFRESH_MS, liveWait, canRefreshLive, sameLiveContext, keepLastLive } from "../frontend/src/features/operations-dashboard/live-refresh-policy.mjs";
test("initial visible online refresh is immediate and subsequent starts are quota-safe",()=>{
 const base={hidden:false,online:true,busy:false};
 assert.equal(canRefreshLive({...base,starts:[],now:100}),true);
 assert.equal(LIVE_REFRESH_MS,32000);
 assert.equal(liveWait([100],32100-1),1);
 assert.equal(canRefreshLive({...base,starts:[100],now:32099}),false);
 assert.equal(canRefreshLive({...base,starts:[100],now:32100}),true);
 // A third request always falls outside the first minute.
 assert.ok(2*LIVE_REFRESH_MS>60000);
});
test("manual refresh after 10 seconds and rolling cap protects against a third request",()=>{
 const base={hidden:false,online:true,busy:false,manual:true};
 assert.equal(canRefreshLive({...base,starts:[0],now:9999}),false);
 assert.equal(canRefreshLive({...base,starts:[0],now:10000}),true);
 assert.equal(canRefreshLive({...base,starts:[0,10000],now:60999}),false);
 assert.equal(canRefreshLive({...base,starts:[0,10000],now:61000}),true);
 assert.equal(liveWait([0,10000],42000),19000);
});
test("hidden, offline or in-flight queries never start a new request",()=>{
 const base={starts:[],now:100,hidden:false,online:true,busy:false};
 for(const patch of [{hidden:true},{online:false},{busy:true}]){
  assert.equal(canRefreshLive({...base,...patch}),false);
 }
});
test("response must match tenant, asset and exact site; transient failures alone may keep a snapshot",()=>{
 const valid={tenant_id:"a",asset:"studio",site:"https://atrstudio.com.br/"};
 assert.equal(sameLiveContext(valid,"a","studio","https://atrstudio.com.br/"),true);
 assert.equal(sameLiveContext(valid,"b","studio","https://atrstudio.com.br/"),false);
 assert.equal(sameLiveContext(valid,"a","os","https://os.atrstudio.com.br/"),false);
 assert.equal(sameLiveContext({...valid,site:"https://example.org/"},"a","studio","https://atrstudio.com.br/"),false);
 for(const status of ["waiting","error","pending"])assert.equal(keepLastLive(status),true);
 for(const status of ["forbidden","needs_connection","unknown","ok"])assert.equal(keepLastLive(status),false);
 assert.equal(keepLastLive("error","context_mismatch"),false);
 assert.equal(keepLastLive("error","ga4_permission"),false);
});
