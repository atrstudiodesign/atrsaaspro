import test from "node:test";
import assert from "node:assert/strict";
import { quickTaskInput } from "../frontend/src/features/operations-dashboard/task-form.js";

function fields(values){return new Map(Object.entries(values));}
test("quick task payload contains normalized values, no client or project association",()=>{
  const {payload}=quickTaskInput(fields({title:"  Ajustar página  ",priority:"alta",due:"2026-12-20",project_id:"unapproved",tenant_id:"unapproved"}));
  assert.deepEqual(payload,{title:"Ajustar página",priority:"alta",status:"todo",project_id:null,due_date:"2026-12-20",hours:0,niche_data:{}});
});
test("blank or overlong titles cannot be submitted",()=>{
  assert.ok(quickTaskInput(fields({title:" ",priority:"media"})).error);
  assert.ok(quickTaskInput(fields({title:"a".repeat(151),priority:"media"})).error);
});
test("invalid date or priority is rejected; empty due date stays optional",()=>{
  assert.ok(quickTaskInput(fields({title:"Title",priority:"media",due:"2026-02-30"})).error);
  assert.ok(quickTaskInput(fields({title:"Title",priority:"invalid"})).error);
  assert.equal(quickTaskInput(fields({title:"Title",priority:"media"})).payload.due_date,null);
});
