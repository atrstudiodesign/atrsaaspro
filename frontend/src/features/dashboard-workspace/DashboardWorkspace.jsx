import { useEffect, useMemo, useState } from "react";
import { ArrowUpRight, ChevronDown, LayoutGrid, X } from "lucide-react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { dashboardTilt } from "./motion";
import "./workspace.css";

const primaryModules = ["clientes", "crm", "projetos", "tarefas", "financeiro", "conta-google"];

export function DashboardLauncher({ hideHeading = false }) {
  const groups = useOutletContext() || [];
  const modules = groups.flatMap(({ items }) => items);
  const primary = primaryModules.map(id => modules.find(item => item.id === id)).filter(Boolean);
  if (!modules.length) return null;

  return (
    <section className="dashboard-launcher" aria-labelledby={hideHeading ? undefined : "dashboard-launcher-title"}>
      {!hideHeading && <h2 id="dashboard-launcher-title"><LayoutGrid size={16} aria-hidden="true" /> Aplicativos</h2>}
      {primary.length > 0 && <div className="dashboard-launcher-tiles">
        {primary.map(({ id, to, label, icon: Icon }) => (
          <Link key={id} to={to} className="dashboard-app-tile dashboard-tilt" {...dashboardTilt}>
            <Icon size={19} aria-hidden="true" />
            <span>{label}</span>
            <ArrowUpRight size={14} aria-hidden="true" />
          </Link>
        ))}
      </div>}
      <details open={primary.length === 0 ? true : undefined}>
        <summary>Todos os aplicativos <ChevronDown size={15} aria-hidden="true" /></summary>
        <div className="dashboard-launcher-groups">
          {groups.map(({ label, items }) => (
            <div key={label}>
              <h3>{label}</h3>
              {items.map(({ id, to, label: title, icon: Icon }) => (
                <Link key={id} to={to}><Icon size={15} aria-hidden="true" />{title}</Link>
              ))}
            </div>
          ))}
        </div>
      </details>
    </section>
  );
}

export function DashboardTaskbar({ groups }) {
  const { pathname, search, hash, state } = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState([]);
  const modules = useMemo(() => new Map(groups.flatMap(group => group.items).map(item => [item.to, item])), [groups]);

  useEffect(() => {
    if (!modules.has(pathname)) return;
    setOpen(previous => {
      const destination = { pathname, search, hash, state };
      const existing = previous.findIndex(item => item.pathname === pathname);
      if (existing === -1) return [...previous, destination];
      return previous.map((item, index) => index === existing ? destination : item);
    });
  }, [pathname, search, hash, state, modules]);

  const visible = open.filter(item => modules.has(item.pathname));
  if (!visible.length) return null;

  function close(path) {
    const remaining = visible.filter(item => item.pathname !== path);
    setOpen(remaining);
    if (path === pathname) {
      const next = remaining.at(-1);
      if (next) navigate(next, { state: next.state, replace: true });
      else navigate("/app", { replace: true });
    }
  }

  return (
    <nav className="dashboard-taskbar" aria-label="Telas abertas">
      <Link to="/app" aria-label="Voltar ao dashboard"><LayoutGrid size={17} aria-hidden="true" /></Link>
      {visible.map(item => {
        const { icon: Icon, label } = modules.get(item.pathname);
        const active = item.pathname === pathname;
        return (
          <div className="dashboard-taskbar-item" data-active={active} key={item.pathname}>
            <Link to={item} state={item.state} aria-current={active ? "page" : undefined}>
              <Icon size={14} aria-hidden="true" />{label}
            </Link>
            <button type="button" onClick={() => close(item.pathname)} aria-label={`Fechar ${label}`}>
              <X size={13} aria-hidden="true" />
            </button>
          </div>
        );
      })}
    </nav>
  );
}
