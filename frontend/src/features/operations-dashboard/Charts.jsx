import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { dailyDate } from "./model";

export default function Charts({daily,series,compact=false}) {
  if (!daily?.length || !series.some(s=>daily.some(d=>typeof d[s.key]==="number"))) return <p className="atr-ops-blank">{compact ? "Sem série diária no período" : "Sem séries sincronizadas para o período selecionado."}</p>;
  const data = daily.map(d=>({...d,date:dailyDate(d.date)}));
  return <div role="img" aria-label={series.map(s=>s.name).join(", ")+" no período selecionado"} className={compact?"atr-ops-spark":"atr-ops-chart"}>
    <ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <LineChart data={data} margin={{top:8,bottom:compact?5:9,left:0,right:7}}>
        {!compact&&<CartesianGrid stroke="currentColor" opacity={.10} vertical={false}/>}
        <XAxis dataKey="date" hide={compact} tickFormatter={x=>x?.slice(5).split("-").reverse().join("/")} stroke="currentColor" tick={{fontSize:10}} tickLine={false} axisLine={false}/>
        {series.map((s,i)=><YAxis key={s.key} yAxisId={s.key} orientation={i%2===0?"left":"right"} hide={compact||i>1} stroke={s.color} tick={{fontSize:10}} tickLine={false} axisLine={false} width={38}/>)}
        {!compact&&<Tooltip contentStyle={{background:"var(--ops-panel)",border:"1px solid var(--ops-border)",color:"var(--ops-text)"}}/>}
        {series.map(s=><Line key={s.key} yAxisId={s.key} dataKey={s.key} name={s.name} stroke={s.color} type="monotone" strokeWidth={2} dot={false} isAnimationActive={false}/>)}
      </LineChart>
    </ResponsiveContainer>
  </div>;
}
