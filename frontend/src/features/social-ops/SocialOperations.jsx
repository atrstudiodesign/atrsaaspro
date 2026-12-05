import { Eye, ImagePlus } from "lucide-react";
import { SocialChannel, channelLabels } from "./SocialChannel";
import { readArtwork } from "./artwork.mjs";
import { useState } from "react";
import { Line, LineChart, ResponsiveContainer } from "recharts";
import { useDashboardAnimations } from "@/features/dashboard-workspace/motion";
import { moveDay, spToday } from "@/features/finance-overview/model.mjs";
import { summarizeEditorial } from "./model.mjs";
import "./social-ops.css";

const tones = {
  idea:"#9aacda", draft:"#65e6ff", review:"#ffd481", revision:"#ffaadb",
  approved:"#c9f781", scheduled:"#c2a6ff", cancelled:"#aab6c9",
};
const orbit = [[28,24],[67,20],[80,48],[76,76],[40,78],[18,55]];
const phase = {idea:1,draft:2,review:3,revision:3,approved:4,scheduled:5};
const actions = {
  idea:["Iniciar rascunho","draft"], draft:["Enviar à revisão","review"],
  review:["Revisar e aprovar","approved"], revision:["Reenviar à revisão","review"],
  approved:["Definir data","scheduled"], scheduled:["Ver agendamento"], cancelled:["Reabrir ideia","idea"],
};
const shortDate = date => date ? date.slice(5,10).split("-").reverse().join("/") : "Sem data";
const displayDate = (value, format) => value && Number.isFinite(Date.parse(value)) ? format.format(new Date(value)) : "";
const shortTime = new Intl.DateTimeFormat("pt-BR",{timeZone:"America/Sao_Paulo",day:"2-digit",month:"2-digit",hour:"2-digit",minute:"2-digit"});
const dayInSaoPaulo = new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Sao_Paulo",year:"numeric",month:"2-digit",day:"2-digit"});

function positionKpiGlow(event) {
  if (event.pointerType !== "mouse" || !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
  const card = event.currentTarget;
  const rect = card.getBoundingClientRect();
  card.style.setProperty("--glow-x", `${event.clientX - rect.left}px`);
  card.style.setProperty("--glow-y", `${event.clientY - rect.top}px`);
}

export function SocialOperations({ posts, statuses, loading, error, clientName, onEdit, onArtwork }) {
  const animate=useDashboardAnimations();
  const [days,setDays]=useState(7);
  const [search,setSearch]=useState("");
  const [filter,setFilter]=useState("all");
  const [dateFilter,setDateFilter]=useState("");
  const today=spToday();
  const dates=Array.from({length:days},(_,i)=>moveDay(today,i));
  const rows=posts.map(post=>({...post,date:displayDate(post.scheduled_at,dayInSaoPaulo)}));
  const active=rows.filter(post=>post.status!=="cancelled"&&(!post.date||post.date<=dates.at(-1)));
  const dated=active.filter(post=>post.date>=today&&post.date<=dates.at(-1));
  const counts=summarizeEditorial(active,statuses,Date.now()).counts;
  const count=status=>counts[status]??0;
  const ready=post=>["approved","scheduled"].includes(post.status);
  const coverage=dated.length?Math.round(100*dated.filter(ready).length/dated.length):null;
  const visible=(filter==="cancelled"?rows.filter(post=>post.status==="cancelled"):active)
    .filter(post=>(filter==="all"||post.status===filter)&&(!dateFilter||post.date===dateFilter)&&[post.title,channelLabels[post.channel],post.format].join(" ").toLocaleLowerCase("pt-BR").includes(search.trim().toLocaleLowerCase("pt-BR")))
    .sort((a,b)=>(a.date||"9999").localeCompare(b.date||"9999"));
  const labels=Object.fromEntries(statuses);
  const dateCounts=dates.map(date=>dated.filter(post=>post.date===date));
  const trend=dateCounts.map(group=>({planned:group.length,ready:group.filter(ready).length}));
  const max=Math.max(1,...dateCounts.map(group=>group.length));
  const deadlines=[...dated].sort((a,b)=>a.date.localeCompare(b.date)).slice(0,3);
  const updates=summarizeEditorial(rows,statuses,Date.now()).recent;
  const metrics=[["all","Na fila",active.length,"#65e6ff"],["review","Em revisão",count("review"),tones.review],["approved","Aprovados",count("approved"),tones.approved],["scheduled","Agendados",count("scheduled"),tones.scheduled]];
  const chooseStage=status=>{setFilter(filter===status?"all":status);setDateFilter("");};
  const value=n=>loading||error?"—":n;
  const notice=loading?"Carregando conteúdos…":error?"Não foi possível carregar o quadro. Atualize para tentar de novo.":"Nenhum conteúdo neste recorte.";

  return <div className="editorial-console" aria-busy={loading}>
    <div className="editorial-kpis" aria-label="Indicadores editoriais">
      {metrics.map(([id,label,n,color])=><button key={id} type="button" className="editorial-panel editorial-kpi" style={{"--accent":color}} aria-pressed={filter===id&&!dateFilter} onClick={()=>chooseStage(id)} onPointerMove={positionKpiGlow}>
        <span className="editorial-ring" style={{"--meter":`${!loading&&!error&&active.length?n/active.length*100:0}%`}} aria-hidden="true">{value(n)}</span>
        <span>{label}<strong>{value(n)}</strong></span>
      </button>)}
    </div>
    <div className="editorial-grid">
      <section className="editorial-panel editorial-radar-box">
        <h2>Radar editorial</h2><small>Distribuição por etapa</small>
        <div className="editorial-radar">
          <div className="editorial-sweep" aria-hidden="true"/>
          <strong>{value(active.length)}</strong>
          {statuses.slice(0,6).map(([id,label],index)=><button key={id} type="button" aria-label={`${label}: ${value(count(id))}`} aria-pressed={filter===id} style={{"--x":`${orbit[index][0]}%`,"--y":`${orbit[index][1]}%`,"--accent":tones[id]}} onClick={()=>chooseStage(id)}>{value(count(id))}</button>)}
        </div>
        <div className="editorial-legend">{statuses.slice(0,6).map(([id,label])=><span key={id} style={{"--accent":tones[id]}}>{label} {value(count(id))}</span>)}</div>
        <div className="editorial-radar-stats">{[["Em produção",count("idea")+count("draft")+count("revision")],["Em revisão",count("review")],["Prontos",count("approved")+count("scheduled")]].map(([label,n])=><div key={label}><b>{value(n)}</b><small>{label}</small></div>)}</div>
      </section>
      <section className="editorial-panel editorial-queue">
        <header><div><h2>Fila de produção</h2><small role="status">{clientName} · {value(visible.length)} conteúdo(s){dateFilter?` · ${shortDate(dateFilter)}`:""}</small></div>
          <div className="editorial-filters">
            <input type="search" aria-label="Buscar conteúdo" placeholder="Buscar conteúdo" value={search} onChange={e=>setSearch(e.target.value)}/>
            <select aria-label="Etapa" value={filter} onChange={e=>{setFilter(e.target.value);setDateFilter("");}}><option value="all">Todas as etapas</option>{statuses.map(([id,label])=><option key={id} value={id}>{label}</option>)}</select>
            <select aria-label="Período" value={days} onChange={e=>{setDays(Number(e.target.value));setDateFilter("");}}><option value={7}>7 dias</option><option value={30}>30 dias</option></select>
            {(search||filter!=="all"||dateFilter)&&<button type="button" onClick={()=>{setSearch("");setFilter("all");setDateFilter("");}}>Limpar</button>}
          </div>
        </header>
        {loading||error||!visible.length?<p className="editorial-empty">{notice}</p>:<div className="editorial-table"><table>
          <thead><tr><th>Conteúdo</th><th>Canal</th><th>Etapa</th><th>Data planejada</th><th>Próxima ação</th></tr></thead>
          <tbody>{visible.map(post=><tr key={post.id}>
            <td data-cell="title"><button type="button" className="editorial-text-button" onClick={()=>onEdit(post)}>{post.title}</button><small>{post.format}</small></td>
            <td><SocialChannel channel={post.channel}/></td>
            <td><span className="editorial-stage" style={{"--accent":tones[post.status]||tones.idea}}>{labels[post.status]||post.status}</span><div className="editorial-progress" aria-hidden="true">{Array.from({length:5},(_,i)=><i key={i} data-done={i<(phase[post.status]||0)} style={{"--accent":tones[post.status]}}/>)}</div></td>
            <td>{shortDate(post.date)}</td>
            <td><div className="editorial-row-actions">{actions[post.status]&&<button type="button" className="editorial-next" onClick={()=>onEdit(post,actions[post.status][1])}>{actions[post.status][0]}</button>}<ArtworkAction post={post} onArtwork={onArtwork}/></div></td>
          </tr>)}</tbody>
        </table></div>}
      </section>
      <aside className="editorial-right" aria-label="Agenda e atualizações">
        <section className="editorial-panel">
          <h2>Cobertura do período</h2><small>Aprovados ou agendados entre os conteúdos com data no período</small>
          <div className="editorial-ring editorial-coverage" style={{"--accent":tones.scheduled,"--meter":`${!loading&&!error?coverage||0:0}%`}}>{loading||error||coverage===null?"—":`${coverage}%`}</div>
          <h3>Próximas datas</h3>
          {loading||error||!deadlines.length?<small>{loading||error?"—":"Nenhuma data no período."}</small>:deadlines.map(post=><button className="editorial-rail-row" type="button" key={post.id} onClick={()=>onEdit(post)}><span>{post.title}</span><time dateTime={post.date}>{shortDate(post.date)}</time></button>)}
        </section>
        <section className="editorial-panel">
          <h2>Alterações recentes</h2><small>Última atualização de cada conteúdo</small>
          {loading||error||!updates.length?<p className="editorial-empty">{loading||error?"—":"Nenhuma atualização."}</p>:updates.map(post=><button className="editorial-rail-row" type="button" key={post.id} onClick={()=>onEdit(post)}><span>{post.title}<small>{labels[post.status]||post.status} · {displayDate(post.updated_at||post.created_at,shortTime)}</small></span></button>)}
        </section>
      </aside>
    </div>
    <div className="editorial-footer">
      <section className="editorial-panel"><h2>Sem data planejada</h2><strong className="editorial-standalone">{value(active.filter(post=>!post.date).length)}</strong></section>
      <section className="editorial-panel">
        <header className="editorial-timeline-head"><div><h2>Ritmo de entregas</h2><small>Conteúdos com data planejada por dia</small></div>
          <div className="editorial-legend"><span style={{"--accent":"#65e6ff"}}>Planejados</span><span style={{"--accent":tones.scheduled}}>Aprovados ou agendados</span></div>
        </header>
        {!loading&&!error&&dated.length>0&&<div className="editorial-wave" aria-hidden="true">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={trend} accessibilityLayer={false}>
              <Line type="linear" dataKey="planned" stroke="#65e6ff" strokeWidth={1.6} dot={false} isAnimationActive={animate} animationDuration={330}/>
              <Line type="linear" dataKey="ready" stroke={tones.scheduled} strokeWidth={1.6} dot={false} isAnimationActive={animate} animationDuration={330}/>
            </LineChart>
          </ResponsiveContainer>
        </div>}
        <div className="editorial-bars">{dates.map((date,index)=><button type="button" key={date} aria-pressed={dateFilter===date} title={`${shortDate(date)}: ${value(dateCounts[index].length)} planejados, ${value(trend[index].ready)} aprovados ou agendados`} aria-label={`${shortDate(date)}: ${value(dateCounts[index].length)} planejados, ${value(trend[index].ready)} aprovados ou agendados`} onClick={()=>{setDateFilter(dateFilter===date?"":date);setFilter("all");}}><i style={{"--bar":`${!loading&&!error&&dateCounts[index].length?6+30*dateCounts[index].length/max:2}px`}}/><small>{shortDate(date)}</small></button>)}</div>
      </section>
    </div>
  </div>;
}

export function ArtworkAction({ post, onArtwork }) {
  const linked = Boolean(readArtwork(post.notes));
  const label = linked ? "Visualizar arte" : "Vincular arte";
  const Icon = linked ? Eye : ImagePlus;
  return <button type="button" className="editorial-next social-art-action" onClick={() => onArtwork(post)} aria-label={`${label} de ${post.title}`} title={label}>
    <Icon size={15} aria-hidden="true"/><span>{label}</span>
  </button>;
}
