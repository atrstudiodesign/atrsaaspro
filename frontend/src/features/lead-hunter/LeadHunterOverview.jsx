import { BarChart3, ShieldCheck } from "lucide-react";
import { ModuleOverview } from "@/features/module-overviews/ModuleOverview";
import { summarizeProspects } from "./overview-model.mjs";
import "./lead-hunter-overview.css";

function Breakdown({ title, icon: Icon, rows, total, loading, failed }) {
  return <section className="atr-ops-box atr-hunter-breakdown" aria-label={title}>
    <div className="atr-hunter-title"><Icon size={16} aria-hidden="true"/><h3>{title}</h3></div>
    {loading ? <p role="status">Carregando dados…</p> : failed ? <p>Não foi possível confirmar os dados.</p> : !total ? <p>Nenhum lead nesta seleção.</p> :
      <ul>{rows.map(([label, count]) => <li key={label}>
        <span>{label}</span><strong>{count}</strong>
        <span className="atr-hunter-track" aria-hidden="true"><span style={{ width: `${100 * count / total}%` }}/></span>
      </li>)}</ul>}
  </section>;
}

export default function LeadHunterOverview({ rows, status, quality, loading, loaded, page }) {
  const summary = summarizeProspects(rows, status, quality);
  const shown = (number) => loaded ? number : null;
  return <ModuleOverview title="Central de prospecção" target="module-details" actionLabel="Ir para filtros e leads" loading={loading}
    description={`Leads salvos na página ${page + 1}, considerando os filtros ativos. O resumo não representa toda a base.`}
    cards={[
      ["Leads nesta seleção", shown(summary.count)],
      ["Identidades corroboradas", shown(summary.verified)],
      ["Interesse confirmado", shown(summary.qualified)],
      ["Enviados ao Comercial", shown(summary.handedOff)],
    ]}>
    <div className="atr-hunter-charts" data-testid="hunter-overview-charts">
      <Breakdown title="Etapas da prospecção" icon={BarChart3} rows={summary.status} total={summary.count} loading={loading} failed={!loaded}/>
      <Breakdown title="Qualidade dos dados" icon={ShieldCheck} rows={summary.quality} total={summary.count} loading={loading} failed={!loaded}/>
    </div>
  </ModuleOverview>;
}
