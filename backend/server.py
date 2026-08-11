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
    assignee: Optional[str] = ""
    priority: Literal["baixa", "media", "alta", "urgente"] = "media"
    status: Literal["todo", "doing", "review", "done"] = "todo"
    due_date: Optional[str] = ""
    hours: float = 0
    description: Optional[str] = ""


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
def crud(path: str, collection: str, model):
    @api.get(f"/{path}")
    async def list_items(user: dict = Depends(get_current_user)):
        return await db[collection].find({"tenant_id": user["tenant_id"]}, {"_id": 0}).sort("created_at", -1).to_list(500)

    @api.post(f"/{path}")
    async def create_item(payload: model, user: dict = Depends(get_current_user)):  # type: ignore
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

    checklist = ["Kick-off com cliente", "Levantamento de materiais", "Execução", "Vistoria final"]
    tasks = [{"id": new_id(), "tenant_id": tid, "title": t, "project_id": project["id"], "assignee": user["name"],
              "priority": "alta" if i == 0 else "media", "status": "todo", "due_date": "",
              "hours": 0, "description": "Gerado automaticamente pela conversão da proposta",
              "created_at": now_iso()} for i, t in enumerate(checklist)]
    await db.tasks.insert_many([dict(t) for t in tasks])

    invoice = {"id": new_id(), "tenant_id": tid, "description": f"Faturamento — {opp['title']}",
               "kind": "receber", "amount": opp.get("value", 0),
               "due_date": (datetime.now(timezone.utc) + timedelta(days=30)).date().isoformat(),
               "status": "pendente", "category": "Vendas", "project_id": project["id"],
               "client": opp["client"], "created_at": now_iso()}
    await db.finance.insert_one(dict(invoice))

    await db.opportunities.update_one({"id": opp_id, "tenant_id": tid},
                                     {"$set": {"stage": "venda", "project_id": project["id"]}})
    project.pop("_id", None)
    return {"project": project, "tasks_created": len(tasks), "invoice_id": invoice["id"]}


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
