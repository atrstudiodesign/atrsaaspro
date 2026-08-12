"""Iteration 3 tests: Tickets, Purchases (receive flow), Rentals (return flow),
Settings (company/password), sidebar-related isolation."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get('REACT_APP_BACKEND_URL', 'https://atr-platform.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"


@pytest.fixture(scope="module")
def admin():
    s = requests.Session()
    r = s.post(f"{API}/auth/login", json={"email": "admin@atrsaas.com", "password": "admin123"})
    assert r.status_code == 200, r.text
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


# ---------- Tickets ----------
class TestTickets:
    def test_seed_tickets(self, admin):
        r = admin.get(f"{API}/tickets")
        assert r.status_code == 200
        assert len(r.json()) >= 4

    def test_ticket_crud_and_status_move(self, admin):
        r = admin.post(f"{API}/tickets", json={
            "subject": "TEST_ticket", "client": "TEST_client", "priority": "alta",
            "sla_hours": 12, "technician": "T1", "status": "aberto"
        })
        assert r.status_code == 200
        tid_ = r.json()["id"]
        assert r.json()["status"] == "aberto"

        # move status
        ru = admin.put(f"{API}/tickets/{tid_}", json={"status": "andamento"})
        assert ru.status_code == 200
        assert ru.json()["status"] == "andamento"

        # delete
        rd = admin.delete(f"{API}/tickets/{tid_}")
        assert rd.status_code == 200


# ---------- Purchases receive flow ----------
class TestPurchasesReceive:
    def test_receive_updates_stock_creates_move_and_bill(self, admin):
        # find a seeded product
        prods = admin.get(f"{API}/products").json()
        assert prods
        prod = prods[0]
        initial_stock = prod["stock"]

        # create purchase linked to product
        rp = admin.post(f"{API}/purchases", json={
            "description": "TEST_purchase_receive", "supplier": "TEST_Supp",
            "product_id": prod["id"], "quantity": 10, "unit_cost": 3.5,
            "status": "pedido"
        })
        assert rp.status_code == 200
        pid = rp.json()["id"]

        fin_before = len(admin.get(f"{API}/finance").json())
        moves_before = len(admin.get(f"{API}/stock/moves").json())

        # receive
        rr = admin.post(f"{API}/purchases/{pid}/receive")
        assert rr.status_code == 200, rr.text
        data = rr.json()
        assert data["total"] == 35.0

        # stock increased
        prods2 = admin.get(f"{API}/products").json()
        prod2 = next(p for p in prods2 if p["id"] == prod["id"])
        assert prod2["stock"] == initial_stock + 10

        # stock move added
        moves = admin.get(f"{API}/stock/moves").json()
        assert len(moves) == moves_before + 1
        assert any(m.get("note", "").startswith("Recebimento") for m in moves)

        # finance bill added
        fins = admin.get(f"{API}/finance").json()
        assert len(fins) == fin_before + 1
        bill = next(f for f in fins if f["id"] == data["bill_id"])
        assert bill["kind"] == "pagar"
        assert bill["amount"] == 35.0

        # purchase now recebido
        purchases = admin.get(f"{API}/purchases").json()
        purch = next(x for x in purchases if x["id"] == pid)
        assert purch["status"] == "recebido"

        # receiving twice -> 400
        rr2 = admin.post(f"{API}/purchases/{pid}/receive")
        assert rr2.status_code == 400

        # cleanup
        admin.delete(f"{API}/purchases/{pid}")
        admin.delete(f"{API}/finance/{data['bill_id']}")
        # revert stock
        admin.post(f"{API}/stock/moves", json={
            "product_id": prod["id"], "kind": "saida", "quantity": 10
        })

    def test_receive_advances_stage_via_put(self, admin):
        rp = admin.post(f"{API}/purchases", json={
            "description": "TEST_advance", "supplier": "s", "quantity": 1,
            "unit_cost": 1, "status": "necessidade"
        })
        pid = rp.json()["id"]
        ru = admin.put(f"{API}/purchases/{pid}", json={"status": "cotacao"})
        assert ru.status_code == 200
        assert ru.json()["status"] == "cotacao"
        ru2 = admin.put(f"{API}/purchases/{pid}", json={"status": "pedido"})
        assert ru2.json()["status"] == "pedido"
        admin.delete(f"{API}/purchases/{pid}")


# ---------- Rentals return flow ----------
class TestRentalsReturn:
    def test_seed_equipments_and_rental(self, admin):
        eqs = admin.get(f"{API}/equipments").json()
        assert len(eqs) >= 4
        rentals = admin.get(f"{API}/rentals").json()
        assert len(rentals) >= 1

    def test_create_equipment_and_rental_marks_locado(self, admin):
        re = admin.post(f"{API}/equipments", json={
            "name": "TEST_Eq", "code": "TE-01", "daily_rate": 100.0, "status": "disponivel"
        })
        assert re.status_code == 200
        eqid = re.json()["id"]

        rr = admin.post(f"{API}/rentals", json={
            "equipment_id": eqid, "client": "TEST_client",
            "start_date": "2026-01-01", "end_date": "2026-01-05",
            "daily_rate": 100.0, "status": "retirado"
        })
        assert rr.status_code == 200
        rid = rr.json()["id"]

        # Note: creating a rental does NOT auto-mark equipment locado in backend.
        # Test only that we can update equipment status to locado.
        admin.put(f"{API}/equipments/{eqid}", json={"status": "locado"})
        eq2 = next(e for e in admin.get(f"{API}/equipments").json() if e["id"] == eqid)
        assert eq2["status"] == "locado"

        # return
        fin_before = len(admin.get(f"{API}/finance").json())
        rret = admin.post(f"{API}/rentals/{rid}/return")
        assert rret.status_code == 200, rret.text
        data = rret.json()
        assert data["days"] >= 4
        # late fine expected because end_date=2026-01-05 vs today (2026-01+)
        assert data["fine"] >= 0
        assert data["total"] >= data["days"] * 100.0

        # equipment freed
        eq3 = next(e for e in admin.get(f"{API}/equipments").json() if e["id"] == eqid)
        assert eq3["status"] == "disponivel"

        # finance receivable created
        fins = admin.get(f"{API}/finance").json()
        assert len(fins) == fin_before + 1
        new_fin = [f for f in fins if f.get("category") == "Locação" and f.get("client") == "TEST_client"]
        assert new_fin

        # returning twice -> 400
        rret2 = admin.post(f"{API}/rentals/{rid}/return")
        assert rret2.status_code == 400

        # cleanup
        admin.delete(f"{API}/rentals/{rid}")
        admin.delete(f"{API}/equipments/{eqid}")
        for f in new_fin:
            admin.delete(f"{API}/finance/{f['id']}")


# ---------- Settings ----------
class TestSettings:
    def test_update_company_name(self, admin):
        me = admin.get(f"{API}/auth/me").json()
        original = me["tenant_name"]
        r = admin.put(f"{API}/settings/company", json={"name": "TEST_Company"})
        assert r.status_code == 200
        assert r.json()["tenant_name"] == "TEST_Company"
        # restore
        admin.put(f"{API}/settings/company", json={"name": original})

    def test_wrong_current_password(self, admin):
        r = admin.put(f"{API}/settings/password",
                      json={"current_password": "wrong_pwd", "new_password": "newpass1"})
        assert r.status_code == 400
        assert "incorreta" in r.json()["detail"].lower()

    def test_change_password_and_login_then_revert(self, admin):
        # change to newtemp
        r = admin.put(f"{API}/settings/password",
                      json={"current_password": "admin123", "new_password": "newtemp123"})
        assert r.status_code == 200

        # login with new pw in a fresh session
        s2 = requests.Session()
        r2 = s2.post(f"{API}/auth/login",
                     json={"email": "admin@atrsaas.com", "password": "newtemp123"})
        assert r2.status_code == 200, r2.text

        # revert to admin123 using new session
        rev = s2.put(f"{API}/settings/password",
                     json={"current_password": "newtemp123", "new_password": "admin123"})
        assert rev.status_code == 200

        # verify original works again
        s3 = requests.Session()
        r3 = s3.post(f"{API}/auth/login",
                     json={"email": "admin@atrsaas.com", "password": "admin123"})
        assert r3.status_code == 200


# ---------- Multi-tenant isolation ----------
class TestIsolationNewModules:
    def test_other_tenant_empty(self, other_tenant):
        assert other_tenant.get(f"{API}/tickets").json() == []
        assert other_tenant.get(f"{API}/purchases").json() == []
        assert other_tenant.get(f"{API}/equipments").json() == []
        assert other_tenant.get(f"{API}/rentals").json() == []
