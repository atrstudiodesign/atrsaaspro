import assert from "node:assert/strict";
import test from "node:test";
import { selectOpportunities,summarizePipeline } from "../frontend/src/features/crm-overview/model.mjs";

test("commercial values exclude lost and unknown phases from the open pipeline",()=>{
 const rows=[{stage:"lead",value:10.1},{stage:"proposta",value:5.2},{stage:"venda",value:45},{stage:"perdido",value:100},{stage:"legacy",value:500}];
 const summary=summarizePipeline(rows);
 assert.equal(summary.open,15.3);
 assert.equal(summary.won,45);
 assert.equal(summary.stages.find(s=>s.id==="perdido").count,1);
 assert.deepEqual(selectOpportunities(rows,"unknown"),[rows[4]]);
 assert.deepEqual(selectOpportunities(rows,"perdido"),[rows[3]]);
});
test("empty source stays empty instead of creating forecast values",()=>{
 const summary=summarizePipeline([]);
 assert.equal(summary.open,0);
 assert.equal(summary.won,0);
 assert.ok(summary.stages.every(s=>s.count===0));
});
