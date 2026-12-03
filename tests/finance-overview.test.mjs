import assert from "node:assert/strict";
import test from "node:test";
import { inPeriod,matchesLedger,partitionFinance,periodFor,possibleRepeats,receivableWindows } from "../frontend/src/features/finance-overview/model.mjs";
const item={id:"1",tenant_id:"tenant-a",client_id:"a",client:"A",project_id:"p1",description:"Mensalidade  1",kind:"receber",amount:"29.90",due_date:"2026-12-03",status:"pendente"};

test("keeps paid, overdue and no-date records separate without changing totals",()=>{
 const paid={...item,id:"2",amount:1,status:"pago"},late={...item,id:"3",amount:0.1,due_date:"2026-12-01"},undated={...item,id:"4",amount:0.2,due_date:null};
 assert.deepEqual(partitionFinance([item,paid,late,undated],"2026-12-03"),{total:31.2,paid:1,open:30.2,late:0.1});
 assert.equal(matchesLedger(paid,"open","2026-12-03"),false);
 assert.equal(matchesLedger(paid,"paid","2026-12-03"),true);
 assert.equal(matchesLedger(undated,"late","2026-12-03"),false);
 assert.deepEqual(receivableWindows([item,late,undated],"2026-12-03").map(([,rows])=>rows.length),[1,1,0,0]);
});
test("month and custom comparisons handle period boundaries",()=>{
 assert.deepEqual(periodFor("2026-01-03","month"),{start:"2026-01-01",end:"2026-01-31",previous:{start:"2025-12-01",end:"2025-12-31"}});
 const period=periodFor("2026-12-03","custom","2026-12-01","2026-12-03");
 assert.deepEqual(period.previous,{start:"2026-11-28",end:"2026-11-30"});
 assert.equal(inPeriod(item,period),true);
 assert.equal(inPeriod({...item,due_date:null},period),false);
 assert.equal(periodFor("2026-12-03","custom","2026-12-03","2026-12-01"),null);
});
test("possible repeats are advisory and never merge different customer, company or due date",()=>{
 const rows=[item,{...item,id:"2",description:" mensalidade 1 "},{...item,id:"3",tenant_id:"tenant-b"},{...item,id:"4",client_id:"b"},{...item,id:"5",due_date:"2027-01-03"},item];
 assert.deepEqual(possibleRepeats(rows),{groups:1,ids:new Set(["1","2"])});
 assert.equal(rows.length,6);
});
