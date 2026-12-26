import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { allowedPortalLinks } from "../supabase/functions/_shared/portal-scope.mjs";
import { acceptPortalSummary, acceptPortalProduction, canReadProduction } from "../frontend/src/features/module-overviews/portal-model.mjs";

const link = (tenant_id, client_id) => ({ tenant_id, client_id, clients: { id: client_id, tenant_id } });
const summary = {
  tenant_id: "company-a",
  client: { id: "customer-a", tenant_id: "company-a" },
  capabilities: { "portal.projects.read": true, "portal.tasks.read": true, "portal.production.read": true },
};
test("only active client memberships passed by the query can surface a link", () => {
  const links = [link("company-b", "customer-b"), link("company-a", "customer-a")];
  assert.deepEqual(allowedPortalLinks(links, [{ tenant_id: "company-a" }]), [links[1]]);
  assert.deepEqual(allowedPortalLinks(links, []), []);
});
test("mismatched joined customer and tenant are rejected, including a different customer in the same tenant", () => {
  const invalid = [{ ...link("company-a", "customer-a"), clients: link("company-a", "customer-c").clients }, { ...link("company-a", "customer-a"), clients: link("company-b", "customer-a").clients }];
  assert.deepEqual(allowedPortalLinks(invalid, [{ tenant_id: "company-a" }]), []);
});
test("the portal does not render records from unmatched summaries", () => {
  assert.equal(acceptPortalSummary(summary, "company-a"), summary);
  assert.deepEqual(acceptPortalSummary({ projects: ["hidden"] }), { client: null });
  assert.throws(() => acceptPortalSummary(summary, "company-b"));
  assert.throws(() => acceptPortalSummary({ ...summary, client: { ...summary.client, tenant_id: "company-b" } }));
});
test("production is shown only for the same tenant, same customer and all three read permissions", () => {
  const project = { id: "project-a" };
  const task = { id: "task-a", project_id: project.id };
  const rows = { tenant_id: "company-a", client: { id: "customer-a" }, capabilities: summary.capabilities,
    projects: [project, { id:"project-b", tenant_id:"company-b" }, { id:"project-c", client_id:"customer-c" }],
    tasks: [task, { id:"task-b", project_id:"project-b" }, { id:"task-c", project_id:"project-c" },
      { id:"task-d", project_id:"project-a", tenant_id:"company-b" }, { id:"no-project" }] };
  assert.deepEqual(acceptPortalProduction(summary, rows), { projects: [project], tasks: [task] });
  assert.equal(acceptPortalProduction(summary, { ...rows, tasks: null }), null);
  assert.equal(acceptPortalProduction(summary, { ...rows, capabilities: { ...summary.capabilities, "portal.tasks.read": false } }), null);
  assert.equal(acceptPortalProduction(summary, { ...rows, tenant_id: "company-b" }), null);
  assert.equal(acceptPortalProduction(summary, { ...rows, client: { id: "customer-c" } }), null);
  for (const key of Object.keys(summary.capabilities)) {
    const denied = { ...summary, capabilities: { ...summary.capabilities, [key]: false } };
    assert.equal(canReadProduction(denied), false);
    assert.equal(acceptPortalProduction(denied, rows), null);
  }
});
test("registered app routes have a module overview or the main dashboard", () => {
  const app = readFileSync(new URL("../frontend/src/App.js", import.meta.url), "utf8");
  const registered = [...app.matchAll(/<Route path="([a-z][a-z0-9-]*)" element=\{(?:<(?:ModuleAccess|SuperAdminOnly)[^>]*>)?<([A-Z][A-Za-z]+)[\s/>]/g)];
  assert.equal(registered.length, 43);
  assert.match(app, /path="gestao-agencia" element=\{<ModuleAccess permission="crm\.read"><AgencyPremium\/>/);
  for (const [, route, page] of registered) {
    const source = readFileSync(new URL(`../frontend/src/pages/${page}.jsx`, import.meta.url), "utf8");
    const bespoke = { "engajar": /<EngajarPanel\b/, "gestao-agencia": /<AgencyWorkspace\b/, "social-studio": /<SocialOperations\b/, projetos: /<DirectorySummary\b/, tarefas: /<section aria-label="Resumo da fila"/ };
    assert.match(source, bespoke[route] || /<(?:ModuleOverview|LeadHunterOverview)\b/, route + " needs a summary");
  }
});
