import { Activity, CalendarDays, CheckCircle2, Circle, Columns3, ListChecks, Radio, Sparkles } from "lucide-react";
import { summarizeEditorial } from "./model.mjs";
import "./social-ops.css";

const number = new Intl.NumberFormat("pt-BR");
const date = new Intl.DateTimeFormat("pt-BR", { dateStyle: "short", timeStyle: "short" });

function Gauge({ value, children }) {
  return <div className="social-ops-gauge" data-known={value != null} style={{ "--progress": (value ?? 0) + "%" }}>
    <span>{children}</span>
  </div>;
}

export function SocialOperations({ items, selected, onSelect, listLoading, switchingDisabled, listError, boardLoading, boardError, posts, usage, statuses }) {
  const valid = Boolean(selected && !boardLoading && !boardError);
  const summary = summarizeEditorial(valid ? posts : [], statuses, Date.now());
  const known = value => valid ? number.format(value) : "—";
  const state = !selected ? "Selecione um cliente" : boardLoading ? "Carregando quadro…" : boardError ? "Quadro indisponível" : "Dados do espaço";
  const cards = [
    [Columns3, "Espaços editoriais", listLoading || listError ? "—" : number.format(items.length), listError ? "Lista indisponível" : "Clientes carregados", "#5cecff"],
    [ListChecks, "Em revisão", known(summary.counts.review), state, "#c3f66b"],
    [CheckCircle2, "Aprovados", known(summary.counts.approved), state, "#b8a2ff"],
    [CalendarDays, "Agendados", known(summary.counts.scheduled), "Não indica publicação", "#ff9ee9"],
  ];
  return <section className="social-ops" aria-label="Painel de operações editoriais">
    <div className="social-ops-top">
      <div><span className="social-ops-kicker"><Radio size={14}/> CENTRAL EDITORIAL</span><h2>Visão de operações</h2></div>
      <label>Espaço de trabalho
        <select value={selected} onChange={e => onSelect(e.target.value)} disabled={listLoading || switchingDisabled || !!listError}>
          <option value="">Selecione um cliente</option>
          {items.map(item => <option key={item.id} value={item.id}>{item.client_name}</option>)}
        </select>
      </label>
    </div>
    <div className="social-ops-metrics">
      {cards.map(([Icon, label, value, detail, tone]) => <article className="social-ops-tile" key={label} style={{ "--tone": tone }}>
        <div className="social-ops-metric-icon"><Icon size={20} aria-hidden="true"/></div>
        <div><h3>{label}</h3><strong>{value}</strong><p>{detail}</p></div>
      </article>)}
    </div>
    <div className="social-ops-grid" aria-busy={boardLoading}>
      <article className="social-ops-tile social-ops-progress">
        <h3><Activity size={15}/> Progresso editorial</h3>
        <Gauge value={valid ? summary.progress : null}>{valid && summary.progress != null ? summary.progress + "%" : "—"}</Gauge>
        <p>{valid ? summary.active ? `${summary.ready} de ${summary.active} aprovados ou agendados` : "Sem conteúdos ativos" : state}</p>
        <small>Considera as peças retornadas no quadro, sem canceladas.</small>
      </article>
      <article className="social-ops-tile">
        <h3><Columns3 size={15}/> Etapas do quadro</h3>
        {valid ? <ul className="social-ops-stages">{statuses.map(([id, label], i) => {
          const value = summary.counts[id];
          return <li key={id} style={{ "--tone": cards[i % cards.length][4] }}><span>{label}</span><div className="social-ops-track" aria-hidden="true"><i style={{ "--progress": (posts.length ? 100 * value / posts.length : 0) + "%" }}/></div><b>{number.format(value)}</b></li>;
        })}</ul> : <p>{state}</p>}
        <a href="#social-editorial-board">Abrir quadro editorial</a>
      </article>
      <article className="social-ops-tile">
        <h3><CalendarDays size={15}/> Próximos agendamentos</h3>
        {valid && summary.upcoming.length > 0 ? <ul className="social-ops-feed">{summary.upcoming.map(post => <li key={post.id}><b>{post.title}</b><small>{date.format(new Date(post.scheduled_at))}</small></li>)}</ul> : <p>{valid ? "Nenhum conteúdo agendado para as próximas datas." : state}</p>}
        <h3 className="social-ops-feed-title"><Circle size={13}/> Últimas edições</h3>
        {valid && summary.recent.length > 0 ? <ul className="social-ops-feed">{summary.recent.map(post => <li key={post.id}><b>{post.title}</b><small>{date.format(new Date(post.updated_at || post.created_at))}</small></li>)}</ul> : <p>{valid ? "Nenhuma edição registrada." : state}</p>}
      </article>
    </div>
    <div className="social-ops-bottom"><span><Sparkles size={14}/> IA · Gerações recentes retornadas</span><strong>{known(usage.length)}</strong><span>Publicação manual</span></div>
  </section>;
}
