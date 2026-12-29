import { memo,useId } from "react";
import { Area,AreaChart,Bar,BarChart,Line,LineChart,CartesianGrid,ResponsiveContainer,Tooltip,XAxis,YAxis } from "recharts";
import { amount,orderedDaily } from "./model";

const shortDay=date=>String(date||"").slice(5).split("-").reverse().join("/");
const hasNumber=value=>typeof value==="number"&&Number.isFinite(value);
const seriesValue=(value,series)=>!hasNumber(value)?"—":series?.unit==="percent"?new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:2}).format(value):series?.unit==="position"?new Intl.NumberFormat("pt-BR",{maximumFractionDigits:2}).format(value):amount(value,series?.currency);
function DashboardChart({daily=[],series=[],compact=false,view="area"}) {
  const uid=useId().replace(/[^\w-]/g,"");
  const data=orderedDaily(daily);
  const visible=series.filter(s=>data.some(d=>hasNumber(d[s.key])));
  const bars = view === "bar";
  const line=view==="line";
  const Plot = bars ? BarChart : line ? LineChart : AreaChart;
  if(!visible.length)return <div className="atr-ops-plot-empty"><span>Sem série diária no período</span></div>;
  return <div role="img" aria-label={visible.map(s=>s.name).join(", ")+" no período selecionado"} className={`atr-ops-plot ${compact?"atr-ops-spark":"atr-ops-chart"}`}>
    <div className="atr-ops-plot-motion" key={view}>
      <ResponsiveContainer width="100%" height="100%" minWidth={0}>
        <Plot data={data} margin={{top:compact?7:15,bottom:compact?2:8,left:compact?1:4,right:compact?5:12}}>
          <defs>{visible.map((s,i)=><linearGradient key={s.key} id={`${uid}-area-${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity={.43}/><stop offset="100%" stopColor={s.color} stopOpacity={.04}/></linearGradient>)}{visible.map((s,i)=><linearGradient key={`bar-${s.key}`} id={`${uid}-bar-${i}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={s.color} stopOpacity={.98}/><stop offset="100%" stopColor={s.color} stopOpacity={.48}/></linearGradient>)}</defs>
          <CartesianGrid stroke="currentColor" strokeOpacity={.13} strokeDasharray="3 5" vertical={false}/>
          <XAxis dataKey="date" hide={compact} tickFormatter={shortDay} stroke="currentColor" tick={{fontSize:10}} tickLine={false} axisLine={false} minTickGap={22}/>
          {visible.map((s,i)=><YAxis key={s.key} yAxisId={s.key} orientation={i%2===0?"left":"right"} hide={compact||i>1} stroke={s.color} tick={{fontSize:10}} reversed={s.unit==="position"} tickFormatter={n=>s.unit?seriesValue(n,s):new Intl.NumberFormat("pt-BR",{notation:"compact",maximumFractionDigits:1}).format(n)} tickLine={false} axisLine={false} width={37}/>)}
          <Tooltip cursor={bars ? { fill:"currentColor", opacity:.08 } : { stroke:"currentColor", strokeDasharray:"3 4", strokeOpacity:.38 }} labelFormatter={shortDay} formatter={(value,name,entry)=>[seriesValue(value,visible.find(s=>s.key===entry?.dataKey)),name]} wrapperStyle={{zIndex:2}} contentStyle={{background:"var(--ops-panel)",border:"1px solid var(--ops-border)",borderRadius:"11px",boxShadow:"0 8px 24px #172f2424",color:"var(--ops-text)",fontSize:"11px"}} isAnimationActive={false}/>
          {visible.map((s,i)=>{
            if (bars) return <Bar key={s.key} yAxisId={s.key} dataKey={s.key} name={s.name} fill={`url(#${uid}-bar-${i})`}
              radius={[6,6,0,0]} maxBarSize={34} activeBar={{ className:"atr-ops-bar-active", fill:s.color, fillOpacity:1, stroke:s.color, strokeWidth:1 }}
              isAnimationActive={false} />;
            const count=data.filter(d=>hasNumber(d[s.key])).length;
            const lastDate=data.filter(d=>hasNumber(d[s.key])).at(-1)?.date;
            const finalDot=({cx,cy,payload})=>!compact&&payload?.date===lastDate&&hasNumber(cx)&&hasNumber(cy)?<circle key={s.key+lastDate} className="atr-linear-last-point" cx={cx} cy={cy} r={3.8} fill={s.color} style={{color:s.color}} stroke="var(--ops-panel)" strokeWidth={1.5}/>:null;
            if(line)return <Line key={s.key} yAxisId={s.key} dataKey={s.key} name={s.name} type="linear" stroke={s.color} strokeWidth={2.8} connectNulls={false} style={{color:s.color}} dot={compact?(count===1?{r:4}:false):finalDot} activeDot={{r:5,stroke:"var(--ops-panel)",strokeWidth:2}} isAnimationActive={false}/>;
            return <Area key={s.key} yAxisId={s.key} dataKey={s.key} name={s.name} stroke={s.color} fill={`url(#${uid}-area-${i})`} type={compact?"linear":"monotone"} strokeWidth={compact?2:2.5} connectNulls={false} style={{color:s.color}} dot={compact?(count===1?{r:3.5,fill:s.color,strokeWidth:0}:false):finalDot} activeDot={{r:4,stroke:"var(--ops-panel)",strokeWidth:2}} isAnimationActive={false} animationDuration={compact?260:360} animationEasing="ease-out"/>;
          })}
        </Plot>
      </ResponsiveContainer>
    </div>
  </div>;
}
export default memo(DashboardChart);
