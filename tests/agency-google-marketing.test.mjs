import assert from "node:assert/strict";
import test from "node:test";
import {googleTargets,marketingSnapshot,monthBounds} from "../supabase/functions/google-insights/agency-marketing.mjs";
import {googleSnapshotFreshness} from "../frontend/src/features/agency-finance/google-freshness.mjs";
const bounds=monthBounds("2028-02");
const row={period_start:"2028-01-20",period_end:"2028-02-03",synced_at:"2028-02-04T15:00:00Z"};
test("mês limitado e alvos vinculados normalizados",()=>{
 assert.deepEqual(bounds,{start:"2028-02-01",end:"2028-02-29"});
 for(const m of [null,"2028-2","2028-13","2028-02&tenant=foreign"])assert.equal(monthBounds(m),null);
 assert.deepEqual(googleTargets({ga4_property:"properties/1234",ads_customer_id:"123-456-7890"}),{analytics:"1234",ads:"1234567890"});
 assert.deepEqual(googleTargets({ga4_property:"properties/foo",ads_customer_id:"1"}),{analytics:"",ads:""});
});
test("registros incompletos preservam o recorte, distinguem zero e não vazam dados brutos",()=>{
 const result=marketingSnapshot("analytics",{...row,metrics:{status:"ok",sessions:0,conversions:1.5,views:null,daily:[{secret:"no"}]}},bounds);
 assert.equal(result.sessions,0);
 assert.equal(result.views,null);
 assert.equal(result.keyEvents,1.5);
 assert.equal(result.completeMonth,false);
 assert.equal(result.start,"2028-01-20");
 assert.equal(Object.hasOwn(result,"daily"),false);
 assert.equal(marketingSnapshot("analytics",{...row,period_end:"2028-01-31",metrics:{status:"ok"}},bounds),null);
 assert.equal(marketingSnapshot("analytics",{...row,period_start:"2028-02-30",metrics:{status:"ok"}},bounds),null);
 assert.equal(marketingSnapshot("analytics",{...row,metrics:{status:"error"}},bounds),null);
});
test("Ads preserva moeda da conta e não produz receita, ROAS ou recebimento",()=>{
 const source={...row,period_start:bounds.start,period_end:bounds.end,metrics:{status:"ok",cost:10.5,currency:"EUR",conversions:0.8,revenue:99}};
 const result=marketingSnapshot("ads",source,bounds);
 assert.equal(result.currency,"EUR");
 assert.equal(result.cost,10.5);
 assert.equal(result.conversions,0.8);
 assert.equal(result.completeMonth,true);
 assert.equal(Object.hasOwn(result,"revenue"),false);
 assert.equal(marketingSnapshot("ads",{...source,metrics:{...source.metrics,currency:null}},bounds).cost,null);
});

test("freshness distinguishes stale current month from historical recorts using Brasília dates",()=>{
 const now=Date.parse("2026-12-18T23:00:00Z"), old="2026-12-11T02:32:14.115Z";
 assert.deepEqual(googleSnapshotFreshness("2026-12",old,now),{at:Date.parse(old),stale:true});
 assert.equal(googleSnapshotFreshness("2026-11",old,now).stale,false);
 assert.equal(googleSnapshotFreshness("2026-12","2026-12-17T00:00:00Z",now).stale,false);
 assert.equal(googleSnapshotFreshness("2026-12","2026-12-15T23:00:00Z",now).stale,true);
 assert.equal(googleSnapshotFreshness("2026-12",old,Date.parse("2027-01-01T02:59:59Z")).stale,true);
 assert.equal(googleSnapshotFreshness("2026-12",old,Date.parse("2027-01-01T03:00:00Z")).stale,false);
 for(const invalid of [null,"not-a-date","2026-12-19T00:00:00Z"])assert.deepEqual(googleSnapshotFreshness("2026-12",invalid,now),{at:null,stale:false});
});
