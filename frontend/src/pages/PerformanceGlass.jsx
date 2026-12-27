import { useState } from "react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid, BarChart, Bar, Cell } from "recharts";
import { AlertTriangle, CalendarDays, ChevronRight, Sparkles, Target } from "lucide-react";
import { brl } from "@/lib/api";
import "./performance-glass.css";

const TABS = [
  { id: "geral", label: "Visão geral" },
  { id: "comercial", label: "Comercial" },
  { id: "clientes", label: "Clientes" },
];
const pct = (v) => `${Math.max(0, Math.min(100, Math.round(v || 0)))}%`;
const fmtDate = (v) => {
  if (!v) return "—";
  const d = new Date(`${String(v).slice(0, 10)}T12:00:00`);
  return Number.isNaN(d.getTime()) ? "—" : d.toLocaleDateString("pt-BR");
};

function Progress({ label, value, helper }) {
  return (
    <div className="pg-progress">
      <div className="pg-row"><span>{label}</span><strong>{pct(value)}</strong></div>
      <div className="pg-bar" role="progressbar" aria-valuenow={Math.round(value || 0)} aria-valuemin="0" aria-valuemax="100" aria-label={label}>
        <i style={{ width: pct(value) }} />
      </div>
      {helper && <small>{helper}</small>}
    </div>
  );
}

export default function PerformanceGlass({ metrics: m, data, navigate, tenantName }) {
  const [tab, setTab] = useState("geral");
  const despesasPagas = m.faturamento - m.lucroReal;
  const waterfall = [
    { nome: "Receita paga", valor: m.faturamento, cor: "#38bdf8" },
    { nome: "Despesas pagas", valor: -despesasPagas, cor: "#f59e0b" },
    { nome: "Resultado", valor: m.lucroReal, cor: m.lucroReal < 0 ? "#f87171" : "#34d399" },
  ];
  const tasksTotal = m.tasksOpen + m.tasksDone;
  const goals = [
    { label: "Conversão comercial", value: m.conversion, helper: `${m.won.length} venda(s) de ${m.won.length + m.lost.length} oportunidade(s) encerrada(s)` },
    { label: "Tarefas concluídas", value: tasksTotal ? (m.tasksDone / tasksTotal) * 100 : 0, helper: tasksTotal ? `${m.tasksDone} de ${tasksTotal} tarefa(s)` : "Sem tarefas registradas" },
    { label: "Propostas assinadas", value: m.proposalsTotal ? (m.proposalSigned / m.proposalsTotal) * 100 : 0, helper: m.proposalsTotal ? `${m.proposalSigned} de ${m.proposalsTotal} proposta(s)` : "Sem propostas registradas" },
  ];
  const today = new Date().toISOString().slice(0, 10);
  const agenda = [
    ...(data?.tasks || []).filter((t) => t.due_date && String(t.due_date).slice(0, 10) >= today)
      .map((t) => ({ id: `t-${t.id}`, titulo: t.title || t.name || "Tarefa", data: t.due_date, tipo: "Tarefa", to: "/app/tarefas" })),
    ...(data?.projects || []).filter((p) => p.end_date && String(p.end_date).slice(0, 10) >= today)
      .map((p) => ({ id: `p-${p.id}`, titulo: p.name || "Projeto", data: p.end_date, tipo: "Projeto", to: "/app/projetos" })),
  ].sort((a, b) => String(a.data).localeCompare(String(b.data))).slice(0, 6);
  const heatMax = Math.max(1, ...m.cashflow.flatMap((r) => [r.receita, r.despesa]));
  const sideKpis = tab === "clientes"
    ? [["Clientes", m.clientsTotal, "/app/clientes"], ["Novos no mês", m.newClients, "/app/clientes"], ["Recorrentes", m.recurringClients, "/app/clientes"], ["Inativos 30d", m.inactiveClients, "/app/clientes"]]
    : tab === "comercial"
      ? [["Pipeline aberto", brl(m.pipeline), "/app/crm"], ["Ticket médio", brl(m.avgTicket), "/app/crm"], ["Previsão 30d", brl(m.closingForecast), "/app/crm"], ["Propostas pendentes", m.pendingProposals.length, "/app/propostas"]]
      : [["Resultado realizado", brl(m.lucroReal), "/app/financeiro"], ["A receber", brl(m.aReceber), "/app/financeiro"], ["A pagar", brl(m.aPagar), "/app/financeiro"], ["Recorrente mensal", brl(m.recurringMonthly), "/app/financeiro"]];

  return (
    <section className="pg" aria-label="Performance">
      <header className="pg-head">
        <div>
          <p className="pg-eyebrow">Performance</p>
          <h2>{tenantName || "Empresa ativa"}</h2>
        </div>
        <div className="pg-tabs" role="tablist" aria-label="Visões do dashboard">
          {TABS.map((t) => (
            <button key={t.id} type="button" role="tab" aria-selected={tab === t.id}
              className={tab === t.id ? "is-active" : ""} onClick={() => setTab(t.id)}>{t.label}</button>
          ))}
        </div>
      </header>

      <div className="pg-hero-grid">
        <article className="pg-card pg-hero">
          <div className="pg-row"><div><small>Receita x despesas · 6 meses</small><strong className="pg-hero-value">{brl(m.faturamento)}</strong></div>
            <span className={m.lucroReal < 0 ? "pg-neg" : "pg-pos"}>{brl(m.lucroReal)} resultado</span></div>
          <div className="pg-chart">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={m.cashflow} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <defs><linearGradient id="pg-fill" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#38bdf8" stopOpacity={0.45} /><stop offset="100%" stopColor="#38bdf8" stopOpacity={0.02} />
                </linearGradient></defs>
                <CartesianGrid strokeDasharray="2 5" stroke="rgba(148,197,255,.18)" vertical={false} />
                <XAxis dataKey="mes" tick={{ fontSize: 11, fill: "#a9c6e8" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#a9c6e8" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip formatter={(v, n) => [brl(v), n]} contentStyle={{ background: "rgba(8,25,47,.92)", border: "1px solid rgba(125,211,252,.35)", borderRadius: 12, color: "#eaf6ff" }} />
                <Area isAnimationActive={false} type="monotone" dataKey="receita" name="Receita" stroke="#38bdf8" strokeWidth={2.5} fill="url(#pg-fill)" />
                <Area isAnimationActive={false} type="monotone" dataKey="despesa" name="Despesa" stroke="#f59e0b" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </article>
        <div className="pg-side">
          {sideKpis.map(([label, value, to]) => (
            <button key={label} type="button" className="pg-card pg-kpi" onClick={() => navigate(to)}>
              <small>{label}</small><strong>{value}</strong><ChevronRight size={14} aria-hidden="true" />
            </button>
          ))}
        </div>
      </div>

      <div className="pg-grid">
        <article className="pg-card">
          <h3><Target size={15} /> Metas e progresso</h3>
          {goals.map((g) => <Progress key={g.label} {...g} />)}
        </article>

        <article className="pg-card">
          <h3>Receita · waterfall</h3>
          <div className="pg-chart pg-chart-sm">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={waterfall} margin={{ top: 8, right: 8, left: -14, bottom: 0 }}>
                <CartesianGrid strokeDasharray="2 5" stroke="rgba(148,197,255,.18)" vertical={false} />
                <XAxis dataKey="nome" tick={{ fontSize: 10, fill: "#a9c6e8" }} tickLine={false} axisLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#a9c6e8" }} tickLine={false} axisLine={false} tickFormatter={(v) => `${v / 1000}k`} />
                <Tooltip formatter={(v) => brl(v)} contentStyle={{ background: "rgba(8,25,47,.92)", border: "1px solid rgba(125,211,252,.35)", borderRadius: 12, color: "#eaf6ff" }} />
                <Bar isAnimationActive={false} dataKey="valor" radius={[8, 8, 0, 0]}>
                  {waterfall.map((r) => <Cell key={r.nome} fill={r.cor} />)}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
          <p className="pg-note">Entradas previstas 30d {brl(m.previsao)} · saídas do mês {brl(m.despesasMes)}</p>
        </article>

        <article className="pg-card">
          <h3><AlertTriangle size={15} /> Precisa de atenção</h3>
          {m.alerts.length ? m.alerts.slice(0, 5).map((a) => (
            <button key={a.title} type="button" className="pg-attention" onClick={() => navigate(a.to)}>
              <span className={`pg-level pg-${a.level.toLowerCase()}`}>{a.level}</span>
              <span><strong>{a.title}</strong><small>{a.detail}</small></span><ChevronRight size={14} />
            </button>
          )) : <p className="pg-empty">Nenhum alerta nos dados atuais.</p>}
        </article>

        <article className="pg-card">
          <h3>Saúde financeira · heatmap</h3>
          <div className="pg-heat" role="table" aria-label="Receita e despesa por mês">
            <span /><>{m.cashflow.map((r) => <small key={r.mes}>{r.mes}</small>)}</>
            <small>Receita</small>{m.cashflow.map((r) => <i key={`r-${r.mes}`} title={`${r.mes}: ${brl(r.receita)}`} style={{ background: `rgba(56,189,248,${0.12 + 0.78 * (r.receita / heatMax)})` }} />)}
            <small>Despesa</small>{m.cashflow.map((r) => <i key={`d-${r.mes}`} title={`${r.mes}: ${brl(r.despesa)}`} style={{ background: `rgba(245,158,11,${0.12 + 0.78 * (r.despesa / heatMax)})` }} />)}
          </div>
          <p className="pg-note">Intensidade proporcional ao maior valor dos 6 meses.</p>
        </article>

        <article className="pg-card">
          <h3><CalendarDays size={15} /> Agenda próxima</h3>
          {agenda.length ? agenda.map((a) => (
            <button key={a.id} type="button" className="pg-attention" onClick={() => navigate(a.to)}>
              <span><strong>{a.titulo}</strong><small>{a.tipo} · {fmtDate(a.data)}</small></span><ChevronRight size={14} />
            </button>
          )) : <p className="pg-empty">Sem tarefas ou projetos com prazo futuro registrado.</p>}
        </article>

        <details className="pg-card pg-ai">
          <summary><Sparkles size={15} /> Resumo IA <small>gerado dos dados desta tela</small></summary>
          <p>
            Resultado realizado de {brl(m.lucroReal)}, com {brl(m.aReceber)} a receber e {brl(m.aPagar)} a pagar.
            Pipeline aberto de {brl(m.pipeline)} e conversão de {pct(m.conversion)}.
            {m.alerts.length ? ` Prioridade: ${m.alerts[0].title.toLowerCase()} — ${m.alerts[0].detail}.` : " Nenhum alerta ativo nos dados atuais."}
            {" "}Clientes: {m.clientsTotal} no total, {m.newClients} novo(s) no mês e {m.inactiveClients} inativo(s) há 30 dias.
          </p>
        </details>
      </div>
    </section>
  );
}
