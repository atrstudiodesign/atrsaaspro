import assert from "node:assert/strict";
import test from "node:test";
import { contractCounts, groupContracts, paymentRowsForLink } from "../frontend/src/features/contracts-overview/model.mjs";
test("linked customers group by stable client id, not by name",()=>{
  const contracts=[{id:"1",client:"Loja",client_id:"a"},{id:"2",client:"Loja",client_id:"b"},{id:"3",client:"Loja",client_id:"a"},{id:"4",client:"Loja"}];
  assert.deepEqual(groupContracts(contracts).map(g=>g.rows.length),[2,1,1]);
});
test("active value and renewals only use contracts that are in force",()=>{
  const finished={visualStatus:"expired",value:200,remaining:-1};
  const active={visualStatus:"active",value:99.9,remaining:17};
  const draft={visualStatus:"draft",value:50,remaining:2};
  const s=contractCounts([finished,active,draft]);
  assert.equal(s.value,99.9);
  assert.deepEqual(s.ending,[active]);
});
test("an unlinked service cannot inherit all financial records with a null schedule",()=>{
  const ledger=[{schedule_id:null,tenant_id:"a"},{schedule_id:"s",tenant_id:"b"},{schedule_id:"s",tenant_id:"a"}];
  assert.deepEqual(paymentRowsForLink(ledger,{schedule_id:null,tenant_id:"a"}),[]);
  assert.deepEqual(paymentRowsForLink(ledger,{schedule_id:"s",tenant_id:"a"}),[ledger[2]]);
});
