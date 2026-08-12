import { useEffect, useMemo, useState } from "react";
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
  ArrowUpRight,
  ArrowDownRight,
  CircleDollarSign,
  Activity,
} from "lucide-react";
import { http, brl } from "@/lib/api";

const KPI = ({ label, value, icon: Icon, tone = "", helper }) => (
  <div
    data-testid={`kpi-${label.toLowerCase().replace(/[^a-z]/g, "-")}`}
    className="group rounded-xl border border-border/80 bg-card p-4 transition-[transform,box-shadow,border-color] duration-200 hover:-translate-y-0.5 hover:border-primary/20 hover:shadow-sm"
  >
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="truncate text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">{label}</p>
        <p className={`mt-2 font-display text-xl font-bold tracking-tight ${tone || "text-foreground"}`}>{value}</p>
      </div>
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-background text-muted-foreground transition-colors group-hover:border-primary/20 group-hover:text-primary">
        <Icon size={15} />
      </span>
    </div>
    {helper && <p className="mt-2 text-[11px] text-muted-foreground">{helper}</p>}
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

export default function Dashboard() {
  const [d, setD] = useState(null);

  useEffect(() => {
    http.get("/dashboard").then(({ data }) => setD(data));
  }, []);

  const margin = useMemo(() => {
    if (!d?.kpis?.faturamento) return 0;
    return ((d.kpis.lucro / d.kpis.faturamento) * 100).toFixed(1);
  }, [d]);

  if (!d) {
    return (
      <div className="space-y-5" data-testid="dashboard-loading">
        <div className="h-8 w-48 animate-pulse rounded-md bg-secondary" />
        <div className="h-4 w-80 animate-pulse rounded-md bg-secondary" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 8 }).map((_, i) => <div key={i} className="h-28 animate-pulse rounded-xl bg-secondary" />)}
        </div>
      </div>
    );
  }

  const k = d.kpis;

  return (
    <div data-testid="dashboard-page" className="rise mx-auto max-w-[1500px] space-y-8">
      <section className="flex flex-col gap-5 border-b border-border pb-7 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary">Visão executiva</p>
          <h1 className="mt-2 font-display text-3xl font-bold tracking-tight sm:text-4xl">Dashboard</h1>
          <p className="mt-2 max-w-2xl text-sm text-muted-foreground">
            Controle sua operação em uma única visão — do lead ao lucro.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-border bg-card px-3 py-2 text-xs text-muted-foreground">
          <Activity size={14} className="text-primary" />
          Operação em tempo real
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="executive-kpis">
        <KPI label="Faturamento" value={brl(k.faturamento)} icon={TrendingUp} tone="text-foreground" helper="Receita acumulada" />
        <KPI label="Lucro" value={brl(k.lucro)} icon={CircleDollarSign} tone="text-emerald-600 dark:text-emerald-400" helper={`${margin}% de margem sobre o faturamento`} />
        <KPI label="A receber" value={brl(k.a_receber)} icon={Wallet} helper="Valores pendentes" />
        <KPI label="Pipeline" value={brl(k.pipeline_valor)} icon={Users} tone="text-primary" helper={`${k.leads} leads ativos`} />
      </section>

      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4" data-testid="operational-kpis">
        <KPI label="Despesas" value={brl(k.despesas)} icon={TrendingDown} tone="text-destructive" />
        <KPI label="A pagar" value={brl(k.a_pagar)} icon={Wallet} />
        <KPI label="Inadimplência" value={brl(k.inadimplencia)} icon={AlertTriangle} tone="text-amber-600 dark:text-amber-400" />
        <KPI label="Vendas" value={k.vendas} icon={TrendingUp} tone="text-emerald-600 dark:text-emerald-400" />
        <KPI label="Projetos ativos" value={k.projetos_ativos} icon={FolderKanban} />
        <KPI label="Tarefas abertas" value={k.tarefas_abertas} icon={CheckSquare} />
        <KPI label="Tarefas atrasadas" value={k.tarefas_atrasadas} icon={AlertTriangle} tone="text-destructive" />
        <KPI label="Leads" value={k.leads} icon={Users} />
      </section>

      <section className="grid gap-5 xl:grid-cols-[1.55fr_1fr]">
        <div className="rounded-xl border border-border/80 bg-card p-5 sm:p-6">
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
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.22} />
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

        <div className="rounded-xl border border-border/80 bg-card p-5 sm:p-6">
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

      <section className="grid gap-5 lg:grid-cols-[1.4fr_0.6fr]">
        <div className="rounded-xl border border-border/80 bg-card">
          <div className="flex items-center justify-between border-b border-border px-5 py-4 sm:px-6">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-primary">Projetos</p>
              <p className="mt-1 font-display text-sm font-semibold tracking-tight">Rentabilidade por projeto</p>
            </div>
            <Percent size={16} className="text-muted-foreground" />
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm" data-testid="profitability-table">
              <thead>
                <tr className="border-b border-border text-left text-[10px] uppercase tracking-[0.08em] text-muted-foreground">
                  <th className="px-5 py-3 font-medium sm:px-6">Projeto</th>
                  <th className="px-5 py-3 font-medium">Cliente</th>
                  <th className="px-5 py-3 text-right font-medium">Venda</th>
                  <th className="hidden px-5 py-3 text-right font-medium md:table-cell">Custo</th>
                  <th className="px-5 py-3 text-right font-medium">Lucro</th>
                  <th className="px-5 py-3 text-right font-medium">Margem</th>
                </tr>
              </thead>
              <tbody>
                {d.profitability.map((p) => (
                  <tr key={p.id} className="border-b border-border/60 last:border-0 transition-colors hover:bg-secondary/50">
                    <td className="max-w-[220px] truncate px-5 py-3.5 font-medium sm:px-6">{p.name}</td>
                    <td className="max-w-[180px] truncate px-5 py-3.5 text-muted-foreground">{p.client}</td>
                    <td className="px-5 py-3.5 text-right font-mono text-[11px]">{brl(p.venda)}</td>
                    <td className="hidden px-5 py-3.5 text-right font-mono text-[11px] text-muted-foreground md:table-cell">{brl(p.custo)}</td>
                    <td className={`px-5 py-3.5 text-right font-mono text-[11px] font-semibold ${p.lucro >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                      {brl(p.lucro)}
                    </td>
                    <td className="px-5 py-3.5 text-right font-mono text-[11px]">{p.margem}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="rounded-xl border border-border/80 bg-card" data-testid="overdue-tasks">
          <div className="border-b border-border px-5 py-4 sm:px-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-destructive">Atenção</p>
                <p className="mt-1 font-display text-sm font-semibold tracking-tight">Tarefas atrasadas</p>
              </div>
              <span className="rounded-full bg-destructive/10 px-2 py-1 font-mono text-[10px] font-semibold text-destructive">{d.overdue_tasks.length}</span>
            </div>
          </div>
          {d.overdue_tasks.length > 0 ? (
            <ul className="divide-y divide-border/70">
              {d.overdue_tasks.slice(0, 5).map((t) => (
                <li key={t.id} className="flex items-center gap-3 px-5 py-3.5 sm:px-6">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-destructive/10 text-destructive">
                    <AlertTriangle size={13} />
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium">{t.title}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-muted-foreground">Prazo: {t.due_date}</p>
                  </div>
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
        </div>
      </section>

      <section className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-border/80 bg-card p-5">
          <div className="flex items-center gap-2 text-muted-foreground"><ArrowUpRight size={15} className="text-emerald-500" /><span className="text-[10px] font-semibold uppercase tracking-[0.12em]">Operação</span></div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight">{k.projetos_ativos}</p>
          <p className="mt-1 text-xs text-muted-foreground">projetos ativos agora</p>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-5">
          <div className="flex items-center gap-2 text-muted-foreground"><Users size={15} className="text-primary" /><span className="text-[10px] font-semibold uppercase tracking-[0.12em]">Comercial</span></div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight">{k.leads}</p>
          <p className="mt-1 text-xs text-muted-foreground">leads no pipeline</p>
        </div>
        <div className="rounded-xl border border-border/80 bg-card p-5">
          <div className="flex items-center gap-2 text-muted-foreground"><ArrowDownRight size={15} className="text-destructive" /><span className="text-[10px] font-semibold uppercase tracking-[0.12em]">Produtividade</span></div>
          <p className="mt-3 font-display text-2xl font-bold tracking-tight">{k.tarefas_abertas}</p>
          <p className="mt-1 text-xs text-muted-foreground">tarefas abertas na operação</p>
        </div>
      </section>
    </div>
  );
}
