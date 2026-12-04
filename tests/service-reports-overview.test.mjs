import assert from "node:assert/strict";
import test from "node:test";
import { filterServiceReports, summarizeServiceReports, toggleReportStatus } from "../frontend/src/features/service-reports/model.mjs";

const names = new Map([["a", "Loja São José"], ["b", "Loja São José"]]);
const reports = [
  { id: "x", client_id: "a", report_number: 12, title: "Consolidação", status: "delivered", total_items: "4" },
  { id: "y", client_id: "b", report_number: 13, title: "Visita técnica", status: "draft", total_items: null },
  { id: "z", client_id: "a", report_number: 14, title: "Acompanhamento", status: "new-status", total_items: -9 },
];

test("report filters combine client ID, status and accent-insensitive query", () => {
  const search = params => filterServiceReports(reports, names, params).map(report => report.id);
  assert.deepEqual(search({query:"sao jose", clientId:"a", status:"delivered"}), ["x"]);
  assert.deepEqual(search({query:"tecnica"}), ["y"]);
  assert.deepEqual(search({query:"13", clientId:"a"}), []);
  assert.deepEqual(search({clientId:"unknown"}), []);
});

test("totals reflect indexed report rows and keep unknown statuses out of known stages", () => {
  assert.deepEqual(summarizeServiceReports(reports), {total:3, stages:{draft:1, issued:0, delivered:1, archived:0}, other:1, items:4});
  assert.deepEqual(summarizeServiceReports([]), {total:0, stages:{draft:0, issued:0, delivered:0, archived:0}, other:0, items:0});
});

test("status graph selects a recognized filter and deselects on a second click",()=>{
 assert.equal(toggleReportStatus("", "draft"), "draft");
 assert.equal(toggleReportStatus("draft", "draft"), "");
 assert.equal(toggleReportStatus("draft", "issued"), "issued");
 assert.equal(toggleReportStatus("issued", "other"), "issued");
});
