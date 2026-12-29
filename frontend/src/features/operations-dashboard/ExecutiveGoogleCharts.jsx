import {lazy,Suspense,useMemo,useState} from "react";
import {BarChart3,ChartNoAxesCombined,ArrowUpRight} from "lucide-react";
import {Link} from "react-router-dom";
import {amount,chartDaily,meanDailyActiveUsers,periodLabel,orderedDaily} from "./model";
import SourceStamp from "./SourceStamp";
const Charts=lazy(()=>import("./Charts"));

const GA_SERIES=[{key:"sessions",name:"Sessões",color:"#087a58"},{key:"views",name:"Visualizações",color:"#2563b8"},{key:"users",name:"Usuários ativos por dia",color:"#a76b13"}];
const SEARCH_SERIES=[{key:"clicks",name:"Cliques",color:"#5B8CFF"},{key:"impressions",name:"Impressões",color:"#A78BFA"},{key:"ctr",name:"CTR",color:"#2DD4BF",unit:"percent"},{key:"position",name:"Posição média",color:"#FB923C",unit:"position"}];

function MetricGraph({title,subtitle,Icon,feed,period,series,scopeNote,to,loading,view,metric,selected,onSelect,children}){
 const shown=selected?series.filter(s=>selected.includes(s.key)):metric==="all"?series.filter(s=>s.key!=="users"):series.filter(s=>s.key===metric);
 const daily=useMemo(()=>chartDaily(feed?.metric?.daily,period,series.map(s=>s.key)),[feed?.metric?.daily,period,series]);
 const reported=orderedDaily(feed?.metric?.daily,period);
 const counts=shown.map(s=>({name:s.name,key:s.key,color:s.color,count:reported.filter(r=>typeof r[s.key]==="number"&&Number.isFinite(r[s.key])&&r[s.key]>=0).length}));
 const any=counts.some(s=>s.count>0);
 return <article className="exec-google-panel" aria-label={title}>
   <header><Icon size={23} aria-hidden="true"/><div><h3>{title}</h3><p>{subtitle}</p><small className="exec-google-source-state">{loading?"Consultando":feed?.status?.[0]||"Sem confirmação"}</small></div><Link to={to} className="exec-google-link">Detalhes <ArrowUpRight size={13} aria-hidden="true"/></Link></header>
   <div className="exec-google-totals">{children}</div>
   <div className="exec-google-legend" role={onSelect?"group":undefined} aria-label={onSelect?"Séries Search Console":undefined}>{onSelect?series.map(s=>{const count=reported.filter(r=>typeof r[s.key]==="number"&&Number.isFinite(r[s.key])&&r[s.key]>=0).length;return <button type="button" key={s.key} aria-label={s.name} aria-pressed={selected.includes(s.key)} onClick={()=>onSelect(s.key)} style={{color:s.color}}><i style={{background:s.color}}/>{s.name} · {count} dias reportados</button>}):counts.map(s=><span key={s.key}><i style={{background:s.color}}/>{s.name} · {s.count} dias reportados</span>)}</div>
   {any?<Suspense fallback={<p role="status" className="exec-google-empty">Carregando gráfico…</p>}><Charts daily={daily} series={shown} view={view}/></Suspense>:
     <p role="status" className="exec-google-empty">{loading?"Consultando histórico Google…":feed?.status?.[0]&&feed.status[0]!=="Sincronizado"?feed.status[0]:"Sem série diária confirmada no período."}</p>}
   <SourceStamp feed={feed} note={scopeNote}/>
 </article>;
}

export default function ExecutiveGoogleCharts({analytics,search,period,loading}){
 const [view,setView]=useState("line"),[gaMetric,setGaMetric]=useState("all");
 const [searchKeys,setSearchKeys]=useState(SEARCH_SERIES.map(s=>s.key));
 const toggleSearch=key=>setSearchKeys(keys=>keys.includes(key)?(keys.length===1?keys:keys.filter(k=>k!==key)):[...keys,key]);
 const users=meanDailyActiveUsers(analytics?.metric?.daily);
 // Sessions/views share the selected reporting range; unique users are never summed by day.
 return <section className="exec-google" aria-label="Gráficos Google do painel executivo">
   <div className="exec-google-intro"><div><p>MARKETING · CONTA GOOGLE VINCULADA</p><h2>Google Analytics 4 e Search Console</h2><small>{periodLabel(period)} · dias completos · escopo: propriedade vinculada inteira da empresa ativa (sem filtro por host/cliente). Os filtros de cliente, projeto e tarefa não se aplicam a estas fontes. Não somar com a Central de aquisição, que usa só o host atrstudio.com.br.</small></div>
      <div className="exec-google-controls"><label>GA4<select aria-label="Série Analytics" value={gaMetric} onChange={e=>setGaMetric(e.target.value)}><option value="all">Sessões e visualizações</option><option value="sessions">Sessões</option><option value="views">Visualizações</option><option value="users">Usuários ativos por dia</option></select></label><label>Visualização<select aria-label="Visualização dos gráficos Google" value={view} onChange={e=>setView(e.target.value)}><option value="line">Linha</option><option value="bar">Barras</option><option value="area">Área</option></select></label></div>
   </div>
   <div className="exec-google-grid">
    <MetricGraph title="Google Analytics 4" subtitle="Evolução diária da propriedade vinculada" Icon={ChartNoAxesCombined} feed={analytics} period={period} series={GA_SERIES} metric={gaMetric} view={view} loading={loading} to="/app/conta-google" scopeNote="Escopo: propriedade GA4, não filtrada por host/cliente. Lacunas não representam zero. Usuários diários não são somados.">
      <div><small>Sessões</small><strong>{amount(analytics?.metric?.sessions)}</strong></div><div><small>Visualizações</small><strong>{amount(analytics?.metric?.views)}</strong></div><div><small>Usuários ativos / dia</small><strong>{amount(users.mean)}</strong><small>{users.days?("Média · "+users.days+" dias"):"Sem média confirmada"}</small></div>
    </MetricGraph>
    <MetricGraph title="Google Search Console" subtitle="Cliques, impressões, CTR e posição média por dia" Icon={BarChart3} feed={search} period={period} series={SEARCH_SERIES} selected={searchKeys} onSelect={toggleSearch} metric="all" view={view} loading={loading} to="/app/seo" scopeNote="Propriedades de domínio incluem subdomínios; não atribuir estes totais a um ativo. Lacunas não são zero. Eixos independentes por série. Posição menor significa melhor colocação. CTR em percentual; ausências não são estimadas.">
      <div><small>Impressões</small><strong>{amount(search?.metric?.impressions)}</strong></div><div><small>Cliques orgânicos</small><strong>{amount(search?.metric?.clicks)}</strong></div><div><small>CTR no período</small><strong>{typeof search?.metric?.ctr==="number"&&Number.isFinite(search.metric.ctr)?new Intl.NumberFormat("pt-BR",{style:"percent",maximumFractionDigits:2}).format(search.metric.ctr):"—"}</strong></div>
    </MetricGraph>
   </div>
   <p className="exec-google-footnote">Histórico proveniente da mesma conexão Google já usada no SaaS. As métricas por site/cliente continuam na Central de aquisição e não são somadas a estes números.</p>
 </section>;
}
