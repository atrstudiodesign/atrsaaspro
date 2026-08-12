import { useEffect, useState } from "react";
import {
  ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell,
} from "recharts";
import { TrendingUp, TrendingDown, Wallet, AlertTriangle, Users, FolderKanban, CheckSquare, Percent } from "lucide-react";
import { http, brl } from "@/lib/api";

const KPI = ({ label, value, icon: Icon, tone = "" }) => (
  <div data-testid={`kpi-${label.toLowerCase().replace(/[^a-z]/g, "-")}`}
    className="rounded-lg border border-border bg-card p-4 transition-transform hover:-translate-y-0.5">
    <div className="flex items-center justify-between">
      <p className="text-xs text-muted-foreground">{label}</p>
      <Icon size={15} className={tone || "text-muted-foreground"} />
    </div>
    <p className={`mt-2 font-display text-xl font-bold tracking-tight ${tone}`}>{value}</p>
  </div>
);

export default function Dashboard() {
  const [d, setD] = useState(null);

  useEffect(() => {
    http.get("/dashboard").then(({ data }) => setD(data));
  }, []);

  if (!d) return <p className="text-sm text-muted-foreground">Carregando indicadores…</p>;
  const k = d.kpis;

  return (
    <div data-testid="dashboard-page" className="rise space-y-8">
      <div>
        <h1 className="font-display text-3xl font-bold tracking-tight">Dashboard</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Visão geral da operação — do lead ao lucro.</p>
      </div>

      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        <KPI label="Faturamento" value={brl(k.faturamento)} icon={TrendingUp} tone="text-emerald-600 dark:text-emerald-400" />
        <KPI label="Despesas" value={brl(k.despesas)} icon={TrendingDown} tone="text-destructive" />
        <KPI label="Lucro" value={brl(k.lucro)} icon={Percent} />
        <KPI label="A receber" value={brl(k.a_receber)} icon={Wallet} />
        <KPI label="A pagar" value={brl(k.a_pagar)} icon={Wallet} />
        <KPI label="Inadimplencia" value={brl(k.inadimplencia)} icon={AlertTriangle} tone="text-amber-600 dark:text-amber-400" />
        <KPI label="Pipeline" value={brl(k.pipeline_valor)} icon={Users} />
        <KPI label="Leads" value={k.leads} icon={Users} />
        <KPI label="Vendas" value={k.vendas} icon={TrendingUp} />
        <KPI label="Projetos ativos" value={k.projetos_ativos} icon={FolderKanban} />
        <KPI label="Tarefas abertas" value={k.tarefas_abertas} icon={CheckSquare} />
        <KPI label="Tarefas atrasadas" value={k.tarefas_atrasadas} icon={AlertTriangle} tone="text-destructive" />
      </div>

      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <div className="rounded-lg border border-border bg-card p-5">
          <p className="font-display text-sm font-semibold tracking-tight">Receitas x Despesas (6 meses)</p>
          <div className="mt-6 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={d.cashflow}>
                <defs>
                  <linearGradient id="gR" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="mes" tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip formatter={(v) => brl(v)} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Area type="monotone" dataKey="receita" stroke="hsl(var(--primary))" fill="url(#gR)" strokeWidth={2} name="Receita" />
                <Area type="monotone" dataKey="despesa" stroke="hsl(var(--destructive))" fill="transparent" strokeWidth={2} name="Despesa" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-border bg-card p-5">
          <p className="font-display text-sm font-semibold tracking-tight">Pipeline por etapa</p>
          <div className="mt-6 h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={d.pipeline}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="stage" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                <YAxis tick={{ fontSize: 11 }} stroke="hsl(var(--muted-foreground))" tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip formatter={(v) => brl(v)} contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Bar dataKey="total" radius={[4, 4, 0, 0]} name="Valor">
                  {d.pipeline.map((_, i) => (
                    <Cell key={i} fill={i === d.pipeline.length - 1 ? "hsl(var(--foreground))" : "hsl(var(--primary))"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="rounded-lg border border-border bg-card">
        <div className="border-b border-border px-5 py-4">
          <p className="font-display text-sm font-semibold tracking-tight">Rentabilidade por projeto</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm" data-testid="profitability-table">
            <thead>
              <tr className="border-b border-border text-left text-xs text-muted-foreground">
                <th className="px-5 py-3 font-medium">Projeto</th>
                <th className="px-5 py-3 font-medium">Cliente</th>
                <th className="px-5 py-3 text-right font-medium">Venda</th>
                <th className="px-5 py-3 text-right font-medium">Custo</th>
                <th className="px-5 py-3 text-right font-medium">Lucro</th>
                <th className="px-5 py-3 text-right font-medium">Margem</th>
              </tr>
            </thead>
            <tbody>
              {d.profitability.map((p) => (
                <tr key={p.id} className="border-b border-border/60 last:border-0 transition-colors hover:bg-secondary/50">
                  <td className="px-5 py-3 font-medium">{p.name}</td>
                  <td className="px-5 py-3 text-muted-foreground">{p.client}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs">{brl(p.venda)}</td>
                  <td className="px-5 py-3 text-right font-mono text-xs text-muted-foreground">{brl(p.custo)}</td>
                  <td className={`px-5 py-3 text-right font-mono text-xs font-semibold ${p.lucro >= 0 ? "text-emerald-600 dark:text-emerald-400" : "text-destructive"}`}>
                    {brl(p.lucro)}
                  </td>
                  <td className="px-5 py-3 text-right font-mono text-xs">{p.margem}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {d.overdue_tasks.length > 0 && (
        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-5" data-testid="overdue-tasks">
          <p className="font-display text-sm font-semibold tracking-tight text-destructive">Tarefas atrasadas</p>
          <ul className="mt-3 space-y-2">
            {d.overdue_tasks.map((t) => (
              <li key={t.id} className="flex items-center justify-between text-sm">
                <span>{t.title}</span>
                <span className="font-mono text-xs text-muted-foreground">{t.due_date}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
