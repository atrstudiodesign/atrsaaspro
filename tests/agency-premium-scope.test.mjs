import test from "node:test";
import assert from "node:assert/strict";
import {scopedRows,granted} from "../frontend/src/features/agency-pilot/premium-scope.mjs";
test("premium public flag cannot grant access and tenant must match",()=>{
 assert.equal(granted(403,{allowed:true,tenant_id:"x"},"x"),false);
 assert.equal(granted(200,{allowed:true,tenant_id:"y"},"x"),false);
 assert.equal(granted(200,{allowed:"true",tenant_id:"x"},"x"),false);
 assert.equal(granted(200,{allowed:true,tenant_id:"x"},"x"),true);
});
test("one foreign or unlabelled row invalidates full source",()=>{
 assert.deepEqual(scopedRows([],"x"),[]);
 assert.equal(scopedRows([{tenant_id:"y"},{tenant_id:"x"}],"x"),null);
 assert.equal(scopedRows([{id:1}],"x"),null);
 assert.deepEqual(scopedRows([{tenant_id:"x"}],"x"),[{tenant_id:"x"}]);
});
