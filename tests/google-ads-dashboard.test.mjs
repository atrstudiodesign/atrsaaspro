import assert from "node:assert/strict";
import {test} from "node:test";
import {validAdsId,parseAdsDaily,adsErrorMessage} from "../supabase/functions/google-insights/google-ads.mjs";
import {snapshotMetrics} from "../frontend/src/features/operations-dashboard/model.js";

test("parses Ads dates, exact real zeros and the original currency; never invents revenue",()=>{
  const start="2026-12-01",end="2026-12-02";
  const row=(date,m)=>({segments:{date},customer:{currencyCode:"BRL"},metrics:m});
  const result=parseAdsDaily([{results:[row(start,{clicks:"4",costMicros:"9200000",conversions:0}),row(end,{impressions:"9",costMicros:"2800000",conversions:2}),row("2026-12-06",{conversions:15})]}],start,end);
  assert.equal(result.conversions,2);
  assert.equal(result.cost,12);
  assert.equal(result.currency,"BRL");
  assert.equal(result.revenue,undefined);
  assert.deepEqual(result.daily.map(r=>[r.date,r.cost,r.impressions]),[[start,9.2,0],[end,2.8,9]]);
  const subset=snapshotMetrics({source:"ads",metrics:result,period_start:start,period_end:end},{start:end,end});
  assert.equal(subset.cost,2.8);assert.equal(subset.currency,"BRL");
});
test("explains missing Google Cloud production access without reporting an obsolete token requirement",()=>{
  assert.equal(validAdsId("1234567890"),true);
  assert.equal(validAdsId("123';--"),false);
  assert.match(adsErrorMessage({error:{details:[{errors:[{errorCode:{authorizationError:"CLOUD_PROJECT_NOT_APPROVED_FOR_PRODUCTION"}}]}]}},403),/acesso de produção/);
});
