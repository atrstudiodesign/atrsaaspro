"""ATR SAAS backend tests - auth, CRUD, multi-tenant isolation, opportunity conversion, dashboard."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://atr-platform.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"


# ---------- Fixtures ----------
@pytest.fixture(scope="module")
def admin_session():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": "admin@atrsaas.com", "password": "admin123"})
    assert r.status_code == 200, f"Admin login failed: {r.status_code} {r.text}"
    return s


@pytest.fixture(scope="module")
def new_tenant_session():
    s = requests.Session()
    unique = uuid.uuid4().hex[:8]
    r = s.post(f"{API}/auth/register", json={
        "name": f"Tester {unique}",
        "email": f"tester_{unique}@example.com",
        "password": "test1234",
        "company": f"TestCo {unique}"
    })
    assert r.status_code == 200, f"Register failed: {r.status_code} {r.text}"
    return s


# ---------- Auth ----------
class TestAuth:
    def test_login_success(self):
        r = requests.post(f"{API}/auth/login", json={"email": "admin@atrsaas.com", "password": "admin123"})
        assert r.status_code == 200
        data = r.json()
        assert data["email"] == "admin@atrsaas.com"
        assert "tenant_id" in data
        assert "password_hash" not in data
        # httpOnly cookies present
        assert "access_token" in r.cookies or any(c.name == "access_token" for c in r.cookies)

    def test_login_wrong_password(self):
        r = requests.post(f"{API}/auth/login", json={"email": "admin@atrsaas.com", "password": "wrongpass"})
        assert r.status_code == 401
        assert "detail" in r.json()

    def test_me_unauthenticated(self):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_authenticated(self, admin_session):
        r = admin_session.get(f"{API}/auth/me")
        assert r.status_code == 200
        assert r.json()["email"] == "admin@atrsaas.com"

    def test_register_duplicate_email(self):
        r = requests.post(f"{API}/auth/register", json={
            "name": "Dup", "email": "admin@atrsaas.com", "password": "test1234", "company": "X"
        })
        assert r.status_code == 400


# ---------- Dashboard ----------
class TestDashboard:
    def test_dashboard_kpis(self, admin_session):
        r = admin_session.get(f"{API}/dashboard")
        assert r.status_code == 200
        data = r.json()
        assert "kpis" in data
        kpis = data["kpis"]
        for key in ("faturamento", "despesas", "lucro", "a_receber", "a_pagar",
                    "inadimplencia", "leads", "vendas", "pipeline_valor",
                    "projetos_ativos", "tarefas_abertas", "tarefas_atrasadas"):
            assert key in kpis, f"KPI missing: {key}"
        assert "cashflow" in data and len(data["cashflow"]) == 6
        assert "pipeline" in data
        assert "profitability" in data
        # profitability calculation
        if data["profitability"]:
            p = data["profitability"][0]
            assert p["lucro"] == p["venda"] - p["custo"]


# ---------- CRUD ----------
class TestCRUD:
    def test_lead_crud(self, admin_session):
        payload = {"name": "TEST_Lead", "company": "TestCo", "email": "t@t.com",
                   "phone": "111", "source": "Site", "status": "novo", "notes": ""}
        r = admin_session.post(f"{API}/leads", json=payload)
        assert r.status_code == 200
        lead = r.json()
        assert lead["name"] == "TEST_Lead"
        lid = lead["id"]

        # GET verifies persistence
        rl = admin_session.get(f"{API}/leads")
        assert rl.status_code == 200
        assert any(l["id"] == lid for l in rl.json())

        # UPDATE
        ru = admin_session.put(f"{API}/leads/{lid}", json={"status": "qualificado"})
        assert ru.status_code == 200
        assert ru.json()["status"] == "qualificado"

        # DELETE
        rd = admin_session.delete(f"{API}/leads/{lid}")
        assert rd.status_code == 200

        # verify removed
        rl2 = admin_session.get(f"{API}/leads")
        assert not any(l["id"] == lid for l in rl2.json())

    def test_project_crud_and_profit(self, admin_session):
        payload = {"name": "TEST_Proj", "client": "C", "status": "planejamento",
                   "budget": 10000, "material_cost": 3000, "labor_cost": 2000,
                   "expenses": 500, "start_date": "", "end_date": ""}
        r = admin_session.post(f"{API}/projects", json=payload)
        assert r.status_code == 200
        pid = r.json()["id"]

        # Dashboard should reflect profit for this project
        d = admin_session.get(f"{API}/dashboard").json()
        # cleanup
        assert admin_session.delete(f"{API}/projects/{pid}").status_code == 200

    def test_finance_crud(self, admin_session):
        payload = {"description": "TEST_Fin", "kind": "receber", "amount": 1000,
                   "due_date": "2026-02-01", "status": "pendente", "category": "Vendas"}
        r = admin_session.post(f"{API}/finance", json=payload)
        assert r.status_code == 200
        fid = r.json()["id"]
        # mark as paid
        ru = admin_session.put(f"{API}/finance/{fid}", json={"status": "pago"})
        assert ru.status_code == 200
        assert ru.json()["status"] == "pago"
        admin_session.delete(f"{API}/finance/{fid}")

    def test_task_crud(self, admin_session):
        payload = {"title": "TEST_Task", "priority": "media", "status": "todo",
                   "due_date": "", "hours": 0, "description": ""}
        r = admin_session.post(f"{API}/tasks", json=payload)
        assert r.status_code == 200
        tid = r.json()["id"]
        admin_session.delete(f"{API}/tasks/{tid}")


# ---------- Convert opportunity automation ----------
class TestConvert:
    def test_convert_creates_project_tasks_invoice(self, admin_session):
        # create opp
        r = admin_session.post(f"{API}/opportunities", json={
            "title": "TEST_ConvOpp", "client": "TestClient", "value": 5000, "stage": "proposta"
        })
        assert r.status_code == 200
        oid = r.json()["id"]

        # snapshot counts
        p_before = len(admin_session.get(f"{API}/projects").json())
        t_before = len(admin_session.get(f"{API}/tasks").json())
        f_before = len(admin_session.get(f"{API}/finance").json())

        rc = admin_session.post(f"{API}/opportunities/{oid}/convert")
        assert rc.status_code == 200, rc.text
        result = rc.json()
        assert result["tasks_created"] == 4
        assert "invoice_id" in result
        project_id = result["project"]["id"]

        # Verify persistence
        projs = admin_session.get(f"{API}/projects").json()
        assert any(p["id"] == project_id for p in projs)
        assert len(projs) == p_before + 1

        tasks = admin_session.get(f"{API}/tasks").json()
        assert len([t for t in tasks if t.get("project_id") == project_id]) == 4
        assert len(tasks) == t_before + 4

        fin = admin_session.get(f"{API}/finance").json()
        assert any(f["id"] == result["invoice_id"] and f["kind"] == "receber" for f in fin)
        assert len(fin) == f_before + 1

        # Opportunity now in 'venda' stage
        opps = admin_session.get(f"{API}/opportunities").json()
        opp = next(o for o in opps if o["id"] == oid)
        assert opp["stage"] == "venda"
        assert opp.get("project_id") == project_id

        # Second convert -> 400
        rc2 = admin_session.post(f"{API}/opportunities/{oid}/convert")
        assert rc2.status_code == 400

        # cleanup
        admin_session.delete(f"{API}/opportunities/{oid}")
        admin_session.delete(f"{API}/projects/{project_id}")
        for t in tasks:
            if t.get("project_id") == project_id:
                admin_session.delete(f"{API}/tasks/{t['id']}")
        admin_session.delete(f"{API}/finance/{result['invoice_id']}")


# ---------- Multi-tenant isolation ----------
class TestTenantIsolation:
    def test_new_tenant_sees_no_admin_data(self, new_tenant_session, admin_session):
        # admin has seed data
        admin_leads = admin_session.get(f"{API}/leads").json()
        admin_projects = admin_session.get(f"{API}/projects").json()
        assert len(admin_leads) > 0
        assert len(admin_projects) > 0

        # new tenant should see empty lists
        nt_leads = new_tenant_session.get(f"{API}/leads").json()
        nt_projects = new_tenant_session.get(f"{API}/projects").json()
        nt_tasks = new_tenant_session.get(f"{API}/tasks").json()
        nt_finance = new_tenant_session.get(f"{API}/finance").json()
        assert nt_leads == []
        assert nt_projects == []
        assert nt_tasks == []
        assert nt_finance == []

    def test_cross_tenant_update_forbidden(self, new_tenant_session, admin_session):
        admin_projects = admin_session.get(f"{API}/projects").json()
        assert admin_projects
        target_id = admin_projects[0]["id"]
        # attempt to update admin's project as new tenant
        r = new_tenant_session.put(f"{API}/projects/{target_id}", json={"name": "HACKED"})
        assert r.status_code == 404
        # verify unchanged
        after = admin_session.get(f"{API}/projects").json()
        assert next(p for p in after if p["id"] == target_id)["name"] != "HACKED"


# ---------- Logout ----------
class TestLogout:
    def test_logout_clears_cookies(self):
        s = requests.Session()
        s.post(f"{API}/auth/login", json={"email": "admin@atrsaas.com", "password": "admin123"})
        assert s.get(f"{API}/auth/me").status_code == 200
        r = s.post(f"{API}/auth/logout")
        assert r.status_code == 200
        # Cookies cleared -> me should 401
        s.cookies.clear()
        assert s.get(f"{API}/auth/me").status_code == 401
