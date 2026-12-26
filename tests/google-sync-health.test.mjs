import {test} from "node:test";
import assert from "node:assert/strict";
import {freshness,collectionHealth,businessLocationInput,confirmedMetric} from "../frontend/src/features/google-actions/sync-health.mjs";
import {collectionStamp,dailyRunStatus} from "../supabase/functions/google-insights/collection-status.mjs";
import {snapshotMetrics} from "../frontend/src/features/operations-dashboard/model.js";
import {marketingSnapshot} from "../supabase/functions/google-insights/agency-marketing.mjs";
const now=Date.parse("2026-12-26T16:45:00Z"),synced_at="2026-12-26T16:39:09Z";
const row={source:"ads",property_id:"8753812413",period_start:"2026-11-26",period_end:"2026-12-25",synced_at,metrics:{status:"ok",daily:[],currency:null,clicks:0,impressions:0,cost:0,conversions:0}};
test("scope exact property and source and use latest reported day, never requested end as observation",()=>{
 assert.equal(collectionStamp("analytics","8753812413",row),null);
 assert.equal(collectionStamp("ads","0000000000",row),null);
 assert.equal(collectionStamp("ads",row.property_id,row).reported_through,null);
 const observation=collectionStamp("ads",row.property_id,{...row,metrics:{status:"ok",daily:[{date:"20261224"},{date:"20261224"},{date:"2026-12-26"}],currency:"BRL"}});
 assert.equal(observation.daily_count,1);assert.equal(observation.reported_through,"2026-12-24");
});
test("freshness does not equate ready OAuth, empty reports, errors, or future timestamps with success",()=>{
 const ready={configured:true,ready:true};
 assert.equal(collectionHealth("ads",ready,now).state,"warning");
 assert.equal(collectionHealth("ads",{...ready,last_collection:collectionStamp("ads",row.property_id,row)},now).state,"warning");
 assert.equal(collectionHealth("ads",{...ready,last_collection:{status:"error"}},now).state,"warning");
 assert.equal(freshness("2026-12-27T01:00:00Z",now),"unconfirmed");
 assert.equal(freshness("2026-12-24T00:00:00Z",now),"stale");
 const good={...ready,last_collection:{status:"ok",synced_at,daily_count:30,reported_through:"2026-12-25",period_end:"2026-12-25",currency:"BRL"}};
 assert.equal(collectionHealth("ads",good,now).state,"ok");
 assert.equal(collectionHealth("search_console",{...good,last_collection:{...good.last_collection,reported_through:"2026-12-24"}},now).state,"info");
 assert.equal(collectionHealth("business_profile",{authorized:true,configured:false},now).label,"Ficha não vinculada");
});
test("empty API report is unknown, not zero; reported zero remains valid",()=>{
 assert.equal(confirmedMetric(row.metrics,"clicks"),null);
 assert.equal(confirmedMetric({...row.metrics,daily:[{date:"2026-12-25"}],currency:"BRL"},"clicks"),0);
 assert.deepEqual(snapshotMetrics(row,{start:row.period_start,end:row.period_end}),{daily:[]});
 assert.equal(marketingSnapshot("ads",row,{start:row.period_start,end:row.period_end}).clicks,null);
 assert.equal(marketingSnapshot("ads",row,{start:row.period_start,end:row.period_end}).cost,null);
});
test("only canonical business profile IDs are accepted, not Maps URLs or arbitrary resource paths",()=>{
 assert.equal(businessLocationInput("7277200529334735579"),"locations/7277200529334735579");
 assert.equal(businessLocationInput("locations/123"),"locations/123");
 assert.equal(businessLocationInput("https://google.com/maps/123"),"");
 assert.equal(businessLocationInput("locations/123/../456"),"");
});

test("source-specific worker failures surface without classifying successful sources as failed",()=>{
 const run={status:"failed",message:"Executor diário — search_console: ok; analytics: OAuth indisponível; ads: consulta não confirmada",completed_at:synced_at};
 assert.deepEqual(dailyRunStatus("analytics",run),{status:"oauth_error",completed_at:synced_at});
 assert.deepEqual(dailyRunStatus("search_console",run),{status:"ok",completed_at:synced_at});
 assert.equal(dailyRunStatus("business_profile",run),null);
 assert.equal(collectionHealth("ads",{configured:true,ready:true,last_attempt:dailyRunStatus("ads",run)},now).label,"Última tentativa de coleta não confirmada");
});
