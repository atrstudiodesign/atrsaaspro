import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL("../frontend/src/" + path, import.meta.url), "utf8");

test("authenticated workspace exposes a skip destination and named navigation controls", () => {
  const shell = read("components/AppLayout.jsx");
  assert.match(shell, /href="#workspace-content"/);
  assert.match(shell, /<main id="workspace-content" ref=\{mainRef\} tabIndex=\{-1\}/);
  assert.match(shell, /aria-label="Abrir menu" aria-controls="workspace-navigation" aria-expanded=\{open\}/);
  assert.match(shell, /invisible -translate-x-full/);
  assert.match(shell, /event.key==="Escape"/);
  assert.match(shell, /Ativar tema claro.*Ativar tema escuro/);
  assert.doesNotMatch(shell, /WorkspaceEffects|backdrop-blur|useWorkspaceTransition/);
});

test("dashboard keeps actionable work first and leaves analysis available on demand", () => {
  const dashboard = read("features/operations-dashboard/OperationsDashboard.jsx");
  const attention = dashboard.indexOf("O que precisa de atenção agora");
  const metrics = dashboard.indexOf('<ActionDialog wide title="Métricas e desempenho"');
  assert.ok(attention > 0 && metrics > attention);
  assert.match(dashboard, /analyticsOpen && <ActionDialog/);
  assert.match(dashboard, /setGoogleOpen\(true\)/);
  assert.match(dashboard, /googleOpen&&<ActionDialog/);
  assert.match(dashboard, /showModal|<ActionDialog wide title=\{selectedAttention.label\}/);
  assert.match(dashboard, /role="status"/);
});

test("decorative motion is gone without removing focus or busy announcements", () => {
  const css = read("components/operator-accessibility.css");
  assert.match(css, /backdrop-filter: none/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.doesNotMatch(read("pages/SocialStudio.jsx"), /startViewTransition|animateExit/);
  assert.match(read("features/google-actions/ActionDialog.jsx"), /pending\?"Em andamento"/);
});
