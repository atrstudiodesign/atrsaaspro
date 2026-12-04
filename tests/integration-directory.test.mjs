import assert from "node:assert/strict";
import test from "node:test";
import { integrationWorkspaceKey, providerState } from "../frontend/src/features/integration-directory/model.mjs";

test("integration cards distinguish connection, configuration and failures", () => {
  assert.deepEqual(providerState("connected"), ["Conectado", "ok"]);
  assert.deepEqual(providerState("configured"), ["Configurado", "ok"]);
  assert.deepEqual(providerState("not_connected"), ["Não conectado", "pending"]);
  assert.deepEqual(providerState("expired"), ["Acesso expirado", "error"]);
});

test("missing or failed measurements do not masquerade as misconfiguration", () => {
  for (const state of [null, undefined, "", "unknown", "constructor"]) {
    assert.equal(providerState(state)[0], "Sem status confirmado");
  }
  assert.equal(providerState("connected", {loading: true})[0], "Consultando");
  assert.equal(providerState("connected", {failed: true})[0], "Consulta indisponível");
});

test("switching the tenant, signed-in user, or admin permission resets forms", () => {
  const base = {id:"u", tenant_id:"t", is_super_admin:false};
  for (const changed of [{id:"v"}, {tenant_id:"v"}, {is_super_admin:true}]) {
    assert.notEqual(integrationWorkspaceKey(base), integrationWorkspaceKey({...base, ...changed}));
  }
});
