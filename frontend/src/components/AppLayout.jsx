import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, FolderKanban, CheckSquare, Wallet, Boxes, Headphones,
  ShoppingCart, Truck, Workflow, Settings, Menu, X, Moon, Sun, LogOut, ChevronRight,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { AtrLogo } from "@/components/Brand";

const GROUPS = [
  {
    label: "Visão geral",
    items: [{ to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true, id: "dashboard" }],
  },
  {
    label: "Comercial",
    items: [{ to: "/app/crm", label: "CRM", icon: Users, id: "crm" }],
  },
  {
    label: "Operação",
    items: [
      { to: "/app/projetos", label: "Projetos", icon: FolderKanban, id: "projetos" },
      { to: "/app/tarefas", label: "Tarefas", icon: CheckSquare, id: "tarefas" },
      { to: "/app/estoque", label: "Estoque", icon: Boxes, id: "estoque" },
      { to: "/app/compras", label: "Compras", icon: ShoppingCart, id: "compras" },
      { to: "/app/locacao", label: "Locação", icon: Truck, id: "locacao" },
    ],
  },
  {
    label: "Suporte",
    items: [{ to: "/app/atendimento", label: "Atendimento", icon: Headphones, id: "atendimento" }],
  },
  {
    label: "Gestão",
    items: [
      { to: "/app/financeiro", label: "Financeiro", icon: Wallet, id: "financeiro" },
      { to: "/app/automacao", label: "Automação", icon: Workflow, id: "automacao" },
      { to: "/app/configuracoes", label: "Configurações", icon: Settings, id: "configuracoes" },
    ],
  },
];

const routeLabels = {
  "/app": "Dashboard",
  "/app/crm": "CRM",
  "/app/projetos": "Projetos",
  "/app/tarefas": "Tarefas",
  "/app/financeiro": "Financeiro",
  "/app/estoque": "Estoque",
  "/app/atendimento": "Atendimento",
  "/app/compras": "Compras",
  "/app/locacao": "Locação",
  "/app/automacao": "Automação",
  "/app/configuracoes": "Configurações",
};

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => setOpen(false), [location.pathname]);

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  const currentLabel = routeLabels[location.pathname] || "ATR SAAS";
  const initials = (user?.name || user?.email || "U")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");

  return (
    <div className="min-h-screen bg-background text-foreground">
      <aside
        data-testid="app-sidebar"
        className={`fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-border bg-card transition-transform duration-200 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-[72px] items-center border-b border-border px-5">
          <AtrLogo subtitle={user?.tenant_name} />
          <button
            aria-label="Fechar menu"
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden"
            onClick={() => setOpen(false)}
            data-testid="sidebar-close"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4" aria-label="Navegação principal">
          {GROUPS.map((group, groupIndex) => (
            <div key={group.label} className={groupIndex ? "mt-5" : ""}>
              <p className="mb-1.5 px-3 text-[10px] font-semibold uppercase tracking-[0.16em] text-muted-foreground/80">
                {group.label}
              </p>
              <div className="space-y-0.5">
                {group.items.map(({ to, label, icon: Icon, end, id }) => (
                  <NavLink
                    key={to}
                    to={to}
                    end={end}
                    data-testid={`nav-${id}`}
                    className={({ isActive }) =>
                      `group flex h-10 items-center gap-3 rounded-md px-3 text-sm transition-colors ${
                        isActive
                          ? "bg-primary/10 font-semibold text-primary"
                          : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                      }`
                    }
                  >
                    {({ isActive }) => (
                      <>
                        <Icon size={17} strokeWidth={isActive ? 2.2 : 1.8} />
                        <span className="min-w-0 flex-1 truncate">{label}</span>
                        {isActive && <ChevronRight size={14} aria-hidden="true" />}
                      </>
                    )}
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>

        <div className="border-t border-border p-3">
          <div className="flex items-center gap-3 rounded-lg border border-border bg-background p-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-xs font-bold text-primary">
              {initials}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">{user?.name || "Usuário"}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
            </div>
            <button
              onClick={handleLogout}
              data-testid="logout-btn"
              title="Sair"
              aria-label="Sair da conta"
              className="flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-destructive/10 hover:text-destructive"
            >
              <LogOut size={15} />
            </button>
          </div>
        </div>
      </aside>

      {open && (
        <button
          aria-label="Fechar menu"
          className="fixed inset-0 z-40 bg-black/45 lg:hidden"
          onClick={() => setOpen(false)}
          data-testid="sidebar-backdrop"
        />
      )}

      <div className="min-h-screen lg:pl-[272px]">
        <header className="sticky top-0 z-30 flex h-[72px] items-center border-b border-border bg-background/95 px-4 backdrop-blur md:px-6 lg:px-8">
          <button
            aria-label="Abrir menu"
            className="mr-3 flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground hover:bg-secondary hover:text-foreground lg:hidden"
            onClick={() => setOpen(true)}
            data-testid="sidebar-open"
          >
            <Menu size={19} />
          </button>
          <div className="min-w-0">
            <p className="truncate text-[11px] font-medium uppercase tracking-[0.12em] text-muted-foreground">Plataforma de Operações</p>
            <p className="truncate text-sm font-semibold">{currentLabel}</p>
          </div>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden rounded-full border border-border bg-card px-3 py-1 text-[11px] font-medium text-muted-foreground md:inline-flex">
              {user?.tenant_name || "Minha empresa"}
            </span>
            <button
              onClick={toggle}
              data-testid="theme-toggle"
              aria-label={theme === "dark" ? "Usar tema claro" : "Usar tema escuro"}
              className="flex h-9 w-9 items-center justify-center rounded-md border border-border bg-card text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
            >
              {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1600px] px-4 py-6 md:px-6 md:py-8 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
