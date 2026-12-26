import {dailyComparison} from "@/features/premium-workspace/metrics.mjs";
import { Activity, Eye, MousePointer2, Target, Wallet } from "lucide-react";
import { amount, orderedDaily } from "./model";
import SourceStamp from "./SourceStamp";

const compactNumber = new Intl.NumberFormat("pt-BR", { notation:"compact", maximumFractionDigits:1 });

function Sparkline({ daily, metric }) {
  const values = orderedDaily(daily).map(row => row[metric]);
  if(values.some(value=>!Number.isFinite(value)))return null;
  if (values.length < 2) return null;
  const min = Math.min(...values);
  const range = Math.max(1, Math.max(...values) - min);
  const points = values.map((value, index) =>
    `${2 + index * 104 / (values.length - 1)},${32 - (value - min) * 27 / range}`
  ).join(" ");
  return <svg className="atr-analytics-spark" viewBox="0 0 108 36" aria-hidden="true">
    <polygon points={`2,36 ${points} 106,36`} />
    <polyline className="atr-motion-spark-stroke" key={points} points={points} pathLength="1" />
  </svg>;
}

export function AnalyticsIndicators({ analytics, ads, search }) {
  const cards = [
    { label:"Visualizações", icon:Eye, feed:analytics, field:"views" },
    { label:"Cliques orgânicos", icon:MousePointer2, feed:search, field:"clicks" },
    { label:"Conversões Ads", icon:Target, feed:ads, field:"conversions" },
    { label:"Investimento Ads", icon:Wallet, feed:ads, field:"cost" },
  ];
  return <section className="atr-analytics-indicators" aria-label="Indicadores de marketing">
    {cards.map(({label,icon:Icon,feed,field}) => {
      const value = feed?.metric?.[field];
      const comparison=field==="cost"?null:dailyComparison(feed?.metric?.daily,field,7);
      const displayValue = Number.isFinite(value) && field !== "cost"
        ? compactNumber.format(value) : amount(value, feed?.metric?.currency);
      return <article key={field} className="atr-ops-box atr-analytics-indicator">
        <span><Icon size={14} aria-hidden="true" />{label}</span>
        <strong className="atr-motion-value" key={displayValue} title={amount(value, field === "cost" ? feed?.metric?.currency : undefined)}>
          {displayValue}
        </strong>
        <Sparkline daily={feed?.metric?.daily} metric={field} />
        <p className="text-xs text-muted-foreground">{comparison?`7 dias reportados vs 7 anteriores: ${comparison.percent===null?new Intl.NumberFormat("pt-BR").format(comparison.delta)+" (base zero)":(comparison.percent>0?"+":"")+comparison.percent.toLocaleString("pt-BR",{maximumFractionDigits:1})+"%"}`:"Comparação indisponível no recorte"}</p>
        <SourceStamp feed={feed}/>
      </article>;
    })}
  </section>;
}

export function AnalyticsSync({ feeds, synchronized }) {
  const partial = feeds.filter(feed => feed.status[0] === "Dados parciais" && feed.snap && feed.metric).length;
  const available = synchronized + partial;
  const percent = feeds.length ? Math.round(available / feeds.length * 100) : 0;
  return <section className="atr-ops-box atr-analytics-sync">
    <header><h2>Integrações Google</h2><small>Fontes com dados no período selecionado</small></header>
    <div className="atr-analytics-ring" style={{"--progress":`${percent}%`}}>
      <strong>{available}/{feeds.length}</strong>
    </div>
    <small>{synchronized} completas · {partial} parciais · {feeds.length-available} sem dados confirmados</small>
    <ul>{feeds.map(feed => <li key={feed.id}><div><span>{feed.name}</span><SourceStamp feed={feed}/></div><small className={feed.status[1]}>{feed.status[0]}</small></li>)}</ul>
  </section>;
}

export function AnalyticsSearch({ feed }) {
  const metric = feed?.metric;
  const rate = Number.isFinite(metric?.clicks) && Number.isFinite(metric?.impressions) && metric.impressions > 0
    ? metric.clicks / metric.impressions * 100 : null;
  return <section className="atr-ops-box atr-analytics-search">
    <h2>Impressões e CTR</h2>
    <SourceStamp feed={feed}/>
    <strong>{Number.isFinite(metric?.impressions) ? compactNumber.format(metric.impressions) : "—"}</strong>
    <Sparkline daily={metric?.daily} metric="impressions" />
    <div className="atr-analytics-rate">
      <Activity size={17} aria-hidden="true" />
      <b>{rate === null ? "—" : `${amount(rate)}%`}</b>
      <small>Taxa de cliques</small>
    </div>
  </section>;
}
