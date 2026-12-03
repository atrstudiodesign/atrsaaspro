import {test} from "node:test";
import assert from "node:assert/strict";
import {businessMetricsUrl,readBusinessMetrics} from "../supabase/functions/google-insights/business-profile.mjs";
import {findSnapshot,snapshotMetrics} from "../frontend/src/features/operations-dashboard/model.js";

const start="2026-12-01",end="2026-12-02";
const dated=(day,value)=>({date:{year:2026,month:12,day},...(value===undefined?{}:{value})});
const metric=(dailyMetric,...datedValues)=>({dailyMetric,timeSeries:{datedValues}});

test("requests only official metrics for a canonical authorized location resource",()=>{
  const url=new URL(businessMetricsUrl("locations/123",start,end));
  assert.equal(url.origin,"https://businessprofileperformance.googleapis.com");
  assert.equal(url.pathname,"/v1/locations/123:fetchMultiDailyMetricsTimeSeries");
  assert.equal(url.searchParams.getAll("dailyMetrics").length,7);
  assert.equal(url.searchParams.get("dailyRange.end_date.day"),"2");
  assert.throws(()=>businessMetricsUrl("locations/123/../../wrong",start,end));
});

test("distinguishes Google's dated zero from an unreported metric, ignoring out-of-period observations",()=>{
  const response={multiDailyMetricTimeSeries:[{dailyMetricTimeSeries:[
    metric("BUSINESS_IMPRESSIONS_DESKTOP_SEARCH",dated(1,"2"),dated(2,"10")),
    metric("BUSINESS_IMPRESSIONS_MOBILE_SEARCH",dated(1,"6"),dated(3,"20")),
    metric("WEBSITE_CLICKS",dated(1),dated(2,"9")),
    metric("BUSINESS_DIRECTION_REQUESTS",dated(1,"-1")),
  ]}]};
  assert.deepEqual(readBusinessMetrics(response,start,end),{
    search_views:8,website_clicks:9,daily:[
      {date:start,search_views:8,website_clicks:0},{date:end,website_clicks:9},
    ],
  });
  assert.deepEqual(readBusinessMetrics({},start,end),{daily:[]});
});

test("latest profile history appears only for the same location, clipped to visible days",()=>{
  const record={source:"business_profile",property_id:"locations/123",period_start:start,period_end:end,metrics:{status:"ok",daily:[
    {date:start,website_clicks:10},{date:end,call_clicks:0},
  ]}};
  const period={start:end,end:"2026-12-08"};
  assert.equal(findSnapshot([record],"business_profile",period,"locations/999"),null);
  assert.equal(findSnapshot([record],"business_profile",{start:"2026-12-07",end:"2026-12-08"},"locations/123"),null);
  assert.deepEqual(snapshotMetrics(findSnapshot([record],"business_profile",period,"locations/123"),period),{
    call_clicks:0,daily:[{date:end,call_clicks:0}],
  });
});

test("exposes only the affected API and safe, actionable diagnostic codes",async()=>{
  const {businessApiFailure}=await import("../supabase/functions/google-insights/business-profile.mjs");
  const disabled=businessApiFailure("locations",403,{error:{message:"internal account details",details:[{reason:"SERVICE_DISABLED"}]}});
  assert.equal(disabled.code,"api_disabled");
  assert.match(disabled.message,/Business Information/);
  assert.doesNotMatch(disabled.message,/internal account details/);
  const blocked=businessApiFailure("accounts",429,{error:{status:"RESOURCE_EXHAUSTED",details:[{metadata:{quota_limit_value:"0"}}]}});
  assert.equal(blocked.code,"access_not_approved");
  assert.equal(businessApiFailure("metrics",429,{error:{details:[{metadata:{quota_limit_value:"300"}}]}}).code,"quota_exceeded");
  assert.equal(businessApiFailure("metrics",403,{error:{details:[{reason:"ACCESS_TOKEN_SCOPE_INSUFFICIENT"}]}}).code,"authorization");
});
