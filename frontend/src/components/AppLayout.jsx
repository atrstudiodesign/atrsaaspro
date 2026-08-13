import { useEffect, useMemo, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import { LayoutDashboard, Users, UserRound, BriefcaseBusiness, FolderKanban, CheckSquare, Wallet, Boxes, Headphones, ShoppingCart, Truck, Workflow, Settings, Menu, X, Moon, Sun, LogOut, ChevronRight, MessageCircle, CreditCard, ShieldCheck, PanelTop, Files, UserCog, FileSignature, KanbanSquare } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { AtrLogo } from "@/components/Brand";

const NICHE_MODULES = {
  servicos:["crm","clientes","servicos","projetos","tarefas","financeiro","estoque","atendimento","compras","whatsapp","automacao"],
  marketing:["crm","clientes","servicos","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
  industria:["crm","clientes","servicos","projetos","tarefas","financeiro","estoque","compras","whatsapp","automacao"],
  engenharia:["crm","clientes","servicos","projetos","tarefas","financeiro","estoque","compras","atendimento","whatsapp","automacao"],
  comercio:["crm","clientes","servicos","financeiro","estoque","atendimento","compras","whatsapp","automacao"],
  distribuicao:["crm","clientes","servicos","financeiro","estoque","compras","whatsapp","automacao"],
  locacao:["crm","clientes","servicos","financeiro","estoque","atendimento","locacao","whatsapp","automacao"],
  financeiro:["crm","clientes","servicos","projetos","tarefas","financeiro","atendimento","whatsapp","automacao"],
};

const NAV_PERMISSIONS = {
  crm:"crm.read",
  propostas:"crm.read",
  clientes:"clients.read",
  servicos:"services.read",
  projetos:"projects.read",
  producao:"tasks.read",
  tarefas:"tasks.read",
  financeiro:"finance.read",
  estoque:"inventory.read",
  atendimento:"support.read",
  compras:"purchases.read",
  locacao:"rentals.read",
  whatsapp:"whatsapp.read",
  automacao:"automation.read",
  planos:"billing.read",
};

const GROUPS = [
  { label:"Visão geral", items:[{to:"/app",label:"Dashboard",icon:LayoutDashboard,end:true,id:"dashboard"}] },
  { label:"Comercial", items:[{to:"/app/crm",label:"CRM",icon:Users,id:"crm"},{to:"/app/propostas",label:"Propostas",icon:FileSignature,id:"propostas"},{to:"/app/clientes",label:"Clientes",icon:UserRound,id:"clientes"},{to:"/app/servicos",label:"Serviços",icon:BriefcaseBusiness,id:"servicos"}] },
  { label:"Operação", items:[{to:"/app/projetos",label:"Projetos",icon:FolderKanban,id:"projetos"},{to:"/app/producao",label:"Produção",icon:KanbanSquare,id:"producao"},{to:"/app/tarefas",label:"Tarefas",icon:CheckSquare,id:"tarefas"},{to:"/app/estoque",label:"Estoque",icon:Boxes,id:"estoque"},{to:"/app/compras",label:"Compras",icon:ShoppingCart,id:"compras"},{to:"/app/locacao",label:"Locação",icon:Truck,id:"locacao"}] },
  { label:"Relacionamento", items:[{to:"/app/atendimento",label:"Help Desk",icon:Headphones,id:"atendimento"},{to:"/app/whatsapp",label:"WhatsApp",icon:MessageCircle,id:"whatsapp"},{to:"/app/portal-cliente",label:"Área do cliente",icon:PanelTop,id:"portal"}] },
  { label:"Gestão", items:[{to:"/app/financeiro",label:"Financeiro",icon:Wallet,id:"financeiro"},{to:"/app/documentos",label:"Documentos & Execução",icon:Files,id:"documentos"},{to:"/app/automacao",label:"Automação",icon:Workflow,id:"automacao"},{to:"/app/equipe",label:"Equipe e acessos",icon:UserCog,id:"equipe"},{to:"/app/planos",label:"Planos e cobrança",icon:CreditCard,id:"planos"},{to:"/app/configuracoes",label:"Configurações",icon:Settings,id:"configuracoes"}] },
];

const labels = Object.fromEntries(GROUPS.flatMap((group) => group.items.map((item) => [item.to,item.label])));
labels["/app/super-admin"] = "Super Admin";

export default function AppLayout() {
  const [open,setOpen] = useState(false);
  const [switchingTenant,setSwitchingTenant] = useState(false);
  const { user, logout, switchTenant } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);
  const isClient = user?.role === "client";
  useEffect(() => { if (isClient && location.pathname !== "/app/portal-cliente") navigate("/app/portal-cliente", { replace:true }); }, [isClient,location.pathname,navigate]);

  const allowed = useMemo(() => new Set(NICHE_MODULES[user?.tenant?.niche_code] || NICHE_MODULES.servicos), [user?.tenant?.niche_code]);
  const effectivePermissions = useMemo(() => user?.effective_permissions || {}, [user?.effective_permissions]);
  const groups = useMemo(() => {
    if (isClient) return [{ label:"Portal", items:[{to:"/app/portal-cliente",label:"Área do cliente",icon:PanelTop,id:"portal"}] }];
    return GROUPS.map((group) => ({
      ...group,
      items:group.items.filter((item) => {
        const nicheAllows = ["dashboard","portal","planos","configuracoes","documentos","equipe","propostas","producao"].includes(item.id) || allowed.has(item.id);
        const permission = NAV_PERMISSIONS[item.id];
        const permissionAllows = !permission || user?.is_super_admin || effectivePermissions[permission] === true;
        return nicheAllows && permissionAllows;
      }),
    })).filter((group) => group.items.length);
  }, [allowed,effectivePermissions,isClient,user?.is_super_admin]);

  const mobileItems = useMemo(() => {
    const flat = groups.flatMap((group) => group.items);
    if (isClient) return flat.slice(0,5);
    const preferred = ["dashboard","crm","projetos","producao","atendimento","whatsapp"];
    return preferred.map((id) => flat.find((item) => item.id === id)).filter(Boolean).slice(0,5);
  }, [groups,isClient]);

  const switchableMemberships = useMemo(() => (user?.memberships || []).filter((membership) => membership?.is_active !== false && membership?.role !== "client" && membership?.tenants?.id), [user?.memberships]);
  const currentLabel = labels[location.pathname] || "ATR SAAS";
  const initials = (user?.name || user?.email || "U").split(" ").filter(Boolean).slice(0,2).map((part) => part[0]?.toUpperCase()).join("");
  const handleLogout = async () => { await logout(); navigate("/login"); };
  const handleTenantChange = async (event) => {
    const tenantId = event.target.value;
    if (!tenantId || tenantId === user?.tenant_id || switchingTenant) return;
    setSwitchingTenant(true);
    try {
      await switchTenant(tenantId);
      window.location.assign("/app");
    } catch (_) {
      setSwitchingTenant(false);
    }
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[#020403] text-foreground">
      <aside data-testid="app-sidebar" className={`fixed inset-y-0 left-0 z-50 flex w-[min(86vw,248px)] flex-col border-r border-[#1d2420] bg-[#030504] transition-transform duration-200 lg:w-[248px] lg:translate-x-0 ${open ? "translate-x-0" : "-translate-x-full"}`}>
        <div className="flex min-h-[76px] items-center border-b border-[#1d2420] px-4 sm:min-h-[92px] sm:px-5"><AtrLogo subtitle={isClient ? "Área do cliente" : user?.tenant_name}/><button aria-label="Fechar menu" className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary lg:hidden" onClick={() => setOpen(false)} data-testid="mobile-close-menu"><X size={18}/></button></div>
        <nav className="flex-1 overflow-y-auto overscroll-contain px-3 py-4" aria-label="Navegação principal">
          {groups.map((group,groupIndex) => <div key={group.label} className={groupIndex ? "mt-5" : ""}>
            <p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[.18em] text-[#68726d]">{group.label}</p>
            <div className="space-y-1">{group.items.map(({to,label,icon:Icon,end,id}) => <NavLink key={to} to={to} end={end} data-testid={`nav-${id}`} className={({isActive}) => `group flex h-10 items-center gap-3 rounded-md px-3 text-[13px] ${isActive ? "bg-[#00C853]/15 font-semibold text-[#6EEB3B] ring-1 ring-inset ring-[#00C853]/15" : "text-[#A7B0AB] hover:bg-white/[0.035] hover:text-white"}`}>{({isActive}) => <><Icon size={16}/><span className="min-w-0 flex-1 truncate">{label}</span>{isActive && <ChevronRight size={13}/>}</>}</NavLink>)}</div>
          </div>)}
          {user?.is_super_admin && !isClient && <div className="mt-5"><p className="mb-1.5 px-3 text-[9px] font-semibold uppercase tracking-[.18em] text-[#00C853]">Plataforma</p><NavLink to="/app/super-admin" data-testid="nav-super-admin" className={({isActive}) => `flex h-10 items-center gap-3 rounded-md px-3 text-[13px] font-semibold ${isActive ? "bg-[#00C853] text-black" : "border border-[#00C853]/25 bg-[#00C853]/5 text-[#6EEB3B] hover:bg-[#00C853]/10"}`}><ShieldCheck size={16}/><span className="flex-1">Super Admin</span></NavLink></div>}
        </nav>
        <div className="border-t border-[#1d2420] p-3"><div className="flex items-center gap-3 rounded-lg border border-[#1d2420] bg-[#080b09] p-2.5"><div className="flex h-9 w-9 items-center justify-center rounded-full border border-[#00C853]/25 bg-[#00C853]/10 text-xs font-bold text-[#6EEB3B]">{initials}</div><div className="min-w-0 flex-1"><p className="truncate text-xs font-semibold text-white">{user?.name || "Usuário"}</p><p className="truncate text-[10px] text-[#7f8a84]">{user?.is_super_admin ? "Super Admin" : isClient ? "Cliente" : user?.email}</p></div><button onClick={handleLogout} data-testid="logout-button" className="flex h-8 w-8 items-center justify-center rounded-md text-[#7f8a84] hover:bg-destructive/10 hover:text-destructive"><LogOut size={15}/></button></div></div>
      </aside>

      {open && <button aria-label="Fechar menu" className="fixed inset-0 z-40 bg-black/70 lg:hidden" onClick={() => setOpen(false)} data-testid="mobile-menu-overlay"/>}

      <div className="min-h-screen min-w-0 lg:pl-[248px]">
        <header className="sticky top-0 z-30 flex h-[64px] min-w-0 items-center border-b border-[#1d2420] bg-[#030504]/95 px-3 backdrop-blur sm:h-[72px] sm:px-4 md:px-6 lg:px-8">
          <button aria-label="Abrir menu" className="mr-3 flex h-9 w-9 shrink-0 items-center justify-center rounded-md border border-[#263029] bg-[#080b09] lg:hidden" onClick={() => setOpen(true)} data-testid="mobile-open-menu"><Menu size={19}/></button>
          <div className="min-w-0 flex-1"><p className="truncate text-[9px] font-medium uppercase tracking-[.12em] text-[#6f7a74] sm:text-[10px] sm:tracking-[.14em]">{isClient ? "Portal privado" : user?.tenant?.niche_code || "Plataforma de operações"}</p><p className="truncate text-sm font-semibold text-white">{currentLabel}</p></div>
          <div className="ml-2 flex shrink-0 items-center gap-2">
            {!isClient && switchableMemberships.length > 1 ? <select value={user?.tenant_id || ""} onChange={handleTenantChange} disabled={switchingTenant} aria-label="Empresa ativa" data-testid="tenant-switcher" className="hidden h-9 max-w-[240px] rounded-md border border-[#263029] bg-[#080b09] px-3 text-[11px] font-medium text-[#A7B0AB] outline-none hover:border-[#00C853]/35 disabled:opacity-50 md:block">{switchableMemberships.map((membership) => <option key={membership.tenant_id} value={membership.tenant_id}>{membership.tenants?.name || "Empresa"}</option>)}</select> : <span className="hidden max-w-[220px] truncate rounded-md border border-[#263029] bg-[#080b09] px-3 py-1.5 text-[11px] font-medium text-[#A7B0AB] md:inline-flex">{user?.tenant_name || "Minha empresa"}</span>}
            <button onClick={toggle} data-testid="theme-toggle" className="flex h-9 w-9 items-center justify-center rounded-md border border-[#263029] bg-[#080b09] text-[#A7B0AB] hover:border-[#00C853]/35 hover:text-[#6EEB3B]" title={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}>{theme === "dark" ? <Sun size={16}/> : <Moon size={16}/>}</button>
          </div>
        </header>
        <main className="app-main min-w-0 w-full px-3 pb-24 pt-4 sm:px-4 sm:pt-5 md:px-6 md:pb-7 md:pt-6 lg:px-8"><div className="app-page w-full min-w-0"><Outlet/></div></main>
      </div>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-[#1d2420] bg-[#030504]/98 px-1 pt-1.5 backdrop-blur lg:hidden" style={{paddingBottom:"max(6px, env(safe-area-inset-bottom))"}} aria-label="Navegação mobile" data-testid="mobile-bottom-nav">
        <div className="mx-auto grid max-w-lg grid-flow-col auto-cols-fr">{mobileItems.map(({to,label,icon:Icon,end,id}) => <NavLink key={to} to={to} end={end} data-testid={`mobile-nav-${id}`} className={({isActive}) => `flex min-w-0 flex-col items-center gap-1 rounded-md px-1 py-2 text-[9px] font-semibold ${isActive ? "text-[#6EEB3B]" : "text-[#7f8a84]"}`}>{({isActive}) => <><span className={`flex h-7 w-8 items-center justify-center rounded-md ${isActive ? "bg-[#00C853]/15 ring-1 ring-inset ring-[#00C853]/20" : ""}`}><Icon size={17}/></span><span className="max-w-full truncate">{label}</span></>}</NavLink>)}</div>
      </nav>
    </div>
  );
}
