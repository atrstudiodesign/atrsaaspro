import { test } from "node:test";
import assert from "node:assert/strict";
import { summarizeEditorial } from "../frontend/src/features/social-ops/model.mjs";

const statuses = ["idea","draft","review","revision","approved","scheduled","cancelled"].map(id => [id,id]);
const now = Date.parse("2026-12-05T13:00:00Z");
test("progress is not a fake zero for empty or cancelled-only boards", () => {
  for (const rows of [[], [{status:"cancelled"}]]) {
    const s = summarizeEditorial(rows, statuses, now);
    assert.equal(s.progress, null);
    assert.equal(s.active, 0);
  }
  assert.equal(summarizeEditorial([{status:"idea"}], statuses, now).progress, 0);
});
test("counts loaded statuses and uses real dates for next schedule and recent edits", () => {
  const rows = [
    {id:1, status:"scheduled", scheduled_at:"2026-12-07", created_at:"2026-11-05"},
    {id:2, status:"scheduled", scheduled_at:"2026-12-06", created_at:"2026-11-15"},
    {id:3, status:"scheduled", scheduled_at:"2026-12-04", created_at:""},
    {id:4, status:"approved", scheduled_at:"2026-12-08", updated_at:"2026-12-05"},
    {id:5, status:"review", updated_at:"2026-11-30"},
    {id:6, status:"cancelled", updated_at:"2026-11-20"}
  ];
  const s = summarizeEditorial(rows, statuses, now);
  assert.equal(s.progress, 80);
  assert.equal(s.counts.review, 1);
  assert.deepEqual(s.upcoming.map(r=>r.id), [2,1]);
  assert.deepEqual(s.recent.map(r=>r.id), [4,5,6,2]);
  assert.equal(rows[0].id, 1);
});
