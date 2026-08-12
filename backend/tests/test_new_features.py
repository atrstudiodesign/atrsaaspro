"""New tests for ATR SAAS Iteration 2: Stock (products + moves), Automations, Gantt.

Covers:
- Products CRUD
- Stock moves: entrada/saida/aplicacao (material cost applied to project)
- Insufficient stock error, aplicacao without project error
- Automations CRUD + toggle
- Automation-driven opportunity conversion (rules with actions subset)
- Gantt endpoint
- Multi-tenant isolation for products + automations + moves
"""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://atr-platform.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": "admin@atrsaas.com", "password": "admin123"})
    assert r.status_code == 200
    return s


@pytest.fixture(scope="module")
def other_tenant():
    s = requests.Session()
    u = uuid.uuid4().hex[:8]
    r = s.post(f"{API}/auth/register", json={
        "name": f"Iso {u}", "email": f"iso_{u}@example.com",
        "password": "test1234", "company": f"IsoCo {u}"
    })
    assert r.status_code == 200
    return s


# ---------- Products ----------
class TestProducts:
    def test_seed_products_exist(self, admin):
        r = admin.get(f"{API}/products")
        assert r.status_code == 200
        prods = r.json()
        assert len(prods) >= 5, f"Expected >=5 seeded products, got {len(prods)}"
        # check required fields
        p0 = prods[0]
        for k in ("id", "name", "cost", "stock", "min_stock", "unit"):
            assert k in p0

    def test_product_crud(self, admin):
        payload = {"name": "TEST_Cabo", "sku": "T-01", "category": "Cabos", "unit": "m",
                   "cost": 5, "price": 10, "stock": 100, "min_stock": 10, "supplier": "TestSupp"}
        r = admin.post(f"{API}/products", json=payload)
        assert r.status_code == 200
        pid = r.json()["id"]
        assert r.json()["name"] == "TEST_Cabo"

        # GET
        listed = admin.get(f"{API}/products").json()
        assert any(x["id"] == pid for x in listed)

        # UPDATE
        ru = admin.put(f"{API}/products/{pid}", json={"cost": 6})
        assert ru.status_code == 200
        assert ru.json()["cost"] == 6

        # DELETE
        rd = admin.delete(f"{API}/products/{pid}")
        assert rd.status_code == 200


# ---------- Stock Moves ----------
class TestStockMoves:
    def _make_product(self, admin, stock=50, cost=8):
        r = admin.post(f"{API}/products", json={
            "name": f"TEST_P_{uuid.uuid4().hex[:6]}", "sku": "T", "category": "Test", "unit": "un",
            "cost": cost, "price": 20, "stock": stock, "min_stock": 5, "supplier": ""
        })
        assert r.status_code == 200
        return r.json()

    def test_entrada_increases_stock(self, admin):
        prod = self._make_product(admin, stock=10, cost=5)
        r = admin.post(f"{API}/stock/moves", json={
            "product_id": prod["id"], "kind": "entrada", "quantity": 5
        })
        assert r.status_code == 200
        # verify
        p2 = next(x for x in admin.get(f"{API}/products").json() if x["id"] == prod["id"])
        assert p2["stock"] == 15
        admin.delete(f"{API}/products/{prod['id']}")

    def test_saida_decreases_stock(self, admin):
        prod = self._make_product(admin, stock=20, cost=5)
        r = admin.post(f"{API}/stock/moves", json={
            "product_id": prod["id"], "kind": "saida", "quantity": 8
        })
        assert r.status_code == 200
        p2 = next(x for x in admin.get(f"{API}/products").json() if x["id"] == prod["id"])
        assert p2["stock"] == 12
        admin.delete(f"{API}/products/{prod['id']}")

    def test_saida_insufficient_stock_returns_400(self, admin):
        prod = self._make_product(admin, stock=5, cost=5)
        r = admin.post(f"{API}/stock/moves", json={
            "product_id": prod["id"], "kind": "saida", "quantity": 999
        })
        assert r.status_code == 400
        assert "insuficiente" in r.json()["detail"].lower()
        admin.delete(f"{API}/products/{prod['id']}")

    def test_aplicacao_without_project_returns_400(self, admin):
        prod = self._make_product(admin, stock=20, cost=5)
        r = admin.post(f"{API}/stock/moves", json={
            "product_id": prod["id"], "kind": "aplicacao", "quantity": 3
        })
        assert r.status_code == 400
        admin.delete(f"{API}/products/{prod['id']}")

    def test_aplicacao_adds_material_cost_to_project(self, admin):
        # create dedicated project + product
        proj_r = admin.post(f"{API}/projects", json={
            "name": "TEST_ApplyProj", "client": "C", "status": "planejamento",
            "budget": 20000, "material_cost": 100, "labor_cost": 0, "expenses": 0
        })
        assert proj_r.status_code == 200
        pid = proj_r.json()["id"]
        initial_mc = proj_r.json()["material_cost"]

        prod = self._make_product(admin, stock=50, cost=8)  # cost=8

        # apply 10 units -> cost_total = 80
        r = admin.post(f"{API}/stock/moves", json={
            "product_id": prod["id"], "kind": "aplicacao", "quantity": 10, "project_id": pid,
            "note": "TEST apply"
        })
        assert r.status_code == 200, r.text
        move = r.json()
        assert move["cost_total"] == 80
        assert move["kind"] == "aplicacao"

        # verify product stock reduced
        p2 = next(x for x in admin.get(f"{API}/products").json() if x["id"] == prod["id"])
        assert p2["stock"] == 40

        # verify project material_cost increased
        proj = next(x for x in admin.get(f"{API}/projects").json() if x["id"] == pid)
        assert proj["material_cost"] == initial_mc + 80

        # verify move persisted
        moves = admin.get(f"{API}/stock/moves").json()
        assert any(m["id"] == move["id"] for m in moves)

        # cleanup
        admin.delete(f"{API}/products/{prod['id']}")
        admin.delete(f"{API}/projects/{pid}")


# ---------- Automations ----------
class TestAutomations:
    def test_seed_automation_exists(self, admin):
        r = admin.get(f"{API}/automations")
        assert r.status_code == 200
        autos = r.json()
        assert len(autos) >= 1
        a = autos[0]
        assert a["trigger"] in ("proposta_aprovada", "tarefa_concluida", "fatura_vencida")
        assert isinstance(a["actions"], list)

    def test_automation_crud_and_toggle(self, admin):
        r = admin.post(f"{API}/automations", json={
            "name": "TEST_Auto", "trigger": "proposta_aprovada", "condition": "",
            "actions": ["criar_projeto"], "enabled": True
        })
        assert r.status_code == 200
        aid = r.json()["id"]
        assert r.json()["enabled"] is True

        # toggle off
        ru = admin.put(f"{API}/automations/{aid}", json={"enabled": False})
        assert ru.status_code == 200
        assert ru.json()["enabled"] is False

        # delete
        rd = admin.delete(f"{API}/automations/{aid}")
        assert rd.status_code == 200


class TestAutomationDrivenConvert:
    """When only automation contains criar_projeto, tasks/invoice should NOT be created."""

    def _disable_seed_automations(self, admin):
        autos = admin.get(f"{API}/automations").json()
        prev = []
        for a in autos:
            if a["trigger"] == "proposta_aprovada" and a["enabled"]:
                admin.put(f"{API}/automations/{a['id']}", json={"enabled": False})
                prev.append(a["id"])
        return prev

    def _restore(self, admin, ids):
        for i in ids:
            admin.put(f"{API}/automations/{i}", json={"enabled": True})

    def test_convert_with_only_criar_projeto_skips_tasks_and_invoice(self, admin):
        prev = self._disable_seed_automations(admin)
        # create minimal automation
        auto = admin.post(f"{API}/automations", json={
            "name": "TEST_OnlyProj", "trigger": "proposta_aprovada",
            "actions": ["criar_projeto"], "enabled": True
        }).json()
        aid = auto["id"]
        try:
            opp = admin.post(f"{API}/opportunities", json={
                "title": "TEST_MinConv", "client": "X", "value": 3000, "stage": "proposta"
            }).json()
            oid = opp["id"]

            t_before = len(admin.get(f"{API}/tasks").json())
            f_before = len(admin.get(f"{API}/finance").json())

            rc = admin.post(f"{API}/opportunities/{oid}/convert")
            assert rc.status_code == 200
            result = rc.json()
            assert result["tasks_created"] == 0
            project_id = result["project"]["id"]

            # verify no tasks added
            tasks = admin.get(f"{API}/tasks").json()
            assert len(tasks) == t_before
            # verify no finance added
            fin = admin.get(f"{API}/finance").json()
            assert len(fin) == f_before
            # invoice_id present in response but not persisted
            assert not any(f["id"] == result["invoice_id"] for f in fin)

            # cleanup
            admin.delete(f"{API}/opportunities/{oid}")
            admin.delete(f"{API}/projects/{project_id}")
        finally:
            admin.delete(f"{API}/automations/{aid}")
            self._restore(admin, prev)


# ---------- Gantt ----------
class TestGantt:
    def test_gantt_returns_projects_and_tasks(self, admin):
        r = admin.get(f"{API}/gantt")
        assert r.status_code == 200
        data = r.json()
        assert "projects" in data and "tasks" in data
        assert isinstance(data["projects"], list)
        assert isinstance(data["tasks"], list)
        # seeded projects exist
        assert len(data["projects"]) > 0

    def test_project_date_update_persists(self, admin):
        projs = admin.get(f"{API}/projects").json()
        assert projs
        pid = projs[0]["id"]
        original_start = projs[0].get("start_date", "")
        r = admin.put(f"{API}/projects/{pid}",
                      json={"start_date": "2026-02-01", "end_date": "2026-02-28"})
        assert r.status_code == 200
        assert r.json()["start_date"] == "2026-02-01"
        # restore
        admin.put(f"{API}/projects/{pid}", json={"start_date": original_start})


# ---------- Multi-tenant isolation ----------
class TestIsolation:
    def test_other_tenant_sees_no_products_or_automations(self, other_tenant):
        assert other_tenant.get(f"{API}/products").json() == []
        assert other_tenant.get(f"{API}/automations").json() == []
        assert other_tenant.get(f"{API}/stock/moves").json() == []
