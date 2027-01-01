import { Activity, ArrowDownRight, BarChart3, Layers3, ListChecks } from "lucide-react";
import {useState} from "react";
import {ActionDialog} from "@/features/google-actions/ActionDialog";
import "./module-overview.css";

const icons = [Layers3, Activity, ListChecks, BarChart3];

export function countRows(rows, predicate) {
  // Some legacy loaders initialize to [] on failure. Do not present this as a confirmed zero.
  if (!Array.isArray(rows) || !rows.length) return null;
  return predicate ? rows.filter(predicate).length : rows.length;
}

export function ModuleOverview({ cards, loading = false, title = "Visão geral do módulo", description = "Resumo dos dados desta tela. Um traço indica que ainda não há dados confirmados.", actionLabel = "Abrir detalhes", target = "module-details", presentation = "cards", inlineAnalysis = false, children }) {
  const [detailsOpen,setDetailsOpen]=useState(false);
  return (
    <section className="atr-ops atr-module-overview musi-module-metrics" data-musi-metric-layout={presentation} aria-label={title} aria-busy={loading || undefined} data-testid="module-overview">
      <header className="atr-ops-paneltitle">
        <div><h2>{title}</h2><small>{description}</small></div>
        <div className="musi-module-overview-actions">{children&&!inlineAnalysis&&<button type="button" className="atr-ops-link" aria-haspopup="dialog" aria-expanded={detailsOpen} onClick={()=>setDetailsOpen(true)}>Ver análise <BarChart3 size={14} aria-hidden="true"/></button>}{target && <a className="atr-ops-link" href={"#" + target} onClick={(event) => {
          const section = document.getElementById(target);
          if (!section) return;
          event.preventDefault();
          section.focus({ preventScroll: true });
          section.scrollIntoView({ block: "start" });
        }}>{actionLabel}<ArrowDownRight size={14} aria-hidden="true"/></a>}</div>
      </header>
      <div className="atr-ops-kpis" style={{"--overview-columns": Math.min(cards.length, 4)}}>
        {cards.map(([label, value, detail], index) => {
          const Icon = icons[index % icons.length];
          const displayValue = loading ? "…" : value ?? "—";
          const motionKey = typeof displayValue === "string" || typeof displayValue === "number" ? displayValue : undefined;
          return <article className="atr-evidence-kpi" data-unavailable={value==null||loading} key={label}>
            <div className="kpi-label"><span>{label}</span><span className="kpi-icon" aria-hidden="true"><Icon size={17}/></span></div>
            <strong className="atr-motion-value" key={motionKey}>{displayValue}</strong>
            <div className="kpi-detail">{loading?"Consultando registros…":value==null?"Dado não confirmado":detail||"Registros da tela · recorte atual"}</div>
          </article>;
        })}
      </div>
      {inlineAnalysis&&children&&<div className="musi-inline-analysis">{children}</div>}
      {detailsOpen&&<ActionDialog wide className="atr-indicator-dialog" title={title} description={description} onDismiss={()=>setDetailsOpen(false)}>{children}</ActionDialog>}
    </section>
  );
}
