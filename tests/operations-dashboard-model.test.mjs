import { test } from "node:test";
import assert from "node:assert/strict";
import { amount, dailyDate, findSnapshot, inPeriod, meanDailyActiveUsers, periodDays, snapshotMetrics, orderedDaily, snapshotCoverage, hostScopedSearch, acquisitionScope, ownAcquisitionContext, chartDaily, assetSites, verifiedSiteReport, ATR_TENANT, fullPeriod, collectedLabel } from "../frontend/src/features/operations-dashboard/model.js";

const period = { start:"2026-11-24",end:"2026-11-30" };
const analytics = {source:"analytics",property_id:"123",period_start:"2026-11-01",period_end:"2026-11-30",metrics:{status:"ok",sessions:300,users:50,daily:[{date:"20261123",sessions:30},{date:"20261129",sessions:4},{date:"20261130",sessions:0}]}};
test("local complete days span the month boundary",()=>{
  assert.deepEqual(periodDays(7,new Date(2026,11,1,4)),period);
  assert.equal(dailyDate("20261128"),"2026-11-28");
  assert.equal(inPeriod("2026-11-30T02:00:00Z",period),true);
});
test("rejects old properties and snapshots without a usable series",()=>{
  assert.equal(findSnapshot([analytics],"analytics",period,"999"),null);
  assert.equal(findSnapshot([analytics],"analytics",period,undefined),null);
  assert.equal(findSnapshot([{...analytics,period_start:"2026-11-29",period_end:"2026-11-29"}],"analytics",period,"123"),null);
  assert.equal(findSnapshot([{...analytics,metrics:{status:"ok",sessions:300}}],"analytics",period,"123"),null);
});
test("recuts covered series without claiming distinct users or inventing zeros",()=>{
  const r=snapshotMetrics(findSnapshot([analytics],"analytics",period,"123"),period);
  assert.equal(r.sessions,4);
  assert.equal(r.users,undefined);
  assert.equal(r.views,undefined);
  assert.equal(r.daily.length,2);
  assert.equal(amount(undefined),"—");
  assert.equal(amount(0),"0");
});
test("preserves exact totals and does not borrow other durations",()=>{
  const exact={...analytics,period_start:period.start};
  const result=snapshotMetrics(findSnapshot([analytics,exact],"analytics",period,"123"),period);
  assert.equal(result.sessions,exact.metrics.sessions);assert.equal(result.users,exact.metrics.users);
  assert.deepEqual(result.daily.map(x=>x.date),["2026-11-29","2026-11-30"]);
  assert.equal(findSnapshot([analytics],"ads",period,"123"),null);
});

test("visitor metric is a daily mean, not a sum of non-unique visitors",()=>{
  assert.deepEqual(meanDailyActiveUsers([{date:"20261101",users:6},{date:"2026-11-01",users:8},{date:"20261102",users:0},{date:"20261103"}]),{mean:0,days:1});
  assert.deepEqual(meanDailyActiveUsers([{date:"20261101",users:-1}]),{mean:null,days:0});
});

test("retains current GA4 and Search Console data when the end of the filter is not collected",()=>{
  const older={...analytics,period_end:"2026-11-28",metrics:{status:"ok",daily:[{date:"20261128",sessions:2}]}};
  const recent={...analytics,period_end:"2026-11-29"};
  const other={...analytics,property_id:"999"};
  const snapshot=findSnapshot([older,other,recent],"analytics",period,"123");
  assert.equal(snapshot,recent);
  assert.deepEqual(snapshotMetrics(snapshot,period),{sessions:4,daily:[{date:"2026-11-29",sessions:4}]});
  assert.equal(findSnapshot([recent,analytics],"analytics",period,"123"),analytics);
  const search={...recent,source:"search_console",property_id:"sc-domain:example.com"};
  assert.equal(findSnapshot([search],"search_console",period,"sc-domain:example.com"),search);
  assert.equal(findSnapshot([{...recent,source:"ads"}],"ads",period,"123"),null);
  const empty={...recent,metrics:{status:"ok",daily:[{date:"20261123",sessions:30}]}};
  assert.equal(findSnapshot([empty],"analytics",period,"123"),null);
});

test("São Paulo completed-day period is timezone independent; charts always ascending and unique",()=>{
  assert.deepEqual(periodDays(1,new Date("2026-12-26T01:59:00Z")),{start:"2026-12-24",end:"2026-12-24"});
  assert.deepEqual(periodDays(1,new Date("2026-12-26T03:00:00Z")),{start:"2026-12-25",end:"2026-12-25"});
  assert.deepEqual(orderedDaily([{date:"20261225",views:0},{date:"20261223",views:8},{date:"2026-12-25",views:0},{date:"2026-02-30",views:99}]),[{date:"2026-12-23",views:8},{date:"2026-12-25",views:0}]);
  assert.deepEqual(orderedDaily([{date:"20261225",views:1},{date:"2026-12-25",views:2}]),[]);
  assert.match(collectedLabel("2026-12-26T16:08:00Z"),/26\/12\/2026.*13:08.*Brasília/);
});
test("show requested and actual source coverage; no cross-property or duplicate latest fallback",()=>{
  const old={...analytics,synced_at:"2026-12-01T01:00:00Z"},fresh={...analytics,synced_at:"2026-12-02T01:00:00Z"};
  assert.equal(findSnapshot([old,fresh,{...fresh,property_id:"other"}],"analytics",period,"123"),fresh);
  assert.deepEqual(snapshotCoverage({...fresh,period_end:"2026-11-29"},period),{start:period.start,end:"2026-11-29"});
  assert(!fullPeriod(snapshotCoverage({...fresh,period_end:"2026-11-29"},period),period));
  const cut=hostScopedSearch({daily_from:"2026-11-23",daily_through:"2026-11-29",daily:[{date:"2026-11-29",clicks:0,impressions:3},{date:"2026-11-28",clicks:4,impressions:9}]},period);
  assert.equal(cut.clicks,4);assert.equal(cut.impressions,12);
  assert.deepEqual(cut.daily.map(x=>x.date),["2026-11-28","2026-11-29"]);
  assert.equal(hostScopedSearch({clicks:99,impressions:99},period).clicks,null);
});
test("scope only ATR own assets or explicitly linked clients; never infer from property, name or global latest",()=>{
  const studio={tenant_id:ATR_TENANT,domain:"https://atrstudio.com.br/",client_id:null};
  const saas={...studio,domain:"https://saas.atrstudio.com.br/",ga4_property:"554571461",status:"active",gsc_property:"sc-domain:atrstudio.com.br"};
  const client={...studio,domain:"https://client.test/",client_id:"a"};
  const other={...client,tenant_id:"other"};
  const sites=[studio,saas,client,other,{...saas,client_id:"a"}];
  assert.equal(acquisitionScope("other","studio",true),"google");
  assert.equal(ownAcquisitionContext({tenant_id:ATR_TENANT,role:"client",is_super_admin:false,effective_permissions:{"crm.read":true}}),false);
  assert.equal(ownAcquisitionContext({tenant_id:"other",role:"admin",is_super_admin:true}),false);
  assert.equal(ownAcquisitionContext({tenant_id:ATR_TENANT,role:"owner",effective_permissions:{"crm.read":true}}),true);
  assert.equal(acquisitionScope(ATR_TENANT,"client",false),"studio");
  assert.deepEqual(assetSites(sites,ATR_TENANT,"saas"),[saas]);
  assert.deepEqual(assetSites(sites,ATR_TENANT,"client","a"),[client]);
  assert.deepEqual(assetSites(sites,ATR_TENANT,"client","b"),[]);
  assert.deepEqual(assetSites(sites,"other","client","a"),[]);
  const report={property:"554571461",host:"saas.atrstudio.com.br",period,status:"ok",sessions:0};
  const row={...saas,google_data:{host:"saas.atrstudio.com.br",checked_at:"2026-12-01T11:00:00Z",sources:{analytics:report}}};
  assert.equal(verifiedSiteReport(row,"analytics").value.sessions,0);
  assert.equal(verifiedSiteReport({...row,ga4_property:"516065546"},"analytics"),null);
  assert.equal(verifiedSiteReport({...row,domain:studio.domain},"analytics"),null);
  assert.equal(verifiedSiteReport({...row,status:"paused"},"analytics"),null);
});

test("executive Google chart uses canonical requested dates and leaves unreported days blank",()=>{
 const input=[{date:"20261225",views:0,sessions:0},{date:"20261223",views:9,sessions:4},{date:"20261224",views:-1,sessions:"0"},{date:"20261222",views:999},{date:"20261225",views:0,sessions:0}];
 const rows=chartDaily(input,{start:"2026-12-23",end:"2026-12-26"},["views","sessions"]);
 assert.deepEqual(rows,[{date:"2026-12-23",views:9,sessions:4},{date:"2026-12-24",views:null,sessions:null},{date:"2026-12-25",views:0,sessions:0},{date:"2026-12-26",views:null,sessions:null}]);
 assert.deepEqual(chartDaily([{date:"20261225",clicks:1},{date:"2026-12-25",clicks:4}],{start:"2026-12-25",end:"2026-12-25"},["clicks"]),[{date:"2026-12-25",clicks:null}]);
 assert.equal(chartDaily(input,{start:"2026-02-30",end:"2026-12-26"},["views"]).length,0);
 assert.equal(chartDaily(input,{start:"2026-01-01",end:"2026-12-26"},["views"]).length,0);
});
