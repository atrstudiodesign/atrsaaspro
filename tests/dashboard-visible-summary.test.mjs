import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const dashboard = readFileSync(new URL("../frontend/src/features/operations-dashboard/OperationsDashboard.jsx", import.meta.url), "utf8");

test("operations dashboard renders its scoped summary, own-asset selector and separate Google account charts", () => {
  const initialView = dashboard.slice(dashboard.indexOf('data-testid="operations-dashboard"'), dashboard.indexOf("{categoriesOpen &&"));
  assert.match(initialView, /<ExecutiveDashboard /);
  const executive = readFileSync(new URL("../frontend/src/features/premium-workspace/ExecutiveDashboard.jsx", import.meta.url), "utf8");
  assert.match(executive, /<h1>Dashboard<\/h1>/);
  assert.match(initialView, /isOverview&&<ReferenceHome /);
  assert.match(initialView, /<AnalyticsIndicators analytics=\{ga4\}/);
  assert.match(initialView, /selectedView==="google"&&marketing&&.*<ExecutiveGoogleCharts analytics=\{ga4\} search=\{search\} period=\{period\}/);
  assert(executive.indexOf("{googlePanel}") > executive.indexOf('className="exec-kpis"'));
  assert(executive.indexOf("{googlePanel}") < executive.indexOf('className="exec-grid"'));
  const google = readFileSync(new URL("../frontend/src/features/operations-dashboard/ExecutiveGoogleCharts.jsx", import.meta.url), "utf8");
  for (const key of ["sessions","views","users","impressions","clicks"]) assert.match(google,new RegExp('key:"'+key+'"'));
  assert.match(google,/chartDaily\(feed\?\.metric\?\.daily,period/);
  assert.match(google,/<SourceStamp feed=\{feed\}/);
  assert.match(google,/filtros de cliente, projeto e tarefa não se aplicam/);
  assert.match(initialView, /Ativo dos indicadores/);
  assert.match(initialView, /marketing && googleScope && <div className="min-w-0">/);
  assert.match(initialView, /selectedView==="google"&&marketing&&.*<section className="atr-google-overview"/);
  assert.match(initialView, /<AcquisitionCentral asset=\{scope\} period=\{period\}/);
  assert.match(initialView, /<AssetDetails key=\{tenant\+/);
  assert.match(initialView, /O que precisa de atenção agora/);
});

test("summary uses permitted sources and detailed workflows stay in on-demand windows", () => {
  assert.match(dashboard, /\.filter\(item => allowed\(item.permission\)\)/);
  assert.match(dashboard, /sources\[key\]\?\.state === "ready" \? amount\(rows.length\) : "—"/);
  assert.match(dashboard, /selectedView==="acompanhamento"&&<section/);
  for (const [state,title] of [["analyticsOpen","Métricas e desempenho"],["categoriesOpen","Pendências por categoria"]]) {
    assert.match(dashboard, new RegExp(state + ' && <ActionDialog wide title="' + title + '"'));
  }
});
