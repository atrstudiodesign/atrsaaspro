import assert from "node:assert/strict";
import test from "node:test";
import { leadCoordinates, summarizeProspects } from "../frontend/src/features/lead-hunter/overview-model.mjs";

test("uses the visible page and does not infer status or qualification", () => {
  const result = summarizeProspects([{ status: "qualified", data_quality: "verified" }, { status: "other" }], {qualified:"Confirmado"}, {verified:"Corroborado"});
  assert.equal(result.count,2);
  assert.equal(result.qualified,1);
  assert.equal(result.handedOff,0);
  assert.deepEqual(result.status,[["Confirmado",1],["Não informado",1]]);
  assert.deepEqual(result.quality,[["Corroborado",1],["Não informado",1]]);
});
test("rejects missing or impossible coordinates without inventing pins at (0, 0)", () => {
  for (const lat of [null,undefined,""," ",true,91,"Infinity"]) assert.equal(leadCoordinates({latitude:lat,longitude:0}),null);
  assert.equal(leadCoordinates({latitude:0,longitude:181}),null);
  assert.deepEqual(leadCoordinates({latitude:"0",longitude:0}),[0,0]);
});
