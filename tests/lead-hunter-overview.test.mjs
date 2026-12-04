import assert from "node:assert/strict";
import test from "node:test";
import { commercialReviewQueue, describeHunterSearch, hunterSearchError, leadCoordinates, summarizeProspects } from "../frontend/src/features/lead-hunter/overview-model.mjs";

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

test("search avoids calling an empty result successful lead acquisition", () => {
  const empty = describeHunterSearch({results:[], provider:"osm", excluded:2});
  assert.equal(empty.outcome, "empty");
  assert.equal(empty.source, "OpenStreetMap");
  assert.equal(empty.previouslySaved, null);
  const result = describeHunterSearch({results:[{id:"a"},{id:"a"}], candidates:[{}], previously_saved:1,
    audits:[{state:"failed"}], fallback_reason:"google_places_unavailable"});
  assert.equal(result.outcome, "results");
  assert.equal(result.linked, 1);
  assert.equal(result.previouslySaved, 1);
  assert.equal(result.auditsFailed, 1);
  assert.equal(result.fallback, true);
  assert.notEqual(hunterSearchError(429, "daily_limit"), hunterSearchError(429, "provider_rate_limit"));
});

test("review puts evidenced recent leads first and excludes blocked rows", () => {
  const now = Date.parse("2026-12-04T12:00Z");
  const base = {name:"Empresa", source_url:"https://example.test", data_quality:"verified", last_audit_at:"2026-12-01"};
  const actionable = {id:"a",...base,status:"qualified",qualification:{qualified:true,product_fit:true}};
  const fit = {id:"b",...base,status:"found",qualification:{product_fit:true}};
  const stale = {id:"c",...base,status:"qualified",last_audit_at:"2026-10-01",qualification:{qualified:true}};
  const results = commercialReviewQueue([stale, fit, actionable, {...actionable,id:"denied",contact_permission:"denied"},
    {...actionable,id:"done",status:"handed_off"}, {...actionable,id:"archived",archived:true}], now);
  assert.deepEqual(results.map(x=>x.row.id), ["a","b","c"]);
  assert.match(results[0].action, /encaminhamento/);
  assert.match(results[2].action, /auditoria/);
});
