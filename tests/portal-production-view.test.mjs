import assert from "node:assert/strict";
import test from "node:test";
import {displayDeadline,productionView} from "../frontend/src/features/portal-production/model.mjs";

test("project filter scopes cards and progress; status filter does not falsify totals",()=>{
  const tasks=[{project_id:"a",status:"review"},{project_id:"a",status:"done"},{project_id:"b",status:"done"}];
  assert.deepEqual(productionView(tasks,"a","review"),{
    counts:{todo:0,doing:0,review:1,done:1,unknown:0},total:2,percent:50,visible:[tasks[0]]
  });
  assert.equal(productionView(tasks,"unknown","all").percent,null);
  assert.deepEqual(productionView(tasks,"a","doing").visible,[]);
});
test("unknown status stays visible instead of silently dropping a shared task",()=>{
  const task={project_id:"a",status:"unexpected"};
  const data=productionView([task],"all","unknown");
  assert.equal(data.counts.unknown,1);
  assert.deepEqual(data.visible,[task]);
});
test("dates display without shifting days and invalid values never become a deadline",()=>{
  assert.equal(displayDeadline("2026-12-03"),"03/12/2026");
  assert.equal(displayDeadline("2026-12-03T11:00:00Z"),"03/12/2026");
  assert.equal(displayDeadline("2026-02-30"),"Sem prazo");
  assert.equal(displayDeadline(null),"Sem prazo");
});
