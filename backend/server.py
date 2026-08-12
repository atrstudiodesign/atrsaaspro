from dotenv import load_dotenv
from pathlib import Path

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

import os
import uuid
import logging
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Literal

import bcrypt
import jwt
from fastapi import FastAPI, APIRouter, HTTPException, Request, Response, Depends
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, EmailStr, Field

client = AsyncIOMotorClient(os.environ['MONGO_URL'])
db = client[os.environ['DB_NAME']]

JWT_ALGORITHM = "HS256"
app = FastAPI(title="ATR SAAS API")
api = APIRouter(prefix="/api")
logger = logging.getLogger("atr")


def now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def new_id() -> str:
    return str(uuid.uuid4())


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(plain: str, hashed: str) -> bool:
    return bcrypt.checkpw(plain.encode("utf-8"), hashed.encode("utf-8"))


def create_access_token(user_id: str, email: str, tenant_id: str) -> str:
    payload = {"sub": user_id, "email": email, "tid": tenant_id, "type": "access",
               "exp": datetime.now(timezone.utc) + timedelta(hours=12)}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


def create_refresh_token(user_id: str) -> str:
    payload = {"sub": user_id, "type": "refresh", "exp": datetime.now(timezone.utc) + timedelta(days=7)}
    return jwt.encode(payload, os.environ["JWT_SECRET"], algorithm=JWT_ALGORITHM)


def set_auth_cookies(response: Response, access: str, refresh: str) -> None:
    response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none", max_age=43200, path="/")
    response.set_cookie("refresh_token", refresh, httponly=True, secure=True, samesite="none", max_age=604800, path="/")


async def get_current_user(request: Request) -> dict:
    token = request.cookies.get("access_token")
    if not token:
        header = request.headers.get("Authorization", "")
        if header.startswith("Bearer "):
            token = header[7:]
    if not token:
        raise HTTPException(status_code=401, detail="Não autenticado")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Sessão expirada")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Token inválido")
    if payload.get("type") != "access":
        raise HTTPException(status_code=401, detail="Tipo de token inválido")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Usuário não encontrado")
    return user


# ---------- Models ----------
class RegisterIn(BaseModel):
    name: str
    email: EmailStr
    password: str = Field(min_length=6)
    company: str


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class LeadIn(BaseModel):
    name: str
    company: Optional[str] = ""
    email: Optional[str] = ""
    phone: Optional[str] = ""
    source: Optional[str] = "Site"
    status: Literal["novo", "contato", "qualificado", "descartado"] = "novo"
    notes: Optional[str] = ""


class OpportunityIn(BaseModel):
    title: str
    client: str
    value: float = 0
    stage: Literal["lead", "contato", "oportunidade", "proposta", "venda", "perdido"] = "oportunidade"
    owner: Optional[str] = ""
    expected_close: Optional[str] = ""
    notes: Optional[str] = ""


class ProjectIn(BaseModel):
    name: str
    client: str
    status: Literal["planejamento", "execucao", "vistoria", "concluido"] = "planejamento"
    budget: float = 0
    material_cost: float = 0
    labor_cost: float = 0
    expenses: float = 0
    start_date: Optional[str] = ""
    end_date: Optional[str] = ""
    opportunity_id: Optional[str] = None


class TaskIn(BaseModel):
    title: str
    project_id: Optional[str] = None
    start_date: Optional[str] = ""
    assignee: Optional[str] = ""
    priority: Literal["baixa", "media", "alta", "urgente"] = "media"
    status: Literal["todo", "doing", "review", "done"] = "todo"
    due_date: Optional[str] = ""
    hours: float = 0
    description: Optional[str] = ""


class ProductIn(BaseModel):
    name: str
    sku: Optional[str] = ""
    category: Optional[str] = "Geral"
    unit: Optional[str] = "un"
    cost: float = 0
    price: float = 0
    stock: float = 0
    min_stock: float = 0
    supplier: Optional[str] = ""


class StockMoveIn(BaseModel):
    product_id: str
    kind: Literal["entrada", "saida", "aplicacao"]
    quantity: float
    project_id: Optional[str] = None
    note: Optional[str] = ""


class AutomationIn(BaseModel):
    name: str
    trigger: Literal["proposta_aprovada", "tarefa_concluida", "fatura_vencida"] = "proposta_aprovada"
    condition: Optional[str] = ""
    actions: List[str] = []
    enabled: bool = True


class TicketIn(BaseModel):
    subject: str
    client: str
    description: Optional[str] = ""
    priority: Literal["baixa", "media", "alta", "critica"] = "media"
    sla_hours: int = 24
    technician: Optional[str] = ""
    status: Literal["aberto", "andamento", "aguardando", "resolvido"] = "aberto"


class PurchaseIn(BaseModel):
    description: str
    supplier: str
    product_id: Optional[str] = None
    quantity: float = 1
    unit_cost: float = 0
    status: Literal["necessidade", "cotacao", "pedido", "recebido"] = "necessidade"
    project_id: Optional[str] = None


class EquipmentIn(BaseModel):
    name: str
    code: Optional[str] = ""
    daily_rate: float = 0
    status: Literal["disponivel", "locado", "manutencao"] = "disponivel"


class RentalIn(BaseModel):
    equipment_id: str
    client: str
    start_date: str
    end_date: str
    daily_rate: float = 0
    status: Literal["reservado", "retirado", "devolvido"] = "reservado"


class TenantIn(BaseModel):
    name: str


class PasswordIn(BaseModel):
    current_password: str
    new_password: str = Field(min_length=6)


class FinanceIn(BaseModel):
    description: str
    kind: Literal["receber", "pagar"]
    amount: float
    due_date: str
    status: Literal["pendente", "pago", "atrasado"] = "pendente"
    category: Optional[str] = "Geral"
    project_id: Optional[str] = None
    client: Optional[str] = ""


# ---------- Auth ----------
@api.post("/auth/register")
async def register(payload: RegisterIn, response: Response):
    email = payload.email.lower()
    if await db.users.find_one({"email": email}):
        raise HTTPException(status_code=400, detail="E-mail já cadastrado")
    tenant = {"id": new_id(), "name": payload.company, "created_at": now_iso()}
    await db.tenants.insert_one(dict(tenant))
    user = {"id": new_id(), "email": email, "name": payload.name, "role": "admin",
            "tenant_id": tenant["id"], "tenant_name": tenant["name"],
            "password_hash": hash_password(payload.password), "created_at": now_iso()}
    await db.users.insert_one(dict(user))
    user.pop("password_hash")
    user.pop("_id", None)
    set_auth_cookies(response, create_access_token(user["id"], email, tenant["id"]), create_refresh_token(user["id"]))
    return user


@api.post("/auth/login")
async def login(payload: LoginIn, response: Response, request: Request):
    email = payload.email.lower()
    ident = f"{request.client.host if request.client else 'x'}:{email}"
    attempt = await db.login_attempts.find_one({"identifier": ident})
    if attempt and attempt.get("count", 0) >= 5:
        locked_until = datetime.fromisoformat(attempt["last"]) + timedelta(minutes=15)
        if datetime.now(timezone.utc) < locked_until:
            raise HTTPException(status_code=429, detail="Muitas tentativas. Tente novamente em 15 minutos.")
        await db.login_attempts.delete_one({"identifier": ident})
    user = await db.users.find_one({"email": email})
    if not user or not verify_password(payload.password, user["password_hash"]):
        await db.login_attempts.update_one({"identifier": ident},
                                          {"$inc": {"count": 1}, "$set": {"last": now_iso()}}, upsert=True)
        raise HTTPException(status_code=401, detail="Credenciais inválidas")
    await db.login_attempts.delete_one({"identifier": ident})
    user.pop("_id", None)
    user.pop("password_hash", None)
    set_auth_cookies(response, create_access_token(user["id"], email, user["tenant_id"]),
                     create_refresh_token(user["id"]))
    return user


@api.post("/auth/logout")
async def logout(response: Response):
    response.delete_cookie("access_token", path="/")
    response.delete_cookie("refresh_token", path="/")
    return {"ok": True}


@api.get("/auth/me")
async def me(user: dict = Depends(get_current_user)):
    return user


@api.post("/auth/refresh")
async def refresh(request: Request, response: Response):
    token = request.cookies.get("refresh_token")
    if not token:
        raise HTTPException(status_code=401, detail="Sem refresh token")
    try:
        payload = jwt.decode(token, os.environ["JWT_SECRET"], algorithms=[JWT_ALGORITHM])
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Refresh inválido")
    user = await db.users.find_one({"id": payload["sub"]}, {"_id": 0, "password_hash": 0})
    if not user:
        raise HTTPException(status_code=401, detail="Usuário não encontrado")
    access = create_access_token(user["id"], user["email"], user["tenant_id"])
    response.set_cookie("access_token", access, httponly=True, secure=True, samesite="none", max_age=43200, path="/")
    return user


# ---------- Generic CRUD helpers ----------
def crud(path: str, collection: str, model, create: bool = True):
    @api.get(f"/{path}")
    async def list_items(user: dict = Depends(get_current_user)):
        return await db[collection].find({"tenant_id": user["tenant_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)

    @api.post(f"/{path}", include_in_schema=create)
    async def create_item(payload: model, user: dict = Depends(get_current_user)):  # type: ignore
        if not create:
            raise HTTPException(status_code=405, detail="Use o endpoint específico")
        doc = payload.model_dump()
        doc.update({"id": new_id(), "tenant_id": user["tenant_id"], "created_at": now_iso()})
        await db[collection].insert_one(dict(doc))
        doc.pop("_id", None)
        return doc

    @api.put(f"/{path}/{{item_id}}")
    async def update_item(item_id: str, payload: dict, user: dict = Depends(get_current_user)):
        payload.pop("id", None)
        payload.pop("tenant_id", None)
        payload.pop("_id", None)
        res = await db[collection].update_one({"id": item_id, "tenant_id": user["tenant_id"]}, {"$set": payload})
        if res.matched_count == 0:
            raise HTTPException(status_code=404, detail="Registro não encontrado")
        return await db[collection].find_one({"id": item_id}, {"_id": 0})

    @api.delete(f"/{path}/{{item_id}}")
    async def delete_item(item_id: str, user: dict = Depends(get_current_user)):
        res = await db[collection].delete_one({"id": item_id, "tenant_id": user["tenant_id"]})
        if res.deleted_count == 0:
            raise HTTPException(status_code=404, detail="Registro não encontrado")
        return {"ok": True}

    list_items.__name__ = f"list_{collection}"
    create_item.__name__ = f"create_{collection}"


crud("leads", "leads", LeadIn)
crud("opportunities", "opportunities", OpportunityIn)
crud("projects", "projects", ProjectIn)
crud("tasks", "tasks", TaskIn)
crud("finance", "finance", FinanceIn)
crud("products", "products", ProductIn)
crud("automations", "automations", AutomationIn)
crud("tickets", "tickets", TicketIn)
crud("purchases", "purchases", PurchaseIn)
crud("equipments", "equipments", EquipmentIn)
crud("rentals", "rentals", RentalIn)


@api.post("/rentals")
async def create_rental(payload: RentalIn, user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    eq = await db.equipments.find_one({"id": payload.equipment_id, "tenant_id": tid}, {"_id": 0})
    if not eq:
        raise HTTPException(status_code=404, detail="Equipamento não encontrado")
    if eq["status"] == "manutencao":
        raise HTTPException(status_code=400, detail="Equipamento em manutenção")
    doc = payload.model_dump()
    doc.update({"id": new_id(), "tenant_id": tid, "created_at": now_iso(),
                "daily_rate": payload.daily_rate or eq.get("daily_rate", 0)})
    await db.rentals.insert_one(dict(doc))
    await db.equipments.update_one({"id": payload.equipment_id, "tenant_id": tid}, {"$set": {"status": "locado"}})
    doc.pop("_id", None)
    return doc


@api.post("/purchases/{purchase_id}/receive")
async def receive_purchase(purchase_id: str, user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    po = await db.purchases.find_one({"id": purchase_id, "tenant_id": tid}, {"_id": 0})
    if not po:
        raise HTTPException(status_code=404, detail="Pedido não encontrado")
    if po["status"] == "recebido":
        raise HTTPException(status_code=400, detail="Pedido já recebido")

    total = po.get("quantity", 0) * po.get("unit_cost", 0)
    if po.get("product_id"):
        await db.products.update_one({"id": po["product_id"], "tenant_id": tid},
                                    {"$inc": {"stock": po.get("quantity", 0)}})
        product = await db.products.find_one({"id": po["product_id"], "tenant_id": tid}, {"_id": 0})
        await db.stock_moves.insert_one({"id": new_id(), "tenant_id": tid, "product_id": po["product_id"],
                                         "product_name": product["name"] if product else "", "kind": "entrada",
                                         "quantity": po.get("quantity", 0), "project_id": None,
                                         "note": f"Recebimento — {po['description']}", "cost_total": total,
                                         "created_at": now_iso()})

    bill = {"id": new_id(), "tenant_id": tid, "description": f"Compra — {po['description']}", "kind": "pagar",
            "amount": total, "due_date": (datetime.now(timezone.utc) + timedelta(days=15)).date().isoformat(),
            "status": "pendente", "category": "Compras", "project_id": po.get("project_id"),
            "client": po["supplier"], "created_at": now_iso()}
    await db.finance.insert_one(dict(bill))
    await db.purchases.update_one({"id": purchase_id, "tenant_id": tid},
                                 {"$set": {"status": "recebido", "received_at": now_iso()}})
    return {"ok": True, "total": total, "bill_id": bill["id"]}


@api.post("/rentals/{rental_id}/return")
async def return_rental(rental_id: str, user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    r = await db.rentals.find_one({"id": rental_id, "tenant_id": tid}, {"_id": 0})
    if not r:
        raise HTTPException(status_code=404, detail="Locação não encontrada")
    if r["status"] == "devolvido":
        raise HTTPException(status_code=400, detail="Locação já devolvida")

    today = datetime.now(timezone.utc).date()
    start = datetime.fromisoformat(r["start_date"]).date()
    end = datetime.fromisoformat(r["end_date"]).date()
    days = max(1, (end - start).days)
    late_days = max(0, (today - end).days)
    fine = late_days * r.get("daily_rate", 0) * 0.5
    total = days * r.get("daily_rate", 0) + fine

    await db.rentals.update_one({"id": rental_id, "tenant_id": tid},
                               {"$set": {"status": "devolvido", "returned_at": today.isoformat(),
                                         "late_days": late_days, "fine": fine, "total": total}})
    await db.equipments.update_one({"id": r["equipment_id"], "tenant_id": tid}, {"$set": {"status": "disponivel"}})
    await db.finance.insert_one({"id": new_id(), "tenant_id": tid,
                                 "description": f"Locação — {r['client']}", "kind": "receber", "amount": total,
                                 "due_date": today.isoformat(), "status": "pendente", "category": "Locação",
                                 "project_id": None, "client": r["client"], "created_at": now_iso()})
    return {"ok": True, "days": days, "late_days": late_days, "fine": fine, "total": total}


@api.put("/settings/company")
async def update_company(payload: TenantIn, user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    await db.tenants.update_one({"id": tid}, {"$set": {"name": payload.name}})
    await db.users.update_many({"tenant_id": tid}, {"$set": {"tenant_name": payload.name}})
    return await db.users.find_one({"id": user["id"]}, {"_id": 0, "password_hash": 0})


@api.put("/settings/password")
async def update_password(payload: PasswordIn, user: dict = Depends(get_current_user)):
    full = await db.users.find_one({"id": user["id"]})
    if not verify_password(payload.current_password, full["password_hash"]):
        raise HTTPException(status_code=400, detail="Senha atual incorreta")
    await db.users.update_one({"id": user["id"]}, {"$set": {"password_hash": hash_password(payload.new_password)}})
    return {"ok": True}


@api.get("/stock/moves")
async def list_moves(user: dict = Depends(get_current_user)):
    return await db.stock_moves.find({"tenant_id": user["tenant_id"]}, {"_id": 0}).sort("created_at", -1).to_list(300)


@api.post("/stock/moves")
async def create_move(payload: StockMoveIn, user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    product = await db.products.find_one({"id": payload.product_id, "tenant_id": tid}, {"_id": 0})
    if not product:
        raise HTTPException(status_code=404, detail="Produto não encontrado")
    qty = abs(payload.quantity)
    if qty <= 0:
        raise HTTPException(status_code=400, detail="Quantidade deve ser maior que zero")
    if payload.kind == "entrada":
        delta = qty
    else:
        if product.get("stock", 0) < qty:
            raise HTTPException(status_code=400, detail="Estoque insuficiente")
        delta = -qty
    if payload.kind == "aplicacao" and not payload.project_id:
        raise HTTPException(status_code=400, detail="Informe o projeto para aplicar material")

    cost_total = qty * product.get("cost", 0)
    move = {"id": new_id(), "tenant_id": tid, "product_id": payload.product_id, "product_name": product["name"],
            "kind": payload.kind, "quantity": qty, "project_id": payload.project_id, "note": payload.note or "",
            "cost_total": cost_total, "created_at": now_iso()}
    await db.stock_moves.insert_one(dict(move))
    await db.products.update_one({"id": payload.product_id, "tenant_id": tid}, {"$inc": {"stock": delta}})
    if payload.kind == "aplicacao":
        await db.projects.update_one({"id": payload.project_id, "tenant_id": tid},
                                    {"$inc": {"material_cost": cost_total}})
    move.pop("_id", None)
    return move


@api.get("/gantt")
async def gantt(user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    projects = await db.projects.find({"tenant_id": tid}, {"_id": 0}).to_list(200)
    tasks = await db.tasks.find({"tenant_id": tid}, {"_id": 0}).to_list(1000)
    return {"projects": projects, "tasks": tasks}


# ---------- Automação: venda aprovada -> projeto + tarefas + cobrança ----------
@api.post("/opportunities/{opp_id}/convert")
async def convert_opportunity(opp_id: str, user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    opp = await db.opportunities.find_one({"id": opp_id, "tenant_id": tid}, {"_id": 0})
    if not opp:
        raise HTTPException(status_code=404, detail="Oportunidade não encontrada")
    if opp.get("project_id"):
        raise HTTPException(status_code=400, detail="Oportunidade já convertida em projeto")

    project = {"id": new_id(), "tenant_id": tid, "name": opp["title"], "client": opp["client"],
               "status": "planejamento", "budget": opp.get("value", 0), "material_cost": 0,
               "labor_cost": 0, "expenses": 0, "start_date": datetime.now(timezone.utc).date().isoformat(),
               "end_date": "", "opportunity_id": opp_id, "created_at": now_iso()}
    await db.projects.insert_one(dict(project))

    rules = await db.automations.find({"tenant_id": tid, "trigger": "proposta_aprovada", "enabled": True},
                                     {"_id": 0}).to_list(20)
    actions = set()
    for r in rules:
        actions.update(r.get("actions", []))
    if not rules:
        actions = {"criar_projeto", "criar_checklist", "criar_tarefas", "gerar_cobranca"}

    checklist = ["Kick-off com cliente", "Levantamento de materiais", "Execução", "Vistoria final"]
    tasks = [{"id": new_id(), "tenant_id": tid, "title": t, "project_id": project["id"], "assignee": user["name"],
              "priority": "alta" if i == 0 else "media", "status": "todo", "due_date": "",
              "hours": 0, "description": "Gerado automaticamente pela conversão da proposta",
              "start_date": "", "created_at": now_iso()} for i, t in enumerate(checklist)]
    if "criar_tarefas" in actions or "criar_checklist" in actions:
        await db.tasks.insert_many([dict(t) for t in tasks])
    else:
        tasks = []

    invoice = {"id": new_id(), "tenant_id": tid, "description": f"Faturamento — {opp['title']}",
               "kind": "receber", "amount": opp.get("value", 0),
               "due_date": (datetime.now(timezone.utc) + timedelta(days=30)).date().isoformat(),
               "status": "pendente", "category": "Vendas", "project_id": project["id"],
               "client": opp["client"], "created_at": now_iso()}
    invoice_created = "gerar_cobranca" in actions
    if invoice_created:
        await db.finance.insert_one(dict(invoice))

    await db.opportunities.update_one({"id": opp_id, "tenant_id": tid},
                                     {"$set": {"stage": "venda", "project_id": project["id"]}})
    project.pop("_id", None)
    return {"project": project, "tasks_created": len(tasks), "invoice_id": invoice["id"] if invoice_created else None}


# ---------- Dashboard ----------
@api.get("/dashboard")
async def dashboard(user: dict = Depends(get_current_user)):
    tid = user["tenant_id"]
    q = {"tenant_id": tid}
    leads = await db.leads.find(q, {"_id": 0}).to_list(1000)
    opps = await db.opportunities.find(q, {"_id": 0}).to_list(1000)
    projects = await db.projects.find(q, {"_id": 0}).to_list(1000)
    tasks = await db.tasks.find(q, {"_id": 0}).to_list(1000)
    finance = await db.finance.find(q, {"_id": 0}).to_list(2000)

    receber = [f for f in finance if f["kind"] == "receber"]
    pagar = [f for f in finance if f["kind"] == "pagar"]
    receita = sum(f["amount"] for f in receber if f["status"] == "pago")
    despesa = sum(f["amount"] for f in pagar if f["status"] == "pago")
    a_receber = sum(f["amount"] for f in receber if f["status"] != "pago")
    a_pagar = sum(f["amount"] for f in pagar if f["status"] != "pago")
    today = datetime.now(timezone.utc).date().isoformat()
    inadimplencia = sum(f["amount"] for f in receber if f["status"] != "pago" and f["due_date"] and f["due_date"] < today)
    atrasadas = [t for t in tasks if t["status"] != "done" and t.get("due_date") and t["due_date"] < today]

    profitability = []
    for p in projects:
        custo = p.get("material_cost", 0) + p.get("labor_cost", 0) + p.get("expenses", 0)
        venda = p.get("budget", 0)
        profitability.append({"id": p["id"], "name": p["name"], "client": p["client"], "venda": venda,
                              "custo": custo, "lucro": venda - custo,
                              "margem": round(((venda - custo) / venda * 100), 1) if venda else 0})
    profitability.sort(key=lambda x: x["lucro"], reverse=True)

    months = []
    for i in range(5, -1, -1):
        ref = (datetime.now(timezone.utc) - timedelta(days=30 * i))
        key = ref.strftime("%Y-%m")
        label = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"][ref.month - 1]
        r = sum(f["amount"] for f in receber if (f.get("due_date") or "").startswith(key))
        d = sum(f["amount"] for f in pagar if (f.get("due_date") or "").startswith(key))
        months.append({"mes": label, "receita": r, "despesa": d})

    stages = ["lead", "contato", "oportunidade", "proposta", "venda"]
    pipeline = [{"stage": s, "total": sum(o.get("value", 0) for o in opps if o["stage"] == s),
                 "count": len([o for o in opps if o["stage"] == s])} for s in stages]

    return {
        "kpis": {
            "faturamento": receita, "despesas": despesa, "lucro": receita - despesa,
            "a_receber": a_receber, "a_pagar": a_pagar, "inadimplencia": inadimplencia,
            "leads": len(leads), "vendas": len([o for o in opps if o["stage"] == "venda"]),
            "pipeline_valor": sum(o.get("value", 0) for o in opps if o["stage"] not in ("venda", "perdido")),
            "projetos_ativos": len([p for p in projects if p["status"] != "concluido"]),
            "tarefas_abertas": len([t for t in tasks if t["status"] != "done"]),
            "tarefas_atrasadas": len(atrasadas),
        },
        "cashflow": months,
        "pipeline": pipeline,
        "profitability": profitability[:6],
        "overdue_tasks": atrasadas[:6],
        "recent_projects": projects[:6],
    }


@api.get("/")
async def root():
    return {"service": "ATR SAAS", "status": "ok"}


# ---------- Startup / Seed ----------
async def seed():
    await db.users.create_index("email", unique=True)
    await db.users.create_index("id")
    await db.login_attempts.create_index("identifier")

    admin_email = os.environ["ADMIN_EMAIL"].lower()
    admin_password = os.environ["ADMIN_PASSWORD"]
    existing = await db.users.find_one({"email": admin_email})
    if existing:
        if not verify_password(admin_password, existing["password_hash"]):
            await db.users.update_one({"email": admin_email},
                                      {"$set": {"password_hash": hash_password(admin_password)}})
        tid = existing["tenant_id"]
    else:
        tenant = {"id": new_id(), "name": "ATR Engenharia", "created_at": now_iso()}
        await db.tenants.insert_one(dict(tenant))
        tid = tenant["id"]
        await db.users.insert_one({"id": new_id(), "email": admin_email, "name": "Administrador",
                                   "role": "admin", "tenant_id": tid, "tenant_name": tenant["name"],
                                   "password_hash": hash_password(admin_password), "created_at": now_iso()})

    if await db.tickets.count_documents({"tenant_id": tid}) == 0:
        tks = [("Câmera offline na loja centro", "Rede Alfa Varejo", "alta", 8, "Bruno Alves", "andamento"),
               ("Falha no painel da linha 3", "Indústria Nortec", "critica", 4, "Carla Souza", "aberto"),
               ("Revisão de rede pós-obra", "Construtora Vertex", "media", 24, "Bruno Alves", "aguardando"),
               ("Troca de disjuntor", "Clínica Vitalis", "baixa", 48, "Diego Ramos", "resolvido")]
        await db.tickets.insert_many([{"id": new_id(), "tenant_id": tid, "subject": s, "client": c,
                                       "description": "", "priority": pr, "sla_hours": sla, "technician": t,
                                       "status": st, "created_at": now_iso()}
                                      for s, c, pr, sla, t, st in tks])

    if await db.equipments.count_documents({"tenant_id": tid}) == 0:
        eqs = [("Andaime 1,5m", "AND-15", 45.0, "disponivel"),
               ("Betoneira 400L", "BET-400", 120.0, "locado"),
               ("Gerador 8kVA", "GER-8", 260.0, "disponivel"),
               ("Plataforma elevatória", "PLE-01", 480.0, "manutencao")]
        await db.equipments.insert_many([{"id": new_id(), "tenant_id": tid, "name": n, "code": c,
                                          "daily_rate": d, "status": s, "created_at": now_iso()}
                                         for n, c, d, s in eqs])

    if await db.products.count_documents({"tenant_id": tid}) == 0:
        prods = [("Cabo flexível 2,5mm", "CB-25", "Cabos", "m", 4.2, 8.5, 800, 200, "Elétrica Sul"),
                 ("Conector RJ45", "CN-45", "Conectores", "un", 2.1, 5.0, 500, 100, "TecFornece"),
                 ("Disjuntor 32A", "DJ-32", "Proteção", "un", 28.0, 59.0, 40, 15, "Elétrica Sul"),
                 ("Tubulação 3/4", "TB-34", "Hidráulica", "m", 6.5, 13.0, 60, 80, "Metalúrgica X"),
                 ("Câmera IP 4MP", "CM-4M", "Equipamentos", "un", 320.0, 690.0, 12, 5, "TecFornece")]
        await db.products.insert_many([{"id": new_id(), "tenant_id": tid, "name": n, "sku": sku, "category": cat,
                                        "unit": u, "cost": c, "price": pr, "stock": st, "min_stock": mn,
                                        "supplier": sup, "created_at": now_iso()}
                                       for n, sku, cat, u, c, pr, st, mn, sup in prods])

    if await db.automations.count_documents({"tenant_id": tid}) == 0:
        await db.automations.insert_one({"id": new_id(), "tenant_id": tid,
                                         "name": "Proposta aprovada → operação completa",
                                         "trigger": "proposta_aprovada", "condition": "",
                                         "actions": ["criar_projeto", "criar_checklist", "criar_tarefas",
                                                     "notificar_responsavel", "gerar_cobranca"],
                                         "enabled": True, "created_at": now_iso()})

    prod = await db.products.find_one({"tenant_id": tid, "sku": "CB-25"}, {"_id": 0})
    eq = await db.equipments.find_one({"tenant_id": tid, "code": "BET-400"}, {"_id": 0})
    any_project = await db.projects.find_one({"tenant_id": tid}, {"_id": 0})

    if await db.purchases.count_documents({"tenant_id": tid}) == 0:
        await db.purchases.insert_many([
            {"id": new_id(), "tenant_id": tid, "description": "Reposição de cabo 2,5mm", "supplier": "Elétrica Sul",
             "product_id": prod["id"] if prod else None, "quantity": 300, "unit_cost": 4.2, "status": "cotacao",
             "project_id": any_project["id"] if any_project else None, "created_at": now_iso()},
            {"id": new_id(), "tenant_id": tid, "description": "Painéis elétricos linha 3",
             "supplier": "Metalúrgica X", "product_id": None, "quantity": 4, "unit_cost": 10500,
             "status": "pedido", "project_id": any_project["id"] if any_project else None,
             "created_at": now_iso()},
        ])

    if eq and await db.rentals.count_documents({"tenant_id": tid}) == 0:
        d0 = datetime.now(timezone.utc)
        await db.rentals.insert_one({"id": new_id(), "tenant_id": tid, "equipment_id": eq["id"],
                                    "client": "Construtora Vertex",
                                    "start_date": (d0 - timedelta(days=6)).date().isoformat(),
                                    "end_date": (d0 - timedelta(days=1)).date().isoformat(),
                                    "daily_rate": 120.0, "status": "retirado", "created_at": now_iso()})

    if await db.projects.count_documents({"tenant_id": tid}) > 0:
        return

    d = datetime.now(timezone.utc)
    def day(offset):
        return (d + timedelta(days=offset)).date().isoformat()

    leads = [("Marcos Andrade", "Construtora Vertex", "novo", "Indicação"),
             ("Juliana Prado", "Rede Alfa Varejo", "contato", "Site"),
             ("Ricardo Menezes", "Indústria Nortec", "qualificado", "LinkedIn"),
             ("Camila Duarte", "Clínica Vitalis", "novo", "Google Ads"),
             ("Eduardo Lima", "Transportes Sul", "qualificado", "Evento")]
    await db.leads.insert_many([{"id": new_id(), "tenant_id": tid, "name": n, "company": c, "email": "",
                                 "phone": "(11) 99999-0000", "source": s, "status": st, "notes": "",
                                 "created_at": now_iso()} for n, c, st, s in leads])

    opps = [("Infraestrutura de rede — Matriz", "Construtora Vertex", 48000, "proposta"),
            ("Automação industrial linha 3", "Indústria Nortec", 126500, "oportunidade"),
            ("CFTV e controle de acesso", "Rede Alfa Varejo", 32800, "contato"),
            ("Climatização predial", "Clínica Vitalis", 74300, "proposta"),
            ("Manutenção anual", "Transportes Sul", 18000, "venda")]
    await db.opportunities.insert_many([{"id": new_id(), "tenant_id": tid, "title": t, "client": c, "value": v,
                                         "stage": s, "owner": "Administrador", "expected_close": day(20),
                                         "notes": "", "created_at": now_iso()} for t, c, v, s in opps])

    p1, p2, p3 = new_id(), new_id(), new_id()
    await db.projects.insert_many([
        {"id": p1, "tenant_id": tid, "name": "Instalação elétrica — Galpão B", "client": "Construtora Vertex",
         "status": "execucao", "budget": 18000, "material_cost": 5200, "labor_cost": 3000, "expenses": 800,
         "start_date": day(-30), "end_date": day(15), "opportunity_id": None, "created_at": now_iso()},
        {"id": p2, "tenant_id": tid, "name": "Automação linha 3", "client": "Indústria Nortec",
         "status": "planejamento", "budget": 126500, "material_cost": 42000, "labor_cost": 21000, "expenses": 4300,
         "start_date": day(-5), "end_date": day(90), "opportunity_id": None, "created_at": now_iso()},
        {"id": p3, "tenant_id": tid, "name": "CFTV Loja Centro", "client": "Rede Alfa Varejo",
         "status": "concluido", "budget": 32800, "material_cost": 12100, "labor_cost": 6400, "expenses": 1200,
         "start_date": day(-90), "end_date": day(-10), "opportunity_id": None, "created_at": now_iso()},
    ])

    tasks = [("Levantamento de materiais", p1, "doing", "alta", day(-2)),
             ("Passagem de infraestrutura", p1, "todo", "media", day(5)),
             ("Vistoria técnica", p1, "todo", "urgente", day(-1)),
             ("Projeto elétrico revisado", p2, "review", "alta", day(3)),
             ("Cotação de painéis", p2, "todo", "media", day(7)),
             ("Treinamento da equipe", p2, "todo", "baixa", day(20)),
             ("Encerramento e ART", p3, "done", "media", day(-12))]
    await db.tasks.insert_many([{"id": new_id(), "tenant_id": tid, "title": t, "project_id": pid, "assignee": "Equipe A",
                                 "priority": pr, "status": st, "due_date": dd, "hours": 4,
                                 "description": "", "created_at": now_iso()} for t, pid, st, pr, dd in tasks])

    fin = [("Medição 1 — Galpão B", "receber", 9000, day(-20), "pago", "Vendas", p1, "Construtora Vertex"),
           ("Medição 2 — Galpão B", "receber", 9000, day(10), "pendente", "Vendas", p1, "Construtora Vertex"),
           ("Entrada — Automação linha 3", "receber", 40000, day(-8), "pago", "Vendas", p2, "Indústria Nortec"),
           ("Saldo — Automação linha 3", "receber", 86500, day(45), "pendente", "Vendas", p2, "Indústria Nortec"),
           ("Contrato CFTV Loja Centro", "receber", 32800, day(-40), "pago", "Vendas", p3, "Rede Alfa Varejo"),
           ("Fatura em atraso — Loja Centro", "receber", 4800, day(-15), "pendente", "Serviços", p3, "Rede Alfa Varejo"),
           ("Fornecedor de cabos", "pagar", 5200, day(-18), "pago", "Materiais", p1, ""),
           ("Painéis elétricos", "pagar", 42000, day(12), "pendente", "Materiais", p2, ""),
           ("Folha de pagamento equipe", "pagar", 21000, day(-3), "pago", "Mão de obra", p2, ""),
           ("Aluguel e utilidades", "pagar", 6800, day(6), "pendente", "Despesas fixas", None, "")]
    await db.finance.insert_many([{"id": new_id(), "tenant_id": tid, "description": ds, "kind": k, "amount": a,
                                   "due_date": dd, "status": st, "category": cat, "project_id": pid, "client": cl,
                                   "created_at": now_iso()} for ds, k, a, dd, st, cat, pid, cl in fin])
    logger.info("Seed demo concluído")
    logger.info("Seed demo concluído")


@app.on_event("startup")
async def on_startup():
    await seed()


@app.on_event("shutdown")
async def on_shutdown():
    client.close()


app.include_router(api)
app.add_middleware(
    CORSMiddleware,
    allow_origins=[os.environ.get("FRONTEND_URL", "http://localhost:3000"), "http://localhost:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
logging.basicConfig(level=logging.INFO)
