import { test } from "node:test";
import assert from "node:assert/strict";
import { amount, dailyDate, findSnapshot, inPeriod, meanDailyActiveUsers, periodDays, snapshotMetrics } from "../frontend/src/features/operations-dashboard/model.js";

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
  assert.equal(snapshotMetrics(findSnapshot([analytics,exact],"analytics",period,"123"),period),exact.metrics);
  assert.equal(findSnapshot([analytics],"ads",period,"123"),null);
});

test("visitor metric is a daily mean, not a sum of non-unique visitors",()=>{
  assert.deepEqual(meanDailyActiveUsers([{date:"20261101",users:6},{date:"2026-11-01",users:8},{date:"20261102",users:0},{date:"20261103"}]),{mean:4,days:2});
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
