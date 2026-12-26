import test from "node:test";
import assert from "node:assert/strict";
import {periodFor,validClaim,readGa4,readGsc,runWorker,TARGET} from "./worker.mjs";
const now=Date.parse("2026-12-26T16:32Z"), claim={...TARGET,id:"qa",revision:"fixture",run_date:"2026-12-25",claimed_at:new Date(now).toISOString()};
const period=periodFor(claim.run_date);
test("historic queue dates and D-1 window",()=>{
 assert.deepEqual(period,{start:"2026-11-25",end:"2026-12-24"});
 assert.equal(periodFor("2026-12-26").end,"2026-12-25");
 assert.equal(validClaim(claim,now),true);
 assert.equal(validClaim({...claim,analytics:"999"},now),false);
 assert.equal(validClaim({...claim,run_date:"2026-12-24"},now),false);
 assert.equal(validClaim({...claim,claimed_at:new Date(now-120001).toISOString()},now),false);
});
const gaRow=(date,users)=>({dimensionValues:[{value:date}],metricValues:[users,2,3,0].map(value=>({value:String(value)}))});
test("GA4 chronological rows and period distinct aggregate",()=>{
 const ga=readGa4({rows:[gaRow("20261224",4),gaRow("20261223",4)]},{rows:[{metricValues:[5,4,6,0].map(value=>({value:String(value)}))}]},period,claim.analytics);
 assert.equal(ga.users,5);
 assert.equal(ga.daily[0].date,"20261223");
 assert.equal(ga.latest_day_with_rows,"2026-12-24");
 assert.throws(()=>readGa4({rows:[gaRow("20261225",4)]},{rowCount:0},period,claim.analytics));
});
test("GSC final rows and disclosed date lag",()=>{
 const gsc=readGsc({rows:[{keys:["2026-12-23"],clicks:1,impressions:5,ctr:.2,position:7}]},period,claim.search_console);
 assert.equal(gsc.clicks,1);
 assert.equal(gsc.data_state,"final");
 assert.equal(gsc.latest_day_with_rows,"2026-12-23");
 assert.equal(gsc.requested_period_end,"2026-12-24");
});
test("partial, OAuth unavailable, idle and revision conflict",async()=>{
 let results,calls=0;
 const deps={now:()=>now,claim:async()=>claim,refresh:async()=>"fixture",
 collect:async(name,id)=>{calls++;if(name==="ads")throw Error("fixture");return {status:"ok",property:id,daily:[]};},
 finish:async(_,res)=>(results=res,true)};
 assert.equal((await runWorker(deps)).status,"partial");
 assert.equal(results.analytics.status,"ok");
 assert.equal(results.ads.status,"error");
 assert.equal(calls,3);
 assert.equal((await runWorker({...deps,claim:async()=>null})).status,"idle");
 assert.equal(calls,3);
 assert.equal((await runWorker({...deps,refresh:async()=>{throw Error("oauth");}})).status,"partial");
 assert.equal(calls,3);
 assert.equal((await runWorker({...deps,finish:async()=>false})).status,"configuration_changed");
});