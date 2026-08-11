import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  LayoutDashboard, Users, FolderKanban, CheckSquare, Wallet, Boxes, Headphones,
  ShoppingCart, Truck, Workflow, Settings, Menu, X, Moon, Sun, LogOut, Layers,
} from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";

const NAV = [
  { to: "/app", label: "Dashboard", icon: LayoutDashboard, end: true, id: "dashboard" },
  { to: "/app/crm", label: "CRM", icon: Users, id: "crm" },
  { to: "/app/projetos", label: "Projetos", icon: FolderKanban, id: "projetos" },
  { to: "/app/tarefas", label: "Tarefas", icon: CheckSquare, id: "tarefas" },
  { to: "/app/financeiro", label: "Financeiro", icon: Wallet, id: "financeiro" },
  { to: "/app/estoque", label: "Estoque", icon: Boxes, id: "estoque" },
  { to: "/app/atendimento", label: "Atendimento", icon: Headphones, id: "atendimento" },
  { to: "/app/compras", label: "Compras", icon: ShoppingCart, id: "compras" },
  { to: "/app/locacao", label: "Locação", icon: Truck, id: "locacao" },
  { to: "/app/automacao", label: "Automação", icon: Workflow, id: "automacao" },
  { to: "/app/configuracoes", label: "Configurações", icon: Settings, id: "configuracoes" },
];

export default function AppLayout() {
  const [open, setOpen] = useState(false);
  const { user, logout } = useAuth();
  const { theme, toggle } = useTheme();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate("/login");
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside
        data-testid="app-sidebar"
        className={`fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-border bg-card transition-transform duration-300 lg:translate-x-0 ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex h-16 items-center gap-2 border-b border-border px-5">
          <div className="flex h-8 w-8 items-center justify-center rounded bg-primary text-primary-foreground">
            <Layers size={17} />
          </div>
          <div className="leading-tight">
            <p className="font-display text-sm font-bold tracking-tight">ATR SAAS</p>
            <p className="text-[11px] text-muted-foreground">{user?.tenant_name}</p>
          </div>
          <button className="ml-auto lg:hidden" onClick={() => setOpen(false)} data-testid="sidebar-close">
            <X size={18} />
          </button>
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3 py-4">
          {NAV.map(({ to, label, icon: Icon, end, id }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={() => setOpen(false)}
              data-testid={`nav-${id}`}
              className={({ isActive }) =>
                `flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors ${
                  isActive
                    ? "bg-accent font-medium text-accent-foreground"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground"
                }`
              }
            >
              <Icon size={16} />
              {label}
            </NavLink>
          ))}
        </nav>
        <div className="border-t border-border p-3">
          <div className="flex items-center gap-3 rounded-md px-2 py-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-secondary text-xs font-semibold">
              {user?.name?.[0]?.toUpperCase()}
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-medium">{user?.name}</p>
              <p className="truncate text-[11px] text-muted-foreground">{user?.email}</p>
            </div>
            <button onClick={handleLogout} data-testid="logout-btn" title="Sair"
              className="text-muted-foreground transition-colors hover:text-destructive">
              <LogOut size={16} />
            </button>
          </div>
        </div>
      </aside>

      {open && <div className="fixed inset-0 z-30 bg-black/40 lg:hidden" onClick={() => setOpen(false)} />}

      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-border glass px-4 md:px-8">
          <button className="lg:hidden" onClick={() => setOpen(true)} data-testid="sidebar-open">
            <Menu size={20} />
          </button>
          <p className="font-display text-sm font-semibold tracking-tight">Plataforma de Operações</p>
          <button
            onClick={toggle}
            data-testid="theme-toggle"
            className="ml-auto flex h-9 w-9 items-center justify-center rounded-md border border-border text-muted-foreground transition-colors hover:text-foreground"
          >
            {theme === "dark" ? <Sun size={16} /> : <Moon size={16} />}
          </button>
        </header>
        <main className="flex-1 px-4 py-6 md:px-8 md:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
