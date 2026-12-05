import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = p => readFileSync(new URL("../frontend/src/" + p, import.meta.url), "utf8");

test("SEO opens a site without navigating or scrolling the underlying list", () => {
  const page=read("pages/SEO.jsx");
  assert.match(page,/aria-haspopup="dialog" onClick=\{\(\)=>setMonitorId\(x.id\)\}>Abrir central SEO/);
  assert.match(page,/<SeoMonitor[^>]*site=\{monitorSite\} onClose=\{\(\)=>setMonitorId\(null\)\}/);
  assert.doesNotMatch(page,/setMonitorId\(x.id\);document/);
  assert.match(page,/<ActionDialog wide busy=\{saving\}/);
});

test("collect, inspect evidence and create task use separate SEO surfaces", () => {
  const page=read("features/seo-monitor/SeoMonitor.jsx");
  assert.match(page,/<ActionDialog wide title="Central de monitoramento SEO"/);
  assert.match(page,/<ActionDialog wide title="Evidência da página"/);
  assert.match(page,/<ActionDialog title="Criar tarefa de SEO"/);
  assert.match(page,/execute\("task",\(\)=>http.post\(path\+"\/task",task\)\)/);
  assert.doesNotMatch(page,/setTask\([^\n]+\);\s*setView\("reports"\)/);
});

test("finance and help desk keep operative lists and move summaries into dialogs", () => {
  const finance=read("pages/Financeiro.jsx"), support=read("pages/Atendimento.jsx");
  assert.match(finance,/<ActionDialog wide title="Gráficos do período"/);
  assert.match(finance,/<section id="finance-ledger"/);
  assert.match(support,/<ActionDialog wide title="Resumo do atendimento"/);
  assert.match(support,/aria-pressed=\{tab===id\}/);
  assert.match(support,/tab==="tickets"\?/);
});
