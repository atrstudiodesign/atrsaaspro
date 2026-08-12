import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, UserRound, BriefcaseBusiness, FolderKanban, CheckSquare, Wallet, Boxes, Headphones,
  ShoppingCart, Truck, Workflow, Settings, Menu, X, Moon, Sun, LogOut, ChevronRight, MessageCircle,
  CreditCard, ShieldCheck, PanelTop,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { AtrLogo } from "@/components/Brand";

const NICHE_MODULES = {
  servicos: ["crm","clientes","servicos","projetos","tarefas","financeiro","estoque","atendimento","compras","whatsapp","automacao"],
  marketing: ["crm","clientes","servicos","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
  industria: ["crm","clientes","servicos","projetos","tarefas","financeiro","estoque","compras","whatsapp","automacao"],
  engenharia: ["crm","clientes","servicos","projetos","tarefas","financeiro","estoque","compras","atendimento","whatsapp","automacao"],
  comercio: ["crm","clientes","servicos","financeiro","estoque","atendimento","compras","whatsapp","automacao"],
  distribuicao: ["crm","clientes","servicos","financeiro","estoque","compras","whatsapp","automacao"],
  locacao: ["crm","clientes","servicos","financeiro","estoque","atendimento","locacao","whatsapp","automacao"],
  financeiro: ["crm","clientes","servicos","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
};

const GROUPS = [
  { label: "Visão geral", items: [{ to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true, id: "dashboard" }] },
  { label: "Comercial", items: [
    { to: "/app/crm", label: "CRM", icon: Users, id: "crm" },
    { to: "/app/clientes", label: "Clientes", icon: UserRound, id: "clientes" },
    { to: "/app/servicos", label: "Serviços", icon: BriefcaseBusiness, id: "servicos" },
  ]},
  { label: "Operação", items: [
    { to: "/app/projetos", label: "Projetos", icon: FolderKanban, id: "projetos" },
    { to: "/app/tarefas", label: "Tarefas", icon: CheckSquare, id: "tarefas" },
    { to: "/app/estoque", label: "Estoque", icon: Boxes, id: "estoque" },
    { to: "/app/compras", label: "Compras", icon: ShoppingCart, id: "compras" },
    { to: "/app/locacao", label: "Locação", icon: Truck, id: "locacao" },
  ]},
  { label: "Relacionamento", items: [
    { to: "/app/atendimento", label: "Help Desk", icon: Headphones, id: "atendimento" },
    { to: "/app/whatsapp", label: "WhatsApp", icon: MessageCircle, id: "whatsapp" },
    { to: "/app/portal-cliente", label: "Área do cliente", icon: PanelTop, id: "portal" },
  ]},
  { label: "Gestão", items: [
    { to: "/app/financeiro", label: "Financeiro", icon: Wallet, id: "financeiro" },
    { to: "/app/automacao", label: "Automação", icon: Workflow, id: "automacao" },
    { to: "/app/planos", label: "Planos e cobrança", icon: CreditCard, id: "planos" },
    { to: "/app/configuracoes", label: "Configurações", icon: Settings, id: "configuracoes" },
  ]},
];

const labels = Object.fromEntries(GROUPS.flatMap(g=>g.items.map(i=>[i.to,i.label])));
labels["/app/super-admin"]="Super Admin";

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();
  useEffect(() => setOpen(false), [location.pathname]);

  const allowed = useMemo(()=>new Set(NICHE_MODULES[user?.tenant?.niche_code] || NICHE_MODULES.servicos),[user?.tenant?.niche_code]);
  const groups = useMemo(()=>GROUPS.map(g=>({...g,items:g.items.filter(i=>["dashboard","portal","planos","configuracoes"].includes(i.id)||allowed.has(i.id))})).filter(g=>g.items.length),[allowed]);
  const currentLabel = labels[location.pathname] || "ATR SAAS";
  const initials = (user?.name || user?.email || "U").split(" ").filter(Boolean).slice(0,2).map(p=>p[0]?.toUpperCase()).join("");
  const handleLogout = async () => { await logout(); navigate("/login"); };

  return <div className="min-h-screen bg-background text-foreground">
    <aside data-testid="app-sidebar" className={`fixed inset-y-0 left-0 z-50 flex w-[276px] flex-col border-r border-border bg-card transition-transform duration-200 lg:translate-x-0 ${open?"translate-x-0":"-translate-x-full"}`}>
      <div className="flex h-[72px] items-center border-b border-border px-5"><AtrLogo subtitle={user?.tenant_name}/><button aria-label="Fechar menu" className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary lg:hidden" onClick={()=>setOpen(false)}><X size={18}/></button></div>
      <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
        {groups.map((group,gi)=><div key={group.label} className={gi?"mt-5":""}><p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-muted-foreground/80">{group.label}</p><div className="space-y-0.5">{group.items.map(({to,label,icon:Icon,end,id})=><NavLink key={to} to={to} end={end} data-testid={`nav-${id}`} className={({isActive})=>`group flex h-10 items-center gap-3 rounded-md px-3 text-sm ${isActive?"bg-primary/10 font-semibold text-primary":"text-muted-foreground hover:bg-secondary hover:text-foreground"}`}>{({isActive})=><><Icon size={17}/><span className="min-w-0 flex-1 truncate">{label}</span>{isActive&&<ChevronRight size={14}/>}</>}</NavLink>)}</div></div>)}
        {user?.is_super_admin&&<div className="mt-5"><p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[.16em] text-primary">Plataforma</p><NavLink to="/app/super-admin" data-testid="nav-super-admin" className={({isActive})=>`flex h-10 items-center gap-3 rounded-md px-3 text-sm ${isActive?"bg-primary text-primary-foreground":"border border-primary/20 bg-primary/5 font-semibold text-primary hover:bg-primary/10"}`}><ShieldCheck size={17}/><span className="flex-1">Super Admin</span></NavLink></div>}
      </nav>
      <div className="border-t border-border p-3"><div className="flex items-center gap-3 rounded-lg border border-border bg-background p-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary">{initials}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold">{user?.name||"Usuário"}</p><p className="truncate text-[11px] text-muted-foreground">{user?.is_super_admin?"Super Admin":user?.email}</p></div><button onClick={handleLogout} data-testid="logout-btn" className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"><LogOut size={15}/></button></div></div>
    </aside>
    {open&&<button aria-label="Fechar menu" className="fixed inset-0 z-40 bg-black/45 lg:hidden" onClick={()=>setOpen(false)}/>} 
    <div className="min-h-screen lg:pl-[276px]"><header className="sticky top-0 z-30 flex h-[72px] items-center border-b border-border bg-background/95 px-4 backdrop-blur md:px-6 lg:px-8"><button aria-label="Abrir menu" className="mr-3 flex h-9 w-9 items-center justify-center rounded-md border border-border lg:hidden" onClick={()=>setOpen(true)}><Menu size={19}/></button><div className="min-w-0"><p className="truncate text-[11px] font-medium uppercase tracking-[.12em] text-muted-foreground">{user?.tenant?.niche_code||"Plataforma de operações"}</p><p className="truncate text-sm font-semibold">{currentLabel}</p></div><div className="ml-auto flex items-center gap-2"><span className="hidden rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground md:inline-flex">{user?.tenant_name||"Minha empresa"}</span><button onClick={toggle} data-testid="theme-toggle" className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-muted-foreground hover:bg-secondary">{theme==="dark"?<Sun size={16}/>:<Moon size={16}/>}</button></div></header><main className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 md:py-8 lg:px-8"><Outlet/></main></div>
  </div>;
}
