import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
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
  CalendarDays,
  Clock3,
  BarChart3,
  UserCheck,
  Building2,
  Banknote,
} from "lucide-react";
import { http, brl, requestError } from "@/lib/api";
import { useAuth } from "@/context/AuthContext";
import { calendarMonth } from "@/lib/calendar-month";
import "./dashboard-cockpit.css";
import { DashboardLauncher } from "@/features/dashboard-workspace/DashboardWorkspace";
import { dashboardTilt, useDashboardAnimations } from "@/features/dashboard-workspace/motion";

const PIPELINE_STAGES = [
  { id: "lead", label: "Lead" },
  { id: "contato", label: "Contato" },
  { id: "oportunidade", label: "Oportunidade" },
  { id: "proposta", label: "Proposta" },
  { id: "venda", label: "Venda" },
];

const PROJECT_STATUS = {
  planejamento: "Planejamento",
  execucao: "Em execução",
  vistoria: "Vistoria",
  concluido: "Concluído",
};

const monthKey = (value) => {
  if (!value) return "";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

const dateOnly = (value) => String(value || "").slice(0, 10);
const todayKey = () => new Date().toISOString().slice(0, 10);
const daysAgo = (days) => {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return d.toISOString().slice(0, 10);
};
const daysAhead = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
};
const sum = (items, selector) => items.reduce((total, item) => total + Number(selector(item) || 0), 0);
const safeArray = (value) => Array.isArray(value) ? value : [];
const normalized = (value) => String(value || "").trim().toLowerCase();

function isPaid(item) {
  return ["pago", "paid", "recebido", "received"].includes(normalized(item?.status));
}

function isDoneTask(task) {
  return ["done", "concluido", "completed"].includes(normalized(task?.status));
}

function isClosedOpportunity(item) {
  return ["venda", "perdido"].includes(normalized(item?.stage));
}

function projectCosts(project) {
  return Number(project?.material_cost || 0) + Number(project?.labor_cost || 0) + Number(project?.expenses || 0);
}

function projectProfit(project) {
  return Number(project?.budget || 0) - projectCosts(project);
}

function projectMargin(project) {
  const budget = Number(project?.budget || 0);
  return budget > 0 ? (projectProfit(project) / budget) * 100 : 0;
}

function fmtDate(value) {
  if (!value) return "—";
  const date = new Date(`${String(value).slice(0, 10)}T12:00:00`);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleDateString("pt-BR");
}

function executiveProgress(project, tasks) {
  if (normalized(project?.status) === "concluido") return 100;
  const linked = tasks.filter((task) => task.project_id === project.id);
  if (linked.length) {
    const completed = linked.filter(isDoneTask).length;
    const calculated = Math.round((completed / linked.length) * 100);
    return Math.min(95, Math.max(5, calculated));
  }
  return ({ planejamento: 15, execucao: 50, vistoria: 85 }[project?.status] || 10);
}

const KPI = ({ label, value, icon: Icon, helper, tone = "", onClick }) => (
  <button
    type="button"
    onClick={onClick}
    {...dashboardTilt}
    className="dashboard-tilt dashboard-cockpit-metric group min-w-0 rounded-xl border border-border/70 bg-card p-4 text-left transition-[transform,box-shadow,border-color] duration-200 hover:border-primary/25 hover:shadow-sm"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        <p className={`mt-2 break-words font-display text-2xl font-bold tabular-nums tracking-tight ${tone || "text-foreground"}`}>{value}</p>
        {helper && <p className="mt-2 text-[11px] leading-relaxed text-muted-foreground">{helper}</p>}
      </div>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-background text-muted-foreground transition-colors group-hover:border-primary/25 group-hover:text-primary">
        <Icon size={15} />
      </span>
    </div>
  </button>
);

const Stat = ({ label, value, helper, tone = "" }) => (
  <div className="rounded-lg border border-border/60 bg-background/50 px-3.5 py-3">
    <p className="text-[10px] font-semibold uppercase tracking-[.08em] text-muted-foreground">{label}</p>
    <p className={`mt-1 font-display text-lg font-bold ${tone}`}>{value}</p>
    {helper && <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{helper}</p>}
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

const AttentionRow = ({ tone = "p1", title, value, helper, onClick }) => {
  const toneCls = tone === "p0"
    ? "bg-destructive/10 text-destructive"
    : tone === "p2"
      ? "bg-primary/10 text-primary"
      : "bg-amber-500/10 text-amber-600 dark:text-amber-400";
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-3 border-b border-border/60 px-4 py-3 text-left last:border-0 hover:bg-secondary/35">
      <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-md ${toneCls}`}><AlertTriangle size={14} /></span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-semibold">{title}</p>
        <p className="mt-0.5 truncate text-[10px] text-muted-foreground">{helper}</p>
      </div>
      <span className="font-mono text-sm font-bold">{value}</span>
      <ChevronRight size={13} className="text-muted-foreground" />
    </button>
  );
};

const OperationsDashboard = lazy(() => import("@/features/operations-dashboard/OperationsDashboard"));
export default function Dashboard() {
  const { user } = useAuth();
  const { search } = useLocation();
  const eligible = ["marketing", "agencias"].includes(user?.tenant?.niche_code);
  const management = new URLSearchParams(search).get("painel") === "gestao";
  if (eligible && !management) return <Suspense fallback={<p role="status">Carregando Central de Operações…</p>}><OperationsDashboard key={user?.tenant_id || user?.tenant?.id}/></Suspense>;
  return <>{eligible && <Link className="mb-3 inline-flex text-sm text-primary" to="/app">Voltar à Central de Operações</Link>}<LegacyDashboard key={user?.tenant_id || user?.tenant?.id}/></>;
}
function LegacyDashboard() {
  const animateCharts = useDashboardAnimations();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [quickOpen, setQuickOpen] = useState(false);
  const { user } = useAuth();
  const navigate = useNavigate();

  const load = async () => {
    setError("");
    try {
      const summary = await http.get("/dashboard").catch(() => null);
      const permissions = summary?.data?.permissions || {};
      const excludedSources = [permissions.projects === false ? "projetos" : null, permissions.tasks === false ? "tarefas" : null].filter(Boolean);
      const sourceNames = ["dashboard", "financeiro", "projetos", "tarefas", "oportunidades", "leads", "propostas", "clientes", "equipe", "assinatura"];
      const requests = await Promise.allSettled([
        summary ? Promise.resolve(summary) : http.get("/dashboard"),
        http.get("/finance"),
        permissions.projects === false ? Promise.resolve({ data: [] }) : http.get("/projects"),
        permissions.tasks === false ? Promise.resolve({ data: [] }) : http.get("/tasks"),
        http.get("/opportunities"),
        http.get("/leads"),
        http.get("/commercial/proposals"),
        http.get("/clients"),
        http.get("/team"),
        http.get("/billing/status"),
      ]);
      const failedSources = requests.flatMap((item, index) => item.status === "rejected" ? [sourceNames[index]] : []);

      const pick = (index, fallback) => requests[index].status === "fulfilled" ? requests[index].value.data : fallback;
      const dashboard = pick(0, {});
      const finance = safeArray(pick(1, []));
      const projects = safeArray(pick(2, []));
      const tasks = safeArray(pick(3, []));
      const opportunities = safeArray(pick(4, []));
      const leads = safeArray(pick(5, []));
      const proposals = safeArray(pick(6, []));
      const clients = safeArray(pick(7, []));
      const team = pick(8, {});
      const billing = pick(9, {});

      const useful = [finance, projects, tasks, opportunities, leads, proposals, clients].some((items) => items.length)
        || Object.keys(dashboard || {}).length;
      if (!useful) {
        const rejected = requests.find((item) => item.status === "rejected");
        throw rejected?.reason || new Error("Dashboard sem dados disponíveis.");
      }

      setData({ dashboard, finance, projects, tasks, opportunities, leads, proposals, clients, team, billing, failedSources, excludedSources });
    } catch (err) {
      setError(requestError(err, "Não foi possível carregar o Dashboard executivo."));
    }
  };

  useEffect(() => {
    load();
  }, []);

  const metrics = useMemo(() => {
    if (!data) return null;
    const { dashboard, finance, projects, tasks, opportunities, leads, proposals, clients, team, billing } = data;
    const today = todayKey();
    const month = today.slice(0, 7);
    const staleLeadDate = daysAgo(7);
    const inactiveClientDate = daysAgo(30);
    const forecastEnd = daysAhead(30);

    const receivables = finance.filter((item) => normalized(item.kind) === "receber");
    const payables = finance.filter((item) => normalized(item.kind) === "pagar");
    const paidReceivables = receivables.filter(isPaid);
    const paidPayables = payables.filter(isPaid);
    const openReceivables = receivables.filter((item) => !isPaid(item));
    const openPayables = payables.filter((item) => !isPaid(item));
    const overdueReceivables = openReceivables.filter((item) => dateOnly(item.due_date) && dateOnly(item.due_date) < today);
    const monthExpenses = payables.filter((item) => dateOnly(item.due_date).startsWith(month));
    const forecastReceivables = openReceivables.filter((item) => {
      const due = dateOnly(item.due_date);
      return due && due >= today && due <= forecastEnd;
    });

    const faturamento = sum(paidReceivables, (item) => item.amount);
    const paidExpenses = sum(paidPayables, (item) => item.amount);
    const lucroReal = faturamento - paidExpenses;
    const aReceber = sum(openReceivables, (item) => item.amount);
    const aPagar = sum(openPayables, (item) => item.amount);
    const inadimplencia = sum(overdueReceivables, (item) => item.amount);
    const despesasMes = sum(monthExpenses, (item) => item.amount);
    const caixa = faturamento - paidExpenses;
    const pipelineOpen = opportunities.filter((item) => !isClosedOpportunity(item));
    const pipeline = sum(pipelineOpen, (item) => item.value);
    const previsao = sum(forecastReceivables, (item) => item.amount);
    const recurringMonthly = sum(
      finance.filter((item) => dateOnly(item.due_date).startsWith(month) && /(mensal|recorr)/i.test(`${item.category || ""} ${item.description || ""}`)),
      (item) => item.kind === "receber" ? item.amount : 0,
    );

    const lateProjects = projects.filter((project) => normalized(project.status) !== "concluido" && dateOnly(project.end_date) && dateOnly(project.end_date) < today);
    const overdueTasks = tasks.filter((task) => !isDoneTask(task) && dateOnly(task.due_date) && dateOnly(task.due_date) < today);
    const pendingProposals = proposals.filter((proposal) => {
      const status = normalized(proposal.status);
      return !["approved", "signed", "rejected", "cancelled", "canceled"].includes(status)
        && dateOnly(proposal.created_at)
        && dateOnly(proposal.created_at) <= daysAgo(3);
    });
    const staleLeads = leads.filter((lead) => ["novo", "contato"].includes(normalized(lead.status)) && dateOnly(lead.created_at) && dateOnly(lead.created_at) <= staleLeadDate);

    const sub = billing?.subscription || null;
    const subExpiry = dateOnly(sub?.current_period_end);
    const expiringContracts = subExpiry && ["active", "trial"].includes(normalized(sub?.status)) && subExpiry >= today && subExpiry <= forecastEnd ? 1 : 0;

    const pipelineData = PIPELINE_STAGES.map((stage) => {
      const rows = opportunities.filter((item) => normalized(item.stage) === stage.id);
      return { stage: stage.label, total: sum(rows, (item) => item.value), count: rows.length };
    });
    const won = opportunities.filter((item) => normalized(item.stage) === "venda");
    const lost = opportunities.filter((item) => normalized(item.stage) === "perdido");
    const conversionBase = opportunities.filter((item) => ["venda", "perdido"].includes(normalized(item.stage))).length;
    const conversion = conversionBase ? (won.length / conversionBase) * 100 : 0;
    const avgTicket = won.length ? sum(won, (item) => item.value) / won.length : 0;
    const closingForecast = sum(
      pipelineOpen.filter((item) => {
        const date = dateOnly(item.expected_close);
        return date && date >= today && date <= forecastEnd;
      }),
      (item) => item.value,
    );
    const proposalApproved = proposals.filter((item) => normalized(item.status) === "approved").length;
    const proposalSigned = proposals.filter((item) => normalized(item.status) === "signed" || item.signed_at).length;
    const proposalLost = proposals.filter((item) => ["rejected", "cancelled", "canceled"].includes(normalized(item.status))).length;

    const sourcesMap = new Map();
    leads.forEach((lead) => {
      const source = String(lead.source || "Não informado").trim() || "Não informado";
      sourcesMap.set(source, (sourcesMap.get(source) || 0) + 1);
    });
    const leadSources = Array.from(sourcesMap.entries())
      .map(([source, count]) => ({ source, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5);

    const profitability = projects
      .map((project) => ({ ...project, custo: projectCosts(project), lucro: projectProfit(project), margem: projectMargin(project) }))
      .sort((a, b) => b.lucro - a.lucro);

    const cashflow = Array.from({ length: 6 }).map((_, index) => {
      const d = calendarMonth(new Date(), index - 5);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return {
        mes: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
        receita: sum(receivables.filter((item) => monthKey(item.due_date || item.created_at) === key), (item) => item.amount),
        despesa: sum(payables.filter((item) => monthKey(item.due_date || item.created_at) === key), (item) => item.amount),
      };
    });
    const projectedCashflow = Array.from({ length: 3 }).map((_, index) => {
      const d = calendarMonth(new Date(), index);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      return {
        mes: d.toLocaleDateString("pt-BR", { month: "short" }).replace(".", ""),
        receber: sum(openReceivables.filter((item) => monthKey(item.due_date) === key), (item) => item.amount),
        pagar: sum(openPayables.filter((item) => monthKey(item.due_date) === key), (item) => item.amount),
      };
    });

    const operations = projects
      .filter((project) => normalized(project.status) !== "concluido")
      .map((project) => {
        const linkedTasks = tasks.filter((task) => task.project_id === project.id);
        const assignees = [...new Set(linkedTasks.map((task) => task.assignee).filter(Boolean))];
        const doneHours = sum(linkedTasks.filter(isDoneTask), (task) => task.hours);
        const openHours = sum(linkedTasks.filter((task) => !isDoneTask(task)), (task) => task.hours);
        return {
          ...project,
          progress: executiveProgress(project, tasks),
          assignees,
          doneHours,
          openHours,
          cost: projectCosts(project),
          profit: projectProfit(project),
          margin: projectMargin(project),
          late: dateOnly(project.end_date) && dateOnly(project.end_date) < today,
        };
      })
      .sort((a, b) => Number(b.late) - Number(a.late) || dateOnly(a.end_date).localeCompare(dateOnly(b.end_date)));

    const newClients = clients.filter((client) => dateOnly(client.created_at).startsWith(month)).length;
    const recurringClients = clients.filter((client) => /(recorrente|mensalista|assinatura)/i.test(JSON.stringify(client.tags || []))).length;
    const delinquentNames = new Set(overdueReceivables.map((item) => normalized(item.client)).filter(Boolean));
    const delinquentClients = clients.filter((client) => delinquentNames.has(normalized(client.name))).length;

    const recentOpportunityClients = new Set(
      opportunities.filter((item) => dateOnly(item.created_at) >= inactiveClientDate).flatMap((item) => [item.client_id, normalized(item.client)]).filter(Boolean),
    );
    const recentProposalClients = new Set(
      proposals.filter((item) => dateOnly(item.created_at) >= inactiveClientDate).flatMap((item) => [item.client_id, normalized(item.client_name)]).filter(Boolean),
    );
    const inactiveClients = clients.filter((client) => {
      if (!dateOnly(client.created_at) || dateOnly(client.created_at) > inactiveClientDate) return false;
      return !recentOpportunityClients.has(client.id)
        && !recentOpportunityClients.has(normalized(client.name))
        && !recentProposalClients.has(client.id)
        && !recentProposalClients.has(normalized(client.name));
    }).length;

    const openOpportunityKeys = new Set(pipelineOpen.flatMap((item) => [item.client_id, normalized(item.client)]).filter(Boolean));
    const concludedProjectClients = new Set(projects.filter((project) => normalized(project.status) === "concluido").map((project) => normalized(project.client)).filter(Boolean));
    const upsellClients = clients.filter((client) => concludedProjectClients.has(normalized(client.name))
      && !openOpportunityKeys.has(client.id)
      && !openOpportunityKeys.has(normalized(client.name))).length;

    const assigneeMap = new Map();
    tasks.forEach((task) => {
      const name = String(task.assignee || "").trim();
      if (!name) return;
      const current = assigneeMap.get(name) || { name, total: 0, done: 0, overdue: 0, openHours: 0 };
      current.total += 1;
      if (isDoneTask(task)) current.done += 1;
      else {
        current.openHours += Number(task.hours || 0);
        if (dateOnly(task.due_date) && dateOnly(task.due_date) < today) current.overdue += 1;
      }
      assigneeMap.set(name, current);
    });
    const teamStats = Array.from(assigneeMap.values()).map((row) => ({
      ...row,
      productivity: row.total ? Math.round((row.done / row.total) * 100) : 0,
    })).sort((a, b) => b.openHours - a.openHours || b.overdue - a.overdue);
    const teamMembers = safeArray(team?.members);
    const activeTeam = teamMembers.length ? teamMembers.filter((member) => member.is_active).length : teamStats.length;

    const negativeMarginProjects = profitability.filter((project) => Number(project.margem) < 0).length;
    const alerts = [];
    if (inadimplencia > 0) alerts.push({ level: "P0", title: "Inadimplência financeira", detail: `${brl(inadimplencia)} vencidos em contas a receber`, to: "/app/financeiro" });
    if (lateProjects.length) alerts.push({ level: "P0", title: "Projetos fora do prazo", detail: `${lateProjects.length} projeto(s) com prazo vencido`, to: "/app/projetos" });
    if (overdueTasks.length) alerts.push({ level: "P1", title: "Tarefas vencidas", detail: `${overdueTasks.length} tarefa(s) exigem ação`, to: "/app/tarefas" });
    if (pendingProposals.length) alerts.push({ level: "P1", title: "Propostas sem avanço", detail: `${pendingProposals.length} proposta(s) pendentes há mais de 3 dias`, to: "/app/propostas" });
    if (staleLeads.length) alerts.push({ level: "P1", title: "Leads sem retorno", detail: `${staleLeads.length} lead(s) em novo/contato há mais de 7 dias`, to: "/app/crm" });
    if (expiringContracts) alerts.push({ level: "P2", title: "Contrato / assinatura próxima do ciclo", detail: `Próximo ciclo em ${fmtDate(subExpiry)}`, to: "/app/planos" });
    if (negativeMarginProjects) alerts.push({ level: "P2", title: "Rentabilidade negativa", detail: `${negativeMarginProjects} projeto(s) com margem abaixo de zero`, to: "/app/projetos" });

    return {
      dashboard,
      faturamento,
      lucroReal,
      aReceber,
      despesasMes,
      caixa,
      pipeline,
      inadimplencia,
      previsao,
      aPagar,
      recurringMonthly,
      overdueReceivables,
      lateProjects,
      overdueTasks,
      pendingProposals,
      staleLeads,
      expiringContracts,
      pipelineData,
      conversion,
      avgTicket,
      closingForecast,
      won,
      lost,
      proposalApproved,
      proposalSigned,
      proposalLost,
      proposalsTotal: proposals.length,
      leadSources,
      profitability,
      cashflow,
      projectedCashflow,
      operations,
      clientsTotal: clients.length,
      newClients,
      recurringClients,
      delinquentClients,
      inactiveClients,
      upsellClients,
      activeTeam,
      teamStats,
      tasksOpen: tasks.filter((task) => !isDoneTask(task)).length,
      tasksDone: tasks.filter(isDoneTask).length,
      alerts,
    };
  }, [data]);

  if (error && !data) {
    return (
      <div className="mx-auto flex min-h-[55vh] max-w-[1500px] items-center justify-center">
        <div className="w-full max-w-md rounded-xl border border-border bg-card p-6">
          <AlertTriangle size={20} className="text-destructive" />
          <h1 className="mt-4 font-display text-xl font-semibold">Dashboard indisponível</h1>
          <p className="mt-2 text-sm text-muted-foreground">{error}</p>
          <button type="button" onClick={load} className="mt-5 inline-flex items-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground">
            <RefreshCw size={14} /> Tentar novamente
          </button>
        </div>
      </div>
    );
  }

  if (!metrics) {
    return (
      <div className="mx-auto max-w-[1500px] space-y-5">
        <div className="h-20 animate-pulse rounded-xl bg-secondary" />
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {Array.from({ length: 8 }).map((_, index) => <div key={index} className="h-28 animate-pulse rounded-xl bg-secondary" />)}
        </div>
        <div className="h-80 animate-pulse rounded-xl bg-secondary" />
      </div>
    );
  }

  const quickActions = [
    { label: "Nova oportunidade", icon: Target, to: "/app/crm" },
    { label: "Novo projeto", icon: FolderKanban, to: "/app/projetos" },
    { label: "Nova tarefa", icon: CheckSquare, to: "/app/tarefas" },
    { label: "Lançamento financeiro", icon: ReceiptText, to: "/app/financeiro" },
  ];

  return (
    <div data-testid="dashboard-page" className="dashboard-cockpit rise mx-auto max-w-[1600px] space-y-3">
      {data.excludedSources?.length > 0 && <p className="text-xs text-muted-foreground">Módulos não habilitados para este acesso: {data.excludedSources.join(", ")}. Indicadores dessas áreas não se aplicam à empresa ativa.</p>}
      {data.failedSources?.length > 0 && <div className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-4 text-sm"><div className="flex items-start gap-3"><AlertTriangle size={17} className="mt-0.5 shrink-0 text-amber-500"/><div><p className="font-semibold text-amber-500">Dashboard com dados parciais</p><p className="mt-1 text-xs text-muted-foreground">Falha ao carregar: {data.failedSources.join(", ")}. Valores dependentes dessas fontes podem aparecer como zero e não devem ser tratados como confirmados.</p></div></div></div>}

      <header className="dashboard-cockpit-header">
        <div>
          <h1 className="font-display text-lg font-semibold">Visão de gestão</h1>
          <p className="text-xs text-muted-foreground">{user?.tenant_name || "Empresa ativa"}</p>
        </div>
        <button type="button" className="text-left" onClick={() => navigate("/app/financeiro")}>
          <span className="block text-xs text-muted-foreground">Faturamento realizado</span>
          <strong className="text-lg tabular-nums">{brl(metrics.faturamento)}</strong>
        </button>
        <div className="relative flex items-center gap-2">
          <button type="button" onClick={load} className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-[11px] text-muted-foreground">
            <Activity size={13} className="text-emerald-500" /> Atualizar dados
          </button>
          <button type="button" onClick={() => setQuickOpen((value) => !value)} className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-semibold text-primary-foreground">
            <Plus size={16} /> Novo
          </button>
          {quickOpen && (
            <div className="absolute right-0 top-12 z-30 w-56 rounded-lg border border-border bg-card p-1.5 shadow-lg">
              {quickActions.map(({ label, icon: Icon, to }) => (
                <button key={label} type="button" onClick={() => { setQuickOpen(false); navigate(to); }} className="flex w-full items-center gap-3 rounded-md px-3 py-2.5 text-left text-xs text-muted-foreground hover:bg-secondary hover:text-foreground">
                  <Icon size={15} /><span className="flex-1">{label}</span><ChevronRight size={13} />
                </button>
              ))}
            </div>
          )}
        </div>
      </header>
      <section className="dashboard-cockpit-metrics" aria-label="Indicadores financeiros">
        <KPI label="Resultado realizado" value={brl(metrics.lucroReal)} icon={CircleDollarSign} helper="Receitas pagas menos despesas pagas" tone={metrics.lucroReal < 0 ? "text-destructive" : "text-emerald-600 dark:text-emerald-400"} onClick={() => navigate("/app/financeiro")} />
        <KPI label="A receber" value={brl(metrics.aReceber)} icon={Wallet} helper="Contas ainda não liquidadas" onClick={() => navigate("/app/financeiro")} />
        <KPI label="Despesas do mês" value={brl(metrics.despesasMes)} icon={TrendingDown} helper="Contas a pagar com vencimento no mês" onClick={() => navigate("/app/financeiro")} />
        <KPI label="Saldo realizado" value={brl(metrics.caixa)} icon={Banknote} helper="Entradas pagas menos saídas pagas; não é saldo bancário conciliado" tone={metrics.caixa < 0 ? "text-destructive" : ""} onClick={() => navigate("/app/financeiro")} />
      </section>
      <div className="dashboard-cockpit-overview">
          <section className="archive-card"><header className="archive-card-header"><SectionTitle eyebrow="Financeiro" title="Receitas x despesas" description="Evolução dos últimos 6 meses." action={<span className="text-[11px] text-muted-foreground">Valores em R$</span>} /></header><div className="archive-card-body"><div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={metrics.cashflow} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="dashboard-revenue-fill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="var(--dashboard-revenue)" stopOpacity={0.32} />
                    <stop offset="100%" stopColor="var(--dashboard-revenue)" stopOpacity={0.03} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 5" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="mes" tick={{ fontSize: 10 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip content={<ChartTooltip />} />
                <Area isAnimationActive={animateCharts} animationDuration={520} type="monotone" dataKey="receita" stroke="var(--dashboard-revenue)" fill="url(#dashboard-revenue-fill)" strokeWidth={2.5} name="Receita" />
                <Area isAnimationActive={animateCharts} animationDuration={520} type="monotone" dataKey="despesa" stroke="var(--dashboard-expenses)" fill="transparent" strokeWidth={2} name="Despesa" />
              </AreaChart>
            </ResponsiveContainer>
          </div></div></section>
          <div className="overflow-hidden rounded-xl border border-border/70 bg-card">
          <div className="border-b border-border/70 px-5 py-4">
            <SectionTitle title="Pendências operacionais" />
          </div>
          <div className="grid">
            <AttentionRow tone="p1" title="Propostas sem avanço" value={metrics.pendingProposals.length} helper="Pendentes há mais de 3 dias" onClick={() => navigate("/app/propostas")} />
            <AttentionRow tone="p0" title="Clientes com pagamento atrasado" value={metrics.overdueReceivables.length} helper={brl(metrics.inadimplencia)} onClick={() => navigate("/app/financeiro")} />
            <AttentionRow tone="p0" title="Projetos atrasados" value={metrics.lateProjects.length} helper="Prazo final vencido" onClick={() => navigate("/app/projetos")} />
            <AttentionRow tone="p1" title="Tarefas vencidas" value={metrics.overdueTasks.length} helper="Demandas abertas fora do prazo" onClick={() => navigate("/app/tarefas")} />
            <AttentionRow tone="p2" title="Assinatura SaaS" value={metrics.expiringContracts} helper="Ciclo previsto nos próximos 30 dias" onClick={() => navigate("/app/planos")} />
            <AttentionRow tone="p1" title="Leads sem retorno" value={metrics.staleLeads.length} helper="Novo/contato há mais de 7 dias" onClick={() => navigate("/app/crm")} />
          </div>
        </div>
      </div>
      <DashboardLauncher />
          <div className="archive-sales-detail">
            <section className="rounded-xl border border-border/70 bg-card">
        <div className="flex items-center justify-between border-b border-border/70 px-5 py-4 sm:px-6">
          <div><p className="text-[10px] font-semibold uppercase tracking-[.14em] text-primary">Operação</p><p className="mt-1 font-display text-sm font-semibold">Projetos em andamento</p><p className="mt-1 text-[10px] text-muted-foreground">Execução, responsáveis, prazo, horas estimadas concluídas, custo e rentabilidade.</p></div>
          <button type="button" onClick={() => navigate("/app/projetos")} className="text-[11px] font-medium text-muted-foreground hover:text-primary">Ver projetos →</button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[1050px] text-sm">
            <thead><tr className="border-b border-border/60 bg-secondary/25 text-left text-[10px] uppercase tracking-[.06em] text-muted-foreground"><th className="px-5 py-3">Projeto</th><th className="px-5 py-3">Execução</th><th className="px-5 py-3">Responsáveis</th><th className="px-5 py-3">Prazo</th><th className="px-5 py-3 text-right">Horas</th><th className="px-5 py-3 text-right">Custo</th><th className="px-5 py-3 text-right">Rentabilidade</th></tr></thead>
            <tbody>
              {metrics.operations.slice(0, 7).map((project) => <tr key={project.id} className="border-b border-border/60 last:border-0"><td className="px-5 py-3.5"><p className="font-medium">{project.name}</p><p className="mt-0.5 text-[10px] text-muted-foreground">{project.client}</p></td><td className="px-5 py-3.5"><div className="flex items-center gap-3"><div className="h-1.5 w-24 overflow-hidden rounded-full bg-secondary"><div className="h-full bg-primary" style={{ width: `${project.progress}%` }} /></div><span className="font-mono text-[10px]">{project.progress}%</span></div></td><td className="px-5 py-3.5 text-xs text-muted-foreground">{project.assignees.join(", ") || "Sem responsável"}</td><td className={`px-5 py-3.5 font-mono text-xs ${project.late ? "font-semibold text-destructive" : "text-muted-foreground"}`}>{fmtDate(project.end_date)}</td><td className="px-5 py-3.5 text-right font-mono text-xs">{project.doneHours.toFixed(1)}h / {project.openHours.toFixed(1)}h</td><td className="px-5 py-3.5 text-right font-mono text-xs">{brl(project.cost)}</td><td className={`px-5 py-3.5 text-right font-mono text-xs font-semibold ${project.margin < 0 ? "text-destructive" : "text-primary"}`}>{project.margin.toFixed(1)}%</td></tr>)}
              {!metrics.operations.length && <tr><td colSpan={7} className="px-5 py-10 text-center text-xs text-muted-foreground">Nenhum projeto em andamento.</td></tr>}
            </tbody>
          </table>
        </div>
      </section>
            <div className="rounded-xl border border-border/70 bg-card p-5 sm:p-6">
          <SectionTitle eyebrow="Aquisição" title="Origem dos leads" description="Fontes com maior volume cadastrado." />
          <div className="mt-5 space-y-3">
            {metrics.leadSources.map((row) => {
              const max = Math.max(1, ...metrics.leadSources.map((item) => item.count));
              return <div key={row.source}><div className="mb-1.5 flex items-center justify-between text-xs"><span className="font-medium">{row.source}</span><span className="font-mono text-muted-foreground">{row.count}</span></div><div className="h-2 overflow-hidden rounded-full bg-secondary"><div className="h-full rounded-full bg-primary" style={{ width: `${Math.max(5, (row.count / max) * 100)}%` }} /></div></div>;
            })}
            {!metrics.leadSources.length && <p className="py-10 text-center text-xs text-muted-foreground">Nenhuma origem de lead registrada.</p>}
          </div>
        </div>
          </div>
      <section className="grid gap-3 sm:grid-cols-3" aria-label="Indicadores complementares">
        <KPI label="Pipeline" value={brl(metrics.pipeline)} icon={Target} helper="Oportunidades ainda abertas" tone="text-primary" onClick={() => navigate("/app/crm")} />
        <KPI label="Inadimplência" value={brl(metrics.inadimplencia)} icon={AlertTriangle} helper="Recebíveis vencidos" tone={metrics.inadimplencia > 0 ? "text-destructive" : ""} onClick={() => navigate("/app/financeiro")} />
        <KPI label="Previsão 30d" value={brl(metrics.previsao)} icon={CalendarDays} helper="Recebimentos com vencimento em 30 dias" onClick={() => navigate("/app/financeiro")} />
      </section>
      <section className="grid gap-3 xl:grid-cols-2">
        <div className="rounded-xl border border-border/70 bg-card p-5 sm:p-6">
          <SectionTitle eyebrow="Fluxo projetado" title="Próximos 3 meses" description="Contas abertas por vencimento." />
          <div className="mt-5 space-y-4">
            {metrics.projectedCashflow.map((row) => {
              const net = row.receber - row.pagar;
              return <div key={row.mes} className="rounded-lg border border-border/60 bg-background/40 p-3"><div className="flex items-center justify-between"><span className="text-xs font-semibold uppercase">{row.mes}</span><span className={`font-mono text-sm font-bold ${net < 0 ? "text-destructive" : "text-primary"}`}>{brl(net)}</span></div><div className="mt-2 grid grid-cols-2 gap-2 text-[10px] text-muted-foreground"><span>Receber <strong className="ml-1 text-foreground">{brl(row.receber)}</strong></span><span className="text-right">Pagar <strong className="ml-1 text-foreground">{brl(row.pagar)}</strong></span></div></div>;
            })}
          </div>
          <div className="mt-5 border-t border-border pt-4">
            <p className="mb-3 text-[10px] font-semibold uppercase tracking-[.08em] text-muted-foreground">Rentabilidade por projeto</p>
            <div className="space-y-2">
              {metrics.profitability.slice(0, 4).map((project) => <button key={project.id} type="button" onClick={() => navigate("/app/projetos")} className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-secondary"><span className="truncate text-xs">{project.name}</span><span className={`font-mono text-xs font-semibold ${project.margem < 0 ? "text-destructive" : "text-primary"}`}>{project.margem.toFixed(1)}%</span></button>)}
            </div>
          </div>
        </div>
        <section className="archive-card"><header className="archive-card-header"><h2>Posição financeira</h2></header><div className="archive-card-body"><div className="mt-5 grid gap-3 sm:grid-cols-4">
            <Stat label="Recorrência identificada" value={brl(metrics.recurringMonthly)} helper="Lançamentos marcados por descrição/categoria; não representa MRR contratual" />
            <Stat label="A pagar" value={brl(metrics.aPagar)} helper="Obrigações em aberto" />
            <Stat label="A receber" value={brl(metrics.aReceber)} helper="Recebíveis em aberto" />
            <Stat label="Margem real" value={metrics.faturamento ? `${((metrics.lucroReal / metrics.faturamento) * 100).toFixed(1)}%` : "0.0%"} helper="Lucro real ÷ faturamento" />
          </div></div></section>
        <div className="rounded-xl border border-border/70 bg-card p-5 sm:p-6">
          <SectionTitle eyebrow="Comercial" title="Funil real por etapa" description="Volume e valor potencial das oportunidades." action={<button type="button" onClick={() => navigate("/app/crm")} className="text-[11px] font-medium text-muted-foreground hover:text-primary">Abrir CRM →</button>} />
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label="Conversão" value={`${metrics.conversion.toFixed(1)}%`} helper="Vendas ÷ negócios encerrados" />
            <Stat label="Ticket médio" value={brl(metrics.avgTicket)} helper="Média das oportunidades em venda" />
            <Stat label="Previsão fechamento" value={brl(metrics.closingForecast)} helper="Oportunidades previstas em 30 dias" />
            <Stat label="Propostas" value={metrics.proposalsTotal} helper={`${metrics.proposalApproved} aprovadas · ${metrics.proposalSigned} assinadas · ${metrics.proposalLost} perdidas`} />
          </div>
          <div className="mt-6 h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={metrics.pipelineData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="2 5" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="stage" tick={{ fontSize: 9 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 10 }} tickLine={false} axisLine={false} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip content={<ChartTooltip />} />
                <Bar activeBar={{ className: "atr-ops-bar-active", stroke: "hsl(var(--primary))", strokeWidth: 2 }} isAnimationActive={animateCharts} animationDuration={520} dataKey="total" radius={[5, 5, 2, 2]} name="Valor" barSize={30}>
                  {metrics.pipelineData.map((_, i) => <Cell key={i} fill={i === metrics.pipelineData.length - 1 ? "hsl(var(--foreground))" : "hsl(var(--primary))"} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div className="rounded-xl border border-border/70 bg-card p-5">
          <SectionTitle eyebrow="Alertas" title="Prioridade P0 / P1 / P2" description="Uma fila única para decisão." />
          <div className="mt-4 space-y-2">
            {metrics.alerts.slice(0, 7).map((alert, index) => (
              <button key={`${alert.level}-${index}`} type="button" onClick={() => navigate(alert.to)} className="flex w-full items-start gap-3 rounded-lg border border-border/60 bg-background/50 p-3 text-left hover:border-primary/25">
                <span className={`rounded px-2 py-1 font-mono text-[10px] font-bold ${alert.level === "P0" ? "bg-destructive/10 text-destructive" : alert.level === "P1" ? "bg-amber-500/10 text-amber-600 dark:text-amber-400" : "bg-primary/10 text-primary"}`}>{alert.level}</span>
                <div className="min-w-0 flex-1"><p className="text-xs font-semibold">{alert.title}</p><p className="mt-1 text-[10px] leading-4 text-muted-foreground">{alert.detail}</p></div>
                <ChevronRight size={13} className="mt-1 text-muted-foreground" />
              </button>
            ))}
            {!metrics.alerts.length && <div className="rounded-lg border border-dashed border-border p-8 text-center text-xs text-muted-foreground">Nenhum alerta crítico neste momento.</div>}
          </div>
        </div>
      </section>
      <section className="grid gap-3 xl:grid-cols-2">
        <div className="rounded-xl border border-border/70 bg-card p-5">
          <SectionTitle eyebrow="Clientes" title="Saúde da carteira" description="Atividade, recorrência, cobrança e oportunidades." action={<button type="button" onClick={() => navigate("/app/clientes")} className="text-[11px] text-muted-foreground hover:text-primary">Abrir clientes →</button>} />
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <Stat label="Ativos cadastrados" value={metrics.clientsTotal} />
            <Stat label="Novos no mês" value={metrics.newClients} />
            <Stat label="Recorrentes" value={metrics.recurringClients} helper="Tags recorrente/mensalista/assinatura" />
            <Stat label="Inadimplentes" value={metrics.delinquentClients} tone={metrics.delinquentClients ? "text-destructive" : ""} />
            <Stat label="Sem atividade 30d" value={metrics.inactiveClients} helper="Sem oportunidade/proposta recente" />
            <Stat label="Oportunidade de upsell" value={metrics.upsellClients} helper="Projeto concluído e sem oportunidade aberta" />
          </div>
        </div>

        <div className="rounded-xl border border-border/70 bg-card p-5">
          <SectionTitle eyebrow="Equipe" title="Produtividade e carga" description="Tarefas abertas, atrasos, conclusão e horas em aberto." action={<button type="button" onClick={() => navigate("/app/equipe")} className="text-[11px] text-muted-foreground hover:text-primary">Abrir equipe →</button>} />
          <div className="mt-5 grid gap-3 sm:grid-cols-3">
            <Stat label="Equipe ativa" value={metrics.activeTeam} />
            <Stat label="Tarefas abertas" value={metrics.tasksOpen} />
            <Stat label="Tarefas concluídas" value={metrics.tasksDone} />
          </div>
          <div className="mt-4 overflow-hidden rounded-lg border border-border/60">
            {metrics.teamStats.slice(0, 6).map((member) => <div key={member.name} className="grid grid-cols-[minmax(0,1fr)_70px_70px_80px] items-center gap-2 border-b border-border/60 px-3 py-2.5 text-xs last:border-0"><span className="truncate font-medium">{member.name}</span><span className="text-right font-mono text-muted-foreground">{member.productivity}%</span><span className={`text-right font-mono ${member.overdue ? "text-destructive" : "text-muted-foreground"}`}>{member.overdue} atr.</span><span className="text-right font-mono text-muted-foreground">{member.openHours.toFixed(1)}h</span></div>)}
            {!metrics.teamStats.length && <p className="p-8 text-center text-xs text-muted-foreground">Nenhuma tarefa com responsável atribuído.</p>}
          </div>
        </div>
      </section>
    </div>
  );
}

