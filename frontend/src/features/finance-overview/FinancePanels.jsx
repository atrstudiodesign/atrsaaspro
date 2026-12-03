import { BarChart3, ChevronDown, ChevronUp } from "lucide-react";
import { brlFull } from "@/lib/api";
import "./finance.css";

export function MoneyBars({title,subtitle,values,comparison,loading,error}) {
  const max=Math.max(1,...values.map(([,amount])=>Math.abs(amount)));
  return <section className="atr-ops-box atr-finance-chart" aria-label={title} data-testid="finance-money-chart">
    <header><div><h3><BarChart3 size={16} aria-hidden="true"/>{title}</h3><small>{subtitle}</small></div>
      {comparison&&<span className="atr-finance-compare">{comparison.delta>0?<ChevronUp size={14}/>:comparison.delta<0?<ChevronDown size={14}/>:null}{comparison.label}</span>}
    </header>
    {loading||error?<p role="status">{loading?"Carregando registros…":"Dados não confirmados."}</p>:<ul>{values.map(([label,amount])=><li key={label}>
      <div><span>{label}</span><strong>{brlFull(amount)}</strong></div>
      <div className="atr-finance-track" aria-hidden="true"><div key={`${label}:${amount}`} style={{width:`${Math.abs(amount)/max*100}%`}}/></div>
    </li>)}</ul>}
  </section>;
}
