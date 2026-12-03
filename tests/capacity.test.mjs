import test from "node:test";
import assert from "node:assert/strict";
import { activeAssigneeNames, assignmentPatch, capacityByAssignee, mayAssign } from "../frontend/src/features/work-views/capacity.mjs";

test("capacity counts only open estimates and flags overdue tasks independently", () => {
  const rows=capacityByAssignee([
    {id:"a",assignee:"  Ana ",hours:"2.5",due_date:"2026-12-02",project_id:"p1"},
    {id:"b",assignee:"Ana",hours:10,status:"done",project_id:"p2"},
    {id:"c",assignee:"",hours:"unknown",due_date:"2026-12-03"},
  ],"2026-12-03");
  assert.deepEqual(rows.map(r=>[r.name,r.hours,r.late,r.open.length,r.projects.size]),[["Ana",2.5,1,1,1],["",0,0,1,0]]);
});

test("assignment does not include status, project, tenant or operation to delete", () => {
  assert.deepEqual(assignmentPatch({assignee:"Ana",id:"t",tenant_id:"x",status:"doing"}," Bia "),{assignee:"Bia"});
  assert.deepEqual(assignmentPatch({assignee:"Ana"},""),{assignee:""});
  assert.equal(assignmentPatch({assignee:"Ana"}," Ana "),null);
});

test("read access alone cannot assign and ambiguous names or external clients are not offered", () => {
  assert.equal(mayAssign({role:"member",effective_permissions:{"tasks.read":true}}),false);
  assert.equal(mayAssign({role:"client",is_super_admin:true}),false);
  assert.equal(mayAssign({role:"member",effective_permissions:{"tasks.write":true}}),true);
  assert.deepEqual(activeAssigneeNames([{name:"Ana",is_active:true},{name:" Ana ",is_active:true},{profiles:{name:"Bia"},is_active:true},{name:"Cliente",role:"client",is_active:true},{name:"Carol",is_active:false}]),["Bia"]);
});
