import assert from "node:assert/strict";
import { test } from "node:test";
import { activeAssignees, originFocus, originLink, postServiceCandidates } from "../frontend/src/features/follow-up/model.mjs";
const id="12345678-abcd-4321-9876-aaaaaaaaaaaa";
test("operational orders never enter follow-up; recent finished orders can enter post-sales",()=>{
 const sample=(status,created_at)=>({status,created_at});
 const rows=[sample("scheduled","2026-12-01"),sample("in_progress","2026-12-01"),sample("done","2026-12-01"),sample("completed","2026-11-01"),sample("done","2027-01-01")];
 assert.deepEqual(postServiceCandidates(rows,"2026-11-03","2026-12-03"),[rows[2]]);
});
test("deep links use only allowed in-app origins and opaque record ids",()=>{
 const url=new URL(originLink("proposal",id),"https://example.test");
 assert.equal(url.pathname,"/app/propostas");
 assert.deepEqual(originFocus(url.searchParams,["proposal"]),{kind:"proposal",id});
 assert.equal(originFocus(url.searchParams,["lead"]),null);
 assert.equal(originLink("toString",id),null);
 assert.equal(originLink("proposal","external-query"),null);
});
test("responsible suggestions omit inactive members and clients",()=>{
 const row=(name,is_active,role)=>({is_active,role,profiles:{name}});
 assert.deepEqual(activeAssignees([row("Ana",true,"sales"),row("Ana",true,"admin"),row("Sol",false,"sales"),row("Clara",true,"client")]),["Ana"]);
});
