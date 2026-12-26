import test from "node:test";
import assert from "node:assert/strict";
import {confirmedBreakdown,dailyComparison,rankReportedDays,totalBreakdown} from "../frontend/src/features/premium-workspace/metrics.mjs";
const dates=Array.from({length:14},(_,i)=>({date:"2026-12-"+String(i+1).padStart(2,"0"),n:i<7?2:3}));
test("compara somente blocos completos de datas confirmadas",()=>{
 const x=dailyComparison(dates,"n");assert.equal(x.current,21);assert.equal(x.previous,14);assert.equal(x.percent,50);
 assert.equal(dailyComparison(dates.filter((_,i)=>i!==10),"n"),null);
 assert.equal(dailyComparison([...dates,dates[0]],"n"),null);
 assert.equal(dailyComparison(dates.map((d,i)=>i===3?{...d,n:null}:d),"n"),null);
 assert.equal(dailyComparison(dates.map(d=>({...d,n:0})),"n").percent,null);
});
test("composição não confirma valores ausentes ou duplicados",()=>{
 assert.equal(confirmedBreakdown([["X",0]],false),null);
 assert.equal(confirmedBreakdown([["X",null]],true),null);
 assert.equal(confirmedBreakdown([["X",2],["X",3]],true),null);
 assert.equal(totalBreakdown(confirmedBreakdown([["X",0],["Y",0]],true)),0);
 assert.equal(totalBreakdown(confirmedBreakdown([["X",2],["Y",3]],true)),5);
});
test("ranking reflete somente dias reportados e não imputa zero",()=>{
 assert.deepEqual(rankReportedDays([{date:"2026-12-01",n:null},{date:"2026-12-02",n:0},{date:"2026-12-03",n:3}],"n"),[{date:"2026-12-03",value:3},{date:"2026-12-02",value:0}]);
});
