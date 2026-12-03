import assert from "node:assert/strict";
import test from "node:test";
import { summarizePreparation } from "../frontend/src/features/shop-onboarding/model.mjs";
const row = (id, name, contact, brief, scope) => ({
  id, clients:{name}, onboarding_contact:contact, onboarding_brief:brief, onboarding_scope:scope,
});
const orders = [
  row("a1", "Pérola", false, false, false),
  row("b2", "Aurora", true, false, false),
  row("c3", "Rosa", true, true, true),
];
test("preparation classifies only confirmed flags and does not indicate a paid sale", () => {
  const result = summarizePreparation({orders});
  assert.deepEqual(result.counts, {pending:1, progress:1, complete:1});
  assert.deepEqual(result.rows.map(({status,done}) => [status,done]), [["pending",0],["progress",1],["complete",3]]);
});
test("status and accent-insensitive search filter rows, without changing counts", () => {
  assert.equal(summarizePreparation({orders},"pending","PEROLA").rows[0].order.id,"a1");
  assert.equal(summarizePreparation({orders},"","C3").rows[0].order.id,"c3");
  assert.equal(summarizePreparation({orders},"progress","Perola").rows.length,0);
  assert.deepEqual(summarizePreparation({orders},"complete").counts,{pending:1, progress:1, complete:1});
});
test("empty data is distinct from unconfirmed data", () => {
  assert.deepEqual(summarizePreparation({orders:[]}), {counts:{pending:0,progress:0,complete:0},rows:[]});
  assert.throws(()=>summarizePreparation({}));
  assert.throws(()=>summarizePreparation({orders:[{id:"x"}]}));
});
