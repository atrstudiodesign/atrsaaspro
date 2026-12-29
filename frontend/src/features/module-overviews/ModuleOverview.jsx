import { Activity, BarChart3, Layers3, ListChecks, X } from "lucide-react";
import {useState} from "react";
import {ActionDialog} from "@/features/google-actions/ActionDialog";
import "./module-overview.css";

const icons = [Layers3, Activity, ListChecks, BarChart3];

export function countRows(rows, predicate) {
  // Some legacy loaders initialize to [] on failure. Do not present this as a confirmed zero.
  if (!Array.isArray(rows) || !rows.length) return null;
  return predicate ? rows.filter(predicate).length : rows.length;
}

export function ModuleOverview({ cards, loading = false, title = "Visão geral do módulo", description = "Resumo dos dados desta tela. Um traço indica que ainda não há dados confirmados.", actionLabel = "Abrir detalhes", children }) {
  const [open,setOpen]=useState(false);
  return (<>
    <div className="atr-module-indicator-entry"><button type="button" aria-haspopup="dialog" aria-expanded={open} onClick={()=>setOpen(true)} className="atr-module-indicators-button"><BarChart3 size={15} aria-hidden="true"/> Indicadores desta tela</button></div>
    {open&&<ActionDialog wide className="atr-indicator-dialog" title={title} description={description} onDismiss={()=>setOpen(false)}><section className="atr-ops atr-module-overview" aria-label={title} aria-busy={loading || undefined} data-testid="module-overview">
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
      {children}
      <footer className="atr-module-indicator-footer"><button type="button" onClick={()=>setOpen(false)} className="atr-ops-link">{actionLabel||"Voltar aos registros"}<X size={13} aria-hidden="true"/></button></footer>
    </section></ActionDialog>}
  </>);
}
