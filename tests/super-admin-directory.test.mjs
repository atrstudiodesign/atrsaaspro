import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { companyMemberships, filterCompanies } from "../frontend/src/features/super-admin/company-directory.mjs";

test("company search is accent-insensitive, status-aware and alphabetical", () => {
  const companies = [
    { id: "a", name: "Ótica Verde", status: "active" },
    { id: "b", name: "Ótica Azul", status: "suspended" },
    { id: "c", name: "Escola" },
  ];
  assert.deepEqual(filterCompanies(companies, " OTICA ", "").map(({ id }) => id), ["b", "a"]);
  assert.deepEqual(filterCompanies(companies, "otica", "active").map(({ id }) => id), ["a"]);
  assert.deepEqual(filterCompanies(companies, "INEXISTENTE", ""), []);
});
test("the company summary counts only memberships matching the selected tenant", () => {
  const memberships = [
    { tenant_id: "a", is_active: true }, { tenant_id: "b", is_active: true },
    { tenant_id: "a", is_active: false }, { tenant_id: "a" }, { is_active: true },
  ];
  assert.deepEqual(companyMemberships(memberships, "a"), { active: 1, inactive: 1, unknown: 1 });
  assert.deepEqual(companyMemberships(memberships, "b"), { active: 1, inactive: 0, unknown: 0 });
  assert.deepEqual(companyMemberships(memberships), { active: 0, inactive: 0, unknown: 0 });
});
test("directory remains behind the existing Super Admin route guard", () => {
  const app = readFileSync(new URL("../frontend/src/App.js", import.meta.url), "utf8");
  assert.match(app, /path="super-admin" element=\{<SuperAdminOnly><SuperAdmin\/><\/SuperAdminOnly>\}/);
});
