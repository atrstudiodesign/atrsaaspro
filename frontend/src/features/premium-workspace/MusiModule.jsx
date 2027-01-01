import {useState} from "react";
import {ChevronLeft,ChevronRight,CalendarDays,Layers3} from "lucide-react";

const palette=["#6e9bff","#2dd4bf","#9d8cff","#f5b544","#34d399","#fb7185","#94a3b8"];
export function MusiFunnel({stages=[],confirmed,onSelect,active}){
 const total=confirmed?stages.reduce((sum,stage)=>sum+stage.count,0):null;
 return <section className="musi-panel musi-funnel" data-testid="musi-real-funnel" aria-label="Funil por etapa">
  <header><div><h2>Funil comercial</h2><p>Oportunidades da seleção · dados do CRM</p></div><button type="button" aria-pressed={active==="all"} onClick={()=>onSelect("all")}>Todas as etapas</button></header>
  <div className="musi-funnel-segments">{stages.map((stage,i)=><button type="button" key={stage.id} aria-pressed={active===stage.id} onClick={()=>onSelect(stage.id)} style={{"--segment-color":palette[i%palette.length],"--segment-weight":total?Math.max(1,stage.count):1}}><span>{stage.label}</span><strong>{confirmed?stage.count:"—"}</strong></button>)}</div>
  <p className="musi-caption">{confirmed?total+" oportunidades classificadas":"Fonte indisponível · sem contagem confirmada"}</p>
 </section>
}

export function MusiSegments({title,rows,confirmed}){
 const total=confirmed?rows.reduce((n,row)=>n+row[1],0):null;
 return <section className="musi-panel musi-segments" aria-label={title}>
  <header><h2>{title}</h2><span className="musi-caption">{confirmed?total+" registros":"Não confirmado"}</span></header>
  <div className="musi-segment-track" aria-hidden="true">{confirmed&&total>0&&rows.map(([name,n],i)=>n>0&&<span key={name} style={{flex:n,background:palette[i%palette.length]}}/>)}</div>
  <div className="musi-segment-labels">{rows.map(([name,value],i)=><div key={name}><i style={{background:palette[i%palette.length]}}/><span>{name}</span><b>{confirmed?value:"—"}</b></div>)}</div>
 </section>
}
const keyDate=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,"0"),String(d.getDate()).padStart(2,"0")].join("-");
export function MusiCalendar({posts,onEdit,renderChannel,renderArtwork,unavailable}){
 const [month,setMonth]=useState(()=>{const first=posts.find(p=>Number.isFinite(new Date(p.scheduled_at).getTime()));const date=first?new Date(first.scheduled_at):new Date();return new Date(date.getFullYear(),date.getMonth(),1)});
 const [day,setDay]=useState("");
 const offset=month.getDay(),days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const monthKey=keyDate(month).slice(0,7);
 const monthPosts=posts.filter(p=>Number.isFinite(new Date(p.scheduled_at).getTime())&&keyDate(new Date(p.scheduled_at)).startsWith(monthKey));
 const shown=day?monthPosts.filter(p=>keyDate(new Date(p.scheduled_at))===day):monthPosts;
 function shift(delta){setMonth(d=>new Date(d.getFullYear(),d.getMonth()+delta,1));setDay("")}
 return <div className="musi-split" data-testid="musi-editorial-calendar">
  <section className="musi-panel">
   <header><div><h2><CalendarDays size={16}/> Calendário editorial</h2><p>Datas registradas · publicação manual</p></div><div className="musi-inline-actions"><button type="button" aria-label="Mês anterior" onClick={()=>shift(-1)}><ChevronLeft size={16}/></button><strong className="capitalize">{month.toLocaleDateString("pt-BR",{month:"long",year:"numeric"})}</strong><button type="button" aria-label="Próximo mês" onClick={()=>shift(1)}><ChevronRight size={16}/></button></div></header>
   <div className="musi-calendar-grid">{["Dom","Seg","Ter","Qua","Qui","Sex","Sáb"].map(d=><span className="musi-calendar-weekday" key={d}>{d}</span>)}{Array.from({length:offset},(_,i)=><span key={"blank"+i} className="musi-calendar-blank"/>)}{Array.from({length:days},(_,i)=>{const d=keyDate(new Date(month.getFullYear(),month.getMonth(),i+1)),records=monthPosts.filter(p=>keyDate(new Date(p.scheduled_at))===d);return <button key={d} type="button" className="musi-calendar-day" aria-label={d+(unavailable?" · dados indisponíveis":" · "+records.length+" conteúdos")} aria-pressed={d===day} onClick={()=>setDay(d===day?"":d)}><span>{i+1}</span>{!unavailable&&records.length>0&&<b>{records.length}<span className="sr-only"> conteúdos</span></b>}</button>})}</div>
  </section>
  <aside className="musi-panel"><header><div><h2>{day?"Conteúdos do dia":"Planejamento do mês"}</h2><p>{unavailable?"Fonte indisponível":shown.length+" conteúdos com data"}</p></div>{day&&<button type="button" onClick={()=>setDay("")}>Ver mês</button>}</header>
   {unavailable?<p className="musi-empty"><Layers3 size={20}/> Dados ainda não confirmados.</p>:shown.length?<div className="musi-detail-list">{shown.map(post=><article key={post.id}><button type="button" className="musi-calendar-post" onClick={()=>onEdit(post)}><strong>{post.title}</strong><small>{new Date(post.scheduled_at).toLocaleString("pt-BR")}</small>{renderChannel(post)}</button>{renderArtwork(post)}</article>)}</div>:<p className="musi-empty">Nenhum conteúdo com data neste período.</p>}
  </aside>
 </div>
}
