import {readFileSync} from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

const page=readFileSync(new URL("../frontend/src/pages/Financeiro.jsx",import.meta.url),"utf8");
test("finance controls precede the summary, and the overview links to the ledger itself",()=>{
  const positions=['data-testid="finance-sections"','id="finance-filter-title"','target="finance-ledger"','id="finance-ledger"'].map(x=>page.indexOf(x));
  assert.ok(positions.every(i=>i>=0));
  assert.deepEqual(positions,[...positions].sort((a,b)=>a-b));
  assert.match(page,/aria-pressed=\{section===id\}/);
});
test("desktop and narrow ledger use one action-bearing table with explicit header and status labels",()=>{
  assert.equal((page.match(/data-testid="finance-table"/g)||[]).length,1);
  assert.match(page,/role="table" aria-labelledby="finance-ledger-title"/);
  assert.match(page,/data-label="Vencimento"/);
  assert.match(page,/aria-label=\{`Status: /);
  assert.match(page,/onEdit=\{\(\)=>openEdit\(i\)\}/);
});
