import assert from "node:assert/strict";
import test from "node:test";
import {proposalState,summarizeProposals} from "../frontend/src/features/proposal-overview/model.mjs";

test("only draft and sent contribute to the open value",()=>{
 const table=summarizeProposals([{status:"draft",total:0.1},{status:"sent",total:"0.20"},{status:"approved",total:10},{status:"rejected",total:100}]);
 assert.equal(table.draft.cents+table.sent.cents,30);
 assert.equal(table.accepted.cents,1000);
 assert.equal(table.closed.cents,10000);
});
test("missing amounts remain unconfirmed and signatures take precedence",()=>{
 assert.equal(proposalState({status:"sent",signed_at:"2026-12-03"}),"accepted");
 const table=summarizeProposals([{status:"sent",total:null},{status:"legacy",total:8}]);
 assert.equal(table.sent.known,false);
 assert.equal(table.unknown.count,1);
});
