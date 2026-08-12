import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
} from "recharts";
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  AlertTriangle,
  Users,
  FolderKanban,
  CheckSquare,
  Percent,
  CircleDollarSign,
  Activity,
  Plus,
  ChevronRight,
  RefreshCw,
  Target,
  ReceiptText,
} from "lucide-react";
import { http, brl, requestError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";

const KPI = ({ label, value, icon: Icon, tone = "", helper }) => (
  <div
    data-testid={`kpi-${label.toLowerCase().replace(/[^a-z]/g, "-")}`}
    className="group min-w-0 rounded-xl border border-border/70 bg-card p-4 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/25 hover:shadow-sm"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        <p className={`mt-2 truncate font-display text-2xl font-bold tracking-tight ${tone || "text-foreground"}`}>{value}</p>
      </div>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-background text-muted-foreground transition-colors group-hover:border-primary/25 group-hover:text-primary">
        <Icon size={15} />
      </span>
    </div>
    {helper && <p className="mt-2 truncate text-[11px] text-muted-foreground">{helper}</p>}
  </div>
);

const MiniKPI = ({ label, value, icon: Icon, tone = "" }) => (
  <div className="flex min-w-0 items-center gap-3 rounded-lg border border-border/60 bg-card px-3.5 py-3">
    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-secondary text-muted-foreground">
      <Icon size={14} />
    </span>
    <div className="min-w-0">
      <p className="truncate text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
      <p className={`mt-0.5 truncate font-display text-sm font-semibold ${tone || "text-foreground"}`}>{value}</p>
    </div>
  </div>
);

const SectionTitle = ({ eyebrow, title, description, action }) => (
  <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
    <div>
      {eyebrow && <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">{eyebrow}</p>}
      <h2 className="mt-1 font-display text-base font-semibold tracking-tight">{title}</h2>
      {description && <p className="mt-1 text-xs text-muted-foreground">{description}</p>}
    </div>
    {action}
  </div>
);

const ChartTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-lg border border-border bg-card px-3 py-2 shadow-sm">
      <p className="mb-1 text-[11px] font-medium text-muted-foreground">{label}</p>
      {payload.map((item) => (
        <div key={item.dataKey} className="flex items-center justify-between gap-6 text-xs">
          <span>{item.name}</span>
          <span className="font-mono font-semibold">{brl(item.value)}</span>
        </div>
      ))}
    </div>
  );
};

const statusLabel = {
  planejamento: "Planejamento",
  execucao: "Em execução",
  vistoria: "Vistoria",
  concluido: "Concluído",
};

function projectProgress(project) {
  if (project.status === "concluido") return 100;

  const statusFloor = {
    planejamento: 15,
    execucao: 45,
    vistoria: 85,
  }[project.status] || 10;

  if (!project.start_date || !project.end_date) return statusFloor;

  const start = new Date(`${project.start_date}T00:00:00`);
  const end = new Date(`${project.end_date}T23:59:59`);
  const now = new Date();
  const total = end.getTime() - start.getTime();
  if (!Number.isFinite(total) || total <= 0) return statusFloor;

  const elapsed = ((now.getTime() - start.getTime()) / total) * 100;
  return Math.round(Math.min(95, Math.max(statusFloor, elapsed)));
}

export default function Dashboard() {
  const [d, setD] = useState(null);
  const [error, setError] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  const load = async () => {
    setError("");
    try {
      const { data } = await http.get("/dashboard");
      setD(data);
    } catch (err) {
      setError(requestError(err, "Não foi possível carregar o Dashboard."));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const margin = useMemo(() => {
    if (!d?.kpis?.faturamento) return 0;
    return ((d.kpis.lucro / d.kpis.faturamento) * 100).toFixed(1);
  }, [d]);

  const firstName = user?.name?.trim()?.split(" ")?.[0] || "time";

  if (error && !d) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-[1500px] items-center justify-center" data-testid="dashboard-error">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6 text-left">
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-destructive/10 text-destructive">
            <AlertTriangle size={18} />
          </span>
          <h1 className="mt-5 font-display text-xl font-semibold tracking-tight">Dashboard indisponível</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">{error}</p>
          <button
            type="button"
            onClick={load}
            data-testid="dashboard-retry"
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground transition-opacity hover:opacity-90 active:scale-[0.98]"
          >
            <RefreshCw size={14} /> Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!d) {
    return (
      <div className="mx-auto max-w-[1500px] space-y-6" data-testid="dashboard-loading">
        <div className="flex items-center justify-between">
          <div className="space-y-2">
            <div className="h-8 w-56 animate-pulse rounded-md bg-secondary" />
            <div className="h-4 w-80 max-w-[70vw] animate-pulse rounded-md bg-secondary" />
          </div>
          <div className="h-10 w-24 animate-pulse rounded-md bg-secondary" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-secondary" />)}
        </div>
        <div className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
          <div className="h-[390px] animate-pulse rounded-xl bg-secondary" />
          <div className="h-[390px] animate-pulse rounded-xl bg-secondary" />
        </div>
      </div>
    );
  }

  const k = d.kpis;
  const activeProjects = (d.recent_projects || []).filter((project) => project.status !== "concluido").slice(0, 5);

  const quickActions = [
    { label: "Nova oportunidade", icon: Target, to: "/app/crm" },
    { label: "Novo projeto", icon: FolderKanban, to: "/app/projetos" },
    { label: "Nova tarefa", icon: CheckSquare, to: "/app/tarefas" },
    { label: "Lançamento financeiro", icon: ReceiptText, to: "/app/financeiro" },
  ];

  return (
    <div data-testid="dashboard-page" className="rise mx-auto max-w-[1500px] space-y-7">
      <section className="flex flex-col gap-5 border-b border-border pb-6 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">Visão geral da operação</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Olá, {firstName}</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            O que precisa da sua atenção hoje, do comercial ao financeiro.
          </p>
        </div>

        <div className="relative flex items-center gap-2">
          <div className="hidden items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground sm:flex">
            <Activity size={13} className="text-emerald-500" /> Dados atualizados
          </div>
          <button
            type="button"
            onClick={() => setQuickOpen((value) => !value)}
            data-testid="dashboard-new-button"
            aria-expanded={quickOpen}
            aria-haspopup="menu"
            className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground transition-[opacity,transform] hover:opacity-90 active:scale-[0.98]"
          >
            <Plus size={16} /> Novo
          </button>

          {quickOpen && (
            <div
              role="menu"
              className="absolute right-0 top-12 z-30 w-56 rounded-lg border border-border bg-card p-1.5 shadow-lg"
              data-testid="dashboard-new-menu"
            >
              {quickActions.map(({ label, icon: Icon, to }) => (
                <button
                  key={label}
                  type="button"
                  role="menuitem"
                  data-testid={`dashboard-new-${to.split("/").pop()}`}
                  onClick={() => {
                    setQuickOpen(false);
                    navigate(to);
                  }}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <Icon size={15} />
                  <span className="flex-1">{label}</span>
                  <ChevronRight size={13} />
                </button>
              ))}
            </div>
          )}
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="executive-kpis">
        <KPI label="Faturamento" value={brl(k.faturamento)} icon={TrendingUp} helper="Receita realizada" />
        <KPI label="Lucro" value={brl(k.lucro)} icon={CircleDollarSign} tone="text-emerald-600 dark:text-emerald-400" helper={`${margin}% de margem`} />
        <KPI label="A receber" value={brl(k.a_receber)} icon={Wallet} helper="Valores pendentes" />
        <KPI label="Pipeline" value={brl(k.pipeline_valor)} icon={Users} tone="text-primary" helper={`${k.leads} leads ativos`} />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="rounded-xl border border-border/70 bg-card p-5 sm:p-6">
          <SectionTitle
            eyebrow="Financeiro"
            title="Receitas x despesas"
            description="Evolução dos últimos 6 meses"
            action={<span className="text-[11px] text-muted-foreground">Valores em R$</span>}
          />
          <div className="mt-6 h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.cashflow} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="gRevenue" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.2} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 5" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="mes" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip content={<ChartTooltip />} cursor={{ stroke: "hsl(var(--border))" }} />
                <Area type="monotone" dataKey="receita" stroke="hsl(var(--primary))" fill="url(#gRevenue)" strokeWidth={2.5} name="Receita" />
                <Area type="monotone" dataKey="despesa" stroke="hsl(var(--destructive))" fill="transparent" strokeWidth={2} name="Despesa" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-2 flex items-center gap-5 text-[11px] text-muted-foreground">
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-primary" /> Receita</span>
            <span className="inline-flex items-center gap-2"><span className="h-2 w-2 rounded-full bg-destructive" /> Despesa</span>
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-5 sm:p-6">
          <SectionTitle eyebrow="Comercial" title="Pipeline por etapa" description="Valor potencial das oportunidades" />
          <div className="mt-6 h-[290px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.pipeline} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="2 5" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="stage" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip content={<ChartTooltip />} cursor={{ fill: "hsl(var(--secondary))" }} />
                <Bar dataKey="total" radius={[5, 5, 2, 2]} name="Valor" barSize={28}>
                  {d.pipeline.map((_, i) => (
                    <Cell key={i} fill={i === d.pipeline.length - 1 ? "hsl(var(--foreground))" : "hsl(var(--primary))"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-[1.35fr_0.65fr]">
        <div className="rounded-xl border border-border/70 bg-card" data-testid="active-projects-card">
          <div className="flex items-center justify-between border-b border-border/70 px-5 py-4 sm:px-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Operação</p>
              <p className="mt-1 font-display text-sm font-semibold tracking-tight">Projetos em andamento</p>
            </div>
            <button
              type="button"
              onClick={() => navigate("/app/projetos")}
              data-testid="dashboard-view-projects"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary"
            >
              Ver projetos <ChevronRight size={13} />
            </button>
          </div>

          {activeProjects.length > 0 ? (
            <div className="divide-y divide-border/60">
              {activeProjects.map((project) => {
                const progress = projectProgress(project);
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => navigate("/app/projetos")}
                    className="grid w-full gap-3 px-5 py-4 text-left transition-colors hover:bg-secondary/40 sm:grid-cols-[minmax(0,1fr)_180px_105px] sm:items-center sm:px-6"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium">{project.name}</p>
                      <p className="mt-1 truncate text-[11px] text-muted-foreground">{project.client}</p>
                    </div>
                    <div>
                      <div className="mb-1.5 flex items-center justify-between text-[10px] text-muted-foreground">
                        <span>Progresso estimado</span>
                        <span className="font-mono">{progress}%</span>
                      </div>
                      <div className="h-1.5 overflow-hidden rounded-full bg-secondary">
                        <div className="h-full rounded-full bg-primary transition-[width] duration-500" style={{ width: `${progress}%` }} />
                      </div>
                    </div>
                    <span className="w-fit rounded-full bg-secondary px-2 py-1 text-[10px] font-medium text-muted-foreground">
                      {statusLabel[project.status] || project.status}
                    </span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="px-6 py-10 text-center">
              <FolderKanban size={21} className="mx-auto text-muted-foreground" />
              <p className="mt-3 text-xs font-medium">Nenhum projeto em andamento</p>
              <p className="mt-1 text-[11px] text-muted-foreground">Novos projetos aparecerão aqui automaticamente.</p>
            </div>
          )}
        </div>

        <div className="rounded-xl border border-border/70 bg-card" data-testid="overdue-tasks">
          <div className="flex items-center justify-between border-b border-border/70 px-5 py-4 sm:px-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-destructive">Atenção</p>
              <p className="mt-1 font-display text-sm font-semibold tracking-tight">Tarefas atrasadas</p>
            </div>
            <span className="rounded-full bg-destructive/10 px-2 py-1 font-mono text-[10px] font-semibold text-destructive">{d.overdue_tasks.length}</span>
          </div>
          {d.overdue_tasks.length > 0 ? (
            <ul className="divide-y divide-border/60">
              {d.overdue_tasks.slice(0, 5).map((task) => (
                <li key={task.id}>
                  <button
                    type="button"
                    onClick={() => navigate("/app/tarefas")}
                    className="flex w-full items-center gap-3 px-5 py-3.5 text-left transition-colors hover:bg-secondary/40 sm:px-6"
                  >
                    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                      <AlertTriangle size={13} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-medium">{task.title}</p>
                      <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">Prazo: {task.due_date}</p>
                    </div>
                    <ChevronRight size={13} className="shrink-0 text-muted-foreground" />
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <div className="flex min-h-[180px] items-center justify-center px-6 text-center">
              <div>
                <CheckSquare size={22} className="mx-auto text-emerald-500" />
                <p className="mt-3 text-xs font-medium">Tudo em dia</p>
                <p className="mt-1 text-[11px] text-muted-foreground">Nenhuma tarefa atrasada.</p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={() => navigate("/app/tarefas")}
            data-testid="dashboard-view-tasks"
            className="flex w-full items-center justify-between border-t border-border/70 px-5 py-3 text-[11px] font-medium text-muted-foreground transition-colors hover:text-primary sm:px-6"
          >
            Ver todas as tarefas <ChevronRight size={13} />
          </button>
        </div>
      </section>

      <section className="rounded-xl border border-border/70 bg-card">
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-4 sm:px-6">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Resultado</p>
            <p className="mt-1 font-display text-sm font-semibold tracking-tight">Rentabilidade por projeto</p>
          </div>
          <Percent size={16} className="text-muted-foreground" />
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-sm" data-testid="profitability-table">
            <thead>
              <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                <th className="px-5 py-3 font-medium sm:px-6">Projeto</th>
                <th className="px-5 py-3 font-medium">Cliente</th>
                <th className="px-5 py-3 text-right font-medium">Venda</th>
                <th className="px-5 py-3 text-right font-medium">Custo</th>
                <th className="px-5 py-3 text-right font-medium">Lucro</th>
                <th className="px-5 py-3 text-right font-medium">Margem</th>
              </tr>
            </thead>
            <tbody>
              {d.profitability.map((project) => (
                <tr key={project.id} className="border-b border-border/60 last:border-0 transition-colors hover:bg-secondary/40">
                  <td className="max-w-[240px] truncate px-5 py-3.5 font-medium sm:px-6">{project.name}</td>
                  <td className="max-w-[200px] truncate px-5 py-3.5 text-muted-foreground">{project.client}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-[11px]">{brl(project.venda)}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-[11px] text-muted-foreground">{brl(project.custo)}</td>
                  <td className={`px-5 py-3.5 text-right font-mono text-[11px] font-semibold ${project.lucro >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                    {brl(project.lucro)}
                  </td>
                  <td className="px-5 py-3.5 text-right font-mono text-[11px]">{project.margem}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <SectionTitle
          eyebrow="Indicadores"
          title="Pulso da operação"
          description="Indicadores secundários para leitura rápida, sem competir com os números principais."
        />
        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <MiniKPI label="Despesas" value={brl(k.despesas)} icon={TrendingDown} tone="text-destructive" />
          <MiniKPI label="A pagar" value={brl(k.a_pagar)} icon={Wallet} />
          <MiniKPI label="Inadimplência" value={brl(k.inadimplencia)} icon={AlertTriangle} tone="text-amber-600 dark:text-amber-400" />
          <MiniKPI label="Vendas" value={k.vendas} icon={TrendingUp} tone="text-emerald-600 dark:text-emerald-400" />
          <MiniKPI label="Projetos ativos" value={k.projetos_ativos} icon={FolderKanban} />
          <MiniKPI label="Tarefas abertas" value={k.tarefas_abertas} icon={CheckSquare} />
          <MiniKPI label="Tarefas atrasadas" value={k.tarefas_atrasadas} icon={AlertTriangle} tone="text-destructive" />
          <MiniKPI label="Leads" value={k.leads} icon={Users} />
        </div>
      </section>
    </div>
  );
}
