import { test } from "node:test";
import assert from "node:assert/strict";
import { portalAccessView } from "../frontend/src/features/client-portal/access-model.mjs";

const clients = [{ id: "walter", tenant_id: "atr", name: "WALTERGUESS" },{ id:"other", tenant_id:"outside" }];
const users = ["active", "new", "already-linked", "outside", "inactive", "operator", "global"].map(id => ({id, is_super_admin:id==="global"}));
const memberships = users.map(({id}) => ({user_id:id, tenant_id:id==="outside"?"outside":"atr", is_active:id!=="inactive", role:id==="operator"?"member":"client"}));
const links = [
  {tenant_id:"atr", client_id:"walter", user_id:"active", is_active:true},
  {tenant_id:"atr", client_id:"other-client", user_id:"already-linked", is_active:true},
  {tenant_id:"outside", client_id:"walter", user_id:"outside", is_active:true},
  {tenant_id:"atr", client_id:"walter", user_id:"inactive", is_active:true},
];
const input = {tenantId:"atr", clientId:"walter", clients, users, memberships, links};
test("shows the selected client's active access and only eligible unassigned logins", () => {
  const view = portalAccessView(input);
  assert.equal(view.client.name, "WALTERGUESS");
  assert.deepEqual(view.activeLinks.map(l=>l.user_id), ["active"]);
  assert.deepEqual(view.candidates.map(c=>c.id), ["new"]);
});
test("does not reveal profiles or links for missing and cross-company client identifiers", () => {
  for (const clientId of ["other", "missing", ""]) {
    assert.deepEqual(portalAccessView({...input, clientId}), {client:null, activeLinks:[], candidates:[]});
  }
});
test("does not mutate the original client, users, or links", () => {
  const original = structuredClone(input);
  portalAccessView(input);
  assert.deepEqual(input, original);
});
