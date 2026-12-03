import test from "node:test";
import assert from "node:assert/strict";
import {attentionCounts,briefDate,replaceOptimistic} from "../frontend/src/features/assistant/model.mjs";
test("only server-confirmed priority counts are presented as numbers",()=>{
 assert.deepEqual(attentionCounts(null),[["P0",null],["P1",null],["P2",null]]);
 assert.deepEqual(attentionCounts({attention:{counts:{P0:0,P1:3,P2:"4"}}}),[["P0",0],["P1",3],["P2",null]]);
 assert.equal(briefDate(""),"");
 assert.equal(briefDate("invalid"),"");
});
test("response reconciliation keeps previous messages and removes duplicates",()=>{
 const earlier={id:"old"},draft={id:"local"},answer={id:"answer"};
 assert.deepEqual(replaceOptimistic([earlier,draft,answer],draft,answer),[earlier,draft,answer]);
});
