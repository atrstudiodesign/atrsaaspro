import {useState} from "react";
import { Bar,BarChart,CartesianGrid,Cell,Pie,PieChart,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";
import {BarChart3,PieChart as PieIcon} from "lucide-react";
import {confirmedBreakdown,totalBreakdown} from "./metrics.mjs";
export function countCategories(rows, category){const counts=new Map();for(const row of Array.isArray(rows)?rows:[]){const name=String(category(row)||"Não informado");counts.set(name,(counts.get(name)||0)+1);}return [...counts];}
const tones=["#34d399","#6e9bff","#a78bfa","#f3b857","#2dd4bf","#94a3b8","#fb7185","#80b7a5"];
const fmt=n=>new Intl.NumberFormat("pt-BR",{maximumFractionDigits:1}).format(n);
export default function EvidenceBreakdown({title,description,source,values,confirmed,allowDonut=false,format=fmt,initialView="bar"}){
 const [view,setView]=useState(initialView==="donut"&&allowDonut?"donut":"bar");
 const data=confirmedBreakdown(values,confirmed);
 const total=allowDonut?totalBreakdown(data):null;
 const ordered=data?[...data].sort((a,b)=>b.value-a.value||a.name.localeCompare(b.name)):null;
 const chartView=allowDonut?view:"bar";
 return <section className="atr-evidence-panel" aria-label={title}>
  <header className="atr-evidence-panel-heading">
   <div><span className="atr-evidence-eyebrow">Análise</span><h3>{title}</h3><p>{description}</p></div>
   {allowDonut&&<div className="atr-evidence-segment" role="group" aria-label={"Visualização de "+title}><button type="button" aria-pressed={chartView==="bar"} onClick={()=>setView("bar")}><BarChart3 size={15} aria-hidden="true"/> Barras</button><button type="button" aria-pressed={chartView==="donut"} onClick={()=>setView("donut")}><PieIcon size={15} aria-hidden="true"/> Rosca</button></div>}
  </header>
  <div className="musi-chart-body" data-chart-deck={allowDonut?"composition":"ranking"}>
  {ordered&&ordered.some(x=>x.value>0)?<div className="atr-evidence-plot" role="img" aria-label={title+"; valores discriminados abaixo"}>
   <ResponsiveContainer width="100%" height="100%" minWidth={0}>
    {chartView==="donut"?<PieChart><Pie data={ordered} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" stroke="var(--evidence-card)" strokeWidth={2} paddingAngle={2} cornerRadius={3} isAnimationActive={false}>{ordered.map((x,i)=><Cell key={x.name} fill={tones[i%tones.length]}/>)}</Pie><Tooltip formatter={value=>format(value)} contentStyle={{background:"var(--evidence-card)",color:"var(--evidence-ink)",border:"1px solid var(--evidence-line)"}}/></PieChart>:<BarChart data={ordered.slice(0,10)} layout="vertical" margin={{top:4,left:0,bottom:5,right:12}}><CartesianGrid stroke="var(--evidence-line)" strokeDasharray="3 3" horizontal={false}/><XAxis type="number" tickLine={false} axisLine={false} stroke="var(--evidence-muted)" tick={{fontSize:11}} tickFormatter={n=>new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(n)} allowDecimals={false}/><YAxis type="category" dataKey="name" width={92} tickLine={false} axisLine={false} stroke="var(--evidence-muted)" tick={{fontSize:10}} tickFormatter={s=>String(s).length>15?String(s).slice(0,14)+"…":s}/><Tooltip cursor={{fill:"var(--evidence-soft)"}} formatter={value=>[format(value),"Valor"]} contentStyle={{background:"var(--evidence-card)",color:"var(--evidence-ink)",border:"1px solid var(--evidence-line)"}}/><Bar dataKey="value" radius={[0,5,5,0]} maxBarSize={20} isAnimationActive={false}>{ordered.slice(0,10).map((x,i)=><Cell key={x.name} fill={tones[i%tones.length]}/>)}</Bar></BarChart>}
   </ResponsiveContainer>
  </div>:<div className="atr-evidence-empty" role="status"><BarChart3 size={26} aria-hidden="true"/><strong>{ordered?"Nenhum valor neste recorte":"Dados não confirmados"}</strong><span>{ordered?"A consulta confirmou zero nas categorias.":"Conecte a fonte ou atualize a consulta."}</span></div>}
  {ordered&&<div className="atr-evidence-ranking"><p className="atr-evidence-eyebrow">{allowDonut?"Composição e ranking":"Ranking de registros"}</p><ol>{ordered.map((x,i)=><li key={x.name}><span className="atr-evidence-rank-dot" style={{background:tones[i%tones.length]}} aria-hidden="true"/><span>{x.name}</span><strong>{format(x.value)}</strong></li>)}</ol>{allowDonut&&<div className="atr-evidence-total"><span>Total composto</span><b>{format(total)}</b></div>}</div>}
  </div>
  <footer className="atr-evidence-footnote">Fonte: {source||"Consulta desta tela"}{!confirmed?" · não confirmada":""}</footer>
 </section>;
}
